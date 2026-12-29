import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createPayee } from "../../src/features/payees/model";
import { parseListingUrl } from "../../src/features/discover/listings";
import type { DirectoryListing } from "../../src/types/models";
import {
  createSqliteLibraryRepository,
  parsePreloadedSnapshot,
} from "../../src/storage/libraryRepository";
import type { SqlConnection } from "../../src/storage/libraryRepository";
import {
  DEFAULT_HISTORY_LIMIT,
  DEFAULT_THEME,
  SCHEMA_VERSION,
  STARTUP_SNAPSHOT_QUERIES,
} from "../../src/storage/startupSnapshot";
import { createInMemoryConnection } from "../support/sqlite";

const HYBRID_LIBRARY_STORE_PATH =
  "Modules/LibraryStore/android/src/main/java/com/margelo/nitro/app/librarystore/HybridLibraryStore.kt";
const GENERATOR_SCRIPT_PATH = "scripts/sync/startup-snapshot.mjs";
const BLOCK_START =
  "    // Generated from STARTUP_SNAPSHOT by bun scripts/sync/startup-snapshot.mjs";
const BLOCK_END = "    // End generated startup snapshot";

function extractGeneratedConstants(source: string): Record<string, string> {
  const start = source.indexOf(BLOCK_START);
  const end = source.indexOf(BLOCK_END);
  if (start === -1 || end === -1 || end <= start) {
    throw new Error("Missing generated startup snapshot block");
  }
  const block = source.slice(start, end);
  const constants: Record<string, string> = {};
  for (const match of block.matchAll(
    /private const val (\w+) = (?:"((?:[^"\\]|\\.)*)"|(\d+)L?)/g,
  )) {
    const [, name, strValue, numValue] = match;
    if (name === undefined) {
      continue;
    }
    constants[name] =
      strValue !== undefined
        ? strValue
            .replaceAll(String.raw`\"`, '"')
            .replaceAll(String.raw`\$`, "$")
            .replaceAll(String.raw`\r`, "\r")
            .replaceAll(String.raw`\n`, "\n")
            .replaceAll(String.raw`\t`, "\t")
            .replaceAll(String.raw`\\`, "\\")
        : (numValue ?? "");
  }
  return constants;
}

async function runNativeSnapshotSimulation(
  connection: SqlConnection,
  constants: Record<string, string>,
): Promise<{ raw: string | null; reconciled: boolean }> {
  const versionResult = await connection.execute(constants.USER_VERSION_SQL);
  const version = Number(Object.values(versionResult.rows[0] ?? {})[0] ?? 0);
  if (version !== Number(constants.SCHEMA_VERSION)) {
    return { raw: null, reconciled: false };
  }

  let unhandled = Number(
    Object.values(
      (await connection.execute(constants.UNHANDLED_SCAN_COUNT_SQL)).rows[0] ??
        {},
    )[0] ?? 0,
  );
  let reconciled = false;

  if (unhandled > 0) {
    reconciled = true;
    await connection.transaction(async (tx) => {
      await tx.execute(constants.RECONCILE_SAVED_SCANS_SQL);
    });
    unhandled = Number(
      Object.values(
        (await connection.execute(constants.UNHANDLED_SCAN_COUNT_SQL))
          .rows[0] ?? {},
      )[0] ?? 0,
    );
  }

  const themeRow = (await connection.execute(constants.THEME_SQL)).rows[0];
  const theme =
    themeRow && typeof Object.values(themeRow)[0] === "string"
      ? Object.values(themeRow)[0]
      : constants.DEFAULT_THEME;

  const payees = (await connection.execute(constants.PAYEES_SQL)).rows;
  const items = (await connection.execute(constants.ITEMS_SQL)).rows;
  const history = (
    await connection.execute(constants.HISTORY_SQL, [
      Number(constants.DEFAULT_HISTORY_LIMIT),
      0,
    ])
  ).rows;

  return {
    raw: JSON.stringify({
      theme,
      payees,
      items,
      unhandledScanCount: unhandled,
      history,
    }),
    reconciled,
  };
}

test("HybridLibraryStore startup snapshot definitions match TS source of truth", async () => {
  const check = Bun.spawnSync(["bun", GENERATOR_SCRIPT_PATH, "--check"]);
  expect(check.exitCode).toBe(0);

  const source = await Bun.file(HYBRID_LIBRARY_STORE_PATH).text();
  const constants = extractGeneratedConstants(source);
  expect(constants).toEqual({
    SCHEMA_VERSION: String(SCHEMA_VERSION),
    DEFAULT_THEME,
    DEFAULT_HISTORY_LIMIT: String(DEFAULT_HISTORY_LIMIT),
    USER_VERSION_SQL: STARTUP_SNAPSHOT_QUERIES.userVersion,
    UNHANDLED_SCAN_COUNT_SQL: STARTUP_SNAPSHOT_QUERIES.unhandledScanCount,
    RECONCILE_SAVED_SCANS_SQL: STARTUP_SNAPSHOT_QUERIES.reconcileSavedScans,
    THEME_SQL: STARTUP_SNAPSHOT_QUERIES.theme,
    PAYEES_SQL: STARTUP_SNAPSHOT_QUERIES.payees,
    ITEMS_SQL: STARTUP_SNAPSHOT_QUERIES.items,
    HISTORY_SQL: STARTUP_SNAPSHOT_QUERIES.history,
  });

  // Verify database section shares cursor mapping and references generated constants.
  const dbSection = source.slice(
    source.indexOf("override fun takeInitialSnapshot()"),
  );
  expect(dbSection.match(/Cursor\.FIELD_TYPE_NULL/g)).toHaveLength(1);
  expect(dbSection).toContain('result.put("rows", queryRows(db, sql, *args))');
  expect(dbSection).not.toContain("private const val ITEM_SELECT =");
  for (const name of Object.keys(constants)) {
    expect(dbSection.split(BLOCK_END)[1]).toContain(name);
  }
});

test("sync-startup-snapshot generator updates stale blocks, preserves EOL, and fails on missing markers", () => {
  const dir = mkdtempSync(join(tmpdir(), "qrnow-snapshot-gen-"));
  try {
    const lfFile = join(dir, "Lf.kt");
    writeFileSync(
      lfFile,
      [
        "class Example {",
        BLOCK_START,
        "    private const val SCHEMA_VERSION = 99L",
        BLOCK_END,
        "}",
      ].join("\n"),
    );
    expect(
      Bun.spawnSync(["bun", GENERATOR_SCRIPT_PATH, "--check", lfFile]).exitCode,
    ).toBe(1);
    expect(Bun.spawnSync(["bun", GENERATOR_SCRIPT_PATH, lfFile]).exitCode).toBe(
      0,
    );
    const updatedLf = readFileSync(lfFile, "utf8");
    expect(updatedLf).not.toContain("\r\n");
    expect(extractGeneratedConstants(updatedLf).SCHEMA_VERSION).toBe(
      String(SCHEMA_VERSION),
    );
    expect(
      Bun.spawnSync(["bun", GENERATOR_SCRIPT_PATH, "--check", lfFile]).exitCode,
    ).toBe(0);

    const crlfFile = join(dir, "Crlf.kt");
    writeFileSync(
      crlfFile,
      [
        "class Example {",
        BLOCK_START,
        "    private const val SCHEMA_VERSION = 99L",
        BLOCK_END,
        "}",
      ].join("\r\n"),
    );
    expect(
      Bun.spawnSync(["bun", GENERATOR_SCRIPT_PATH, crlfFile]).exitCode,
    ).toBe(0);
    const updatedCrlf = readFileSync(crlfFile, "utf8");
    expect(updatedCrlf).toContain("\r\n");
    expect(extractGeneratedConstants(updatedCrlf).SCHEMA_VERSION).toBe(
      String(SCHEMA_VERSION),
    );

    const missingFile = join(dir, "Missing.kt");
    writeFileSync(missingFile, "class Example {}");
    const missing = Bun.spawnSync(["bun", GENERATOR_SCRIPT_PATH, missingFile]);
    expect(missing.exitCode).not.toBe(0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("native startup snapshot matches sqliteLibraryRepository after reconciliation", async () => {
  const source = await Bun.file(HYBRID_LIBRARY_STORE_PATH).text();
  const constants = extractGeneratedConstants(source);
  const connection = createInMemoryConnection();
  try {
    const repo = createSqliteLibraryRepository(connection);
    await repo.setTheme("Dark");

    const payeeZ = createPayee("zara");
    const payeeA = createPayee("Ali", null, null, "Business");
    const payeeB = createPayee("ali");

    const qr1 = await repo.saveQr({
      id: "qr-1",
      payload: "payload-saved-1",
      qrType: "Personal",
      payee: payeeZ,
      providerOverride: "maybank",
      qrNameOverride: "Zara Stall",
    });
    await repo.saveQr({
      id: "qr-2",
      payload: "payload-saved-2",
      qrType: "Business",
      payee: payeeA,
    });
    await repo.saveQr({
      id: "qr-3",
      payload: "payload-saved-3",
      qrType: "Personal",
      payee: payeeB,
    });
    await repo.setFavorite(qr1.id, true);
    await repo.markQrUsed(qr1.id, 1_700_000_005_000);

    const url = parseListingUrl("https://sedekah.je/masjid/masjid-parity");
    if (!url) {
      throw new Error("Expected valid listing URL");
    }
    const listing: DirectoryListing = {
      kind: "listing",
      id: "listing-1",
      name: "Masjid Parity",
      institutionType: "Masjid",
      state: "Selangor",
      city: "Petaling Jaya",
      url,
    };
    await repo.saveBookmark(listing);

    // Insert 105 history rows, including stale UNHANDLED rows matching saved QRs,
    // a bookmark pseudo-payload (must stay UNHANDLED because url IS NULL),
    // and a DISMISSED row matching a saved QR (must stay DISMISSED).
    for (let i = 0; i < 101; i++) {
      await repo.recordScan(`history-unhandled-${i}`, 1000 + i);
    }
    await connection.execute(
      "INSERT INTO scan_history (payload, timestamp, status, payee_id) VALUES (?, ?, 'UNHANDLED', NULL)",
      ["payload-saved-1", 5000],
    );
    await connection.execute(
      "INSERT INTO scan_history (payload, timestamp, status, payee_id) VALUES (?, ?, 'UNHANDLED', NULL)",
      [`listing:${listing.id}`, 5001],
    );
    await connection.execute(
      "INSERT INTO scan_history (payload, timestamp, status, payee_id) VALUES (?, ?, 'DISMISSED', NULL)",
      ["payload-saved-2", 5002],
    );
    await repo.recordScan("payload-saved-3", 5003);

    const native = await runNativeSnapshotSimulation(connection, constants);
    expect(native.reconciled).toBe(true);
    expect(native.raw).not.toBeNull();
    const parsed = parsePreloadedSnapshot(native.raw!);
    expect(parsed).not.toBeNull();

    const repoSnapshot = await repo.loadSnapshot(DEFAULT_HISTORY_LIMIT);
    expect(parsed).toEqual(repoSnapshot);
    expect(parsed!.theme).toBe("Dark");
    expect(parsed!.history).toHaveLength(DEFAULT_HISTORY_LIMIT);
    expect(parsed!.payees.map((p) => p.manualName.toLowerCase())).toEqual([
      "ali",
      "ali",
      "zara",
    ]);

    // Check reconciliation outcomes directly in SQLite.
    const savedStale = await connection.execute(
      "SELECT status, payee_id FROM scan_history WHERE payload = 'payload-saved-1' AND timestamp = 5000",
    );
    expect(savedStale.rows[0]).toEqual({ status: "SAVED", payee_id: payeeZ.id });

    const listingScan = await connection.execute(
      "SELECT status, payee_id FROM scan_history WHERE payload = ? AND timestamp = 5001",
      [`listing:${listing.id}`],
    );
    expect(listingScan.rows[0]).toEqual({ status: "UNHANDLED", payee_id: null });

    const dismissedScan = await connection.execute(
      "SELECT status, payee_id FROM scan_history WHERE payload = 'payload-saved-2' AND timestamp = 5002",
    );
    expect(dismissedScan.rows[0]).toEqual({
      status: "DISMISSED",
      payee_id: null,
    });
  } finally {
    connection.close?.();
  }
});

test("native startup snapshot skips reconciliation when empty, defaults theme, and falls back on version mismatch", async () => {
  const source = await Bun.file(HYBRID_LIBRARY_STORE_PATH).text();
  const constants = extractGeneratedConstants(source);
  const connection = createInMemoryConnection();
  try {
    // Fresh DB before schema initialization has user_version = 0 -> fallback (null).
    const fresh = await runNativeSnapshotSimulation(connection, constants);
    expect(fresh).toEqual({ raw: null, reconciled: false });

    const repo = createSqliteLibraryRepository(connection);
    await repo.loadSnapshot();
    await connection.execute("DELETE FROM library_settings WHERE key = 'theme'");

    const empty = await runNativeSnapshotSimulation(connection, constants);
    expect(empty.reconciled).toBe(false);
    expect(parsePreloadedSnapshot(empty.raw!)).toEqual({
      theme: DEFAULT_THEME,
      payees: [],
      items: [],
      unhandledScanCount: 0,
      history: [],
    });

    await connection.execute("PRAGMA user_version = 999");
    const mismatch = await runNativeSnapshotSimulation(connection, constants);
    expect(mismatch).toEqual({ raw: null, reconciled: false });
  } finally {
    connection.close?.();
  }
});

test("parsePreloadedSnapshot rejects malformed payloads and defaults missing theme", () => {
  expect(parsePreloadedSnapshot("{")).toBeNull();
  expect(parsePreloadedSnapshot(JSON.stringify({ payees: [] }))).toBeNull();
  expect(
    parsePreloadedSnapshot(
      JSON.stringify({
        payees: [],
        items: [],
        history: [],
        unhandledScanCount: Number.NaN,
      }),
    ),
  ).toBeNull();
  expect(
    parsePreloadedSnapshot(
      JSON.stringify({
        payees: [{ bad: {} }],
        items: [],
        history: [],
        unhandledScanCount: 0,
      }),
    ),
  ).toBeNull();
  expect(
    parsePreloadedSnapshot(
      JSON.stringify({
        payees: [],
        items: [],
        history: [],
        unhandledScanCount: 0,
      }),
    ),
  ).toEqual({
    theme: DEFAULT_THEME,
    payees: [],
    items: [],
    unhandledScanCount: 0,
    history: [],
  });
});
