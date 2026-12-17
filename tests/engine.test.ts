import { Database } from "bun:sqlite";
import { expect, test } from "bun:test";
import cases from "../docs/qr-cases.json";
import { createLibraryEngine } from "../src/app/libraryEngine";
import type { EngineEvent } from "../src/app/libraryEngine";
import type { BankHandoffResult } from "../src/domain/duitnow";
import { createPayee } from "../src/domain/model";
import type { AppAdapters, CaptureResult } from "../src/domain/ports";
import type { SqlConnection, SqlExecutor, SqlRow, SqlScalar } from "../src/storage/sqlExecutor";
import { createSqliteLibraryRepository } from "../src/storage/sqliteLibraryRepository";

function isSqlScalar(value: unknown): value is SqlScalar | undefined {
  return (
    value === undefined ||
    value === null ||
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean" ||
    ArrayBuffer.isView(value)
  );
}

function toSqlRow(record: unknown): SqlRow {
  if (typeof record !== "object" || record === null) {
    throw new Error("Unexpected SQLite row");
  }
  const row: SqlRow = {};
  for (const [key, value] of Object.entries(record)) {
    if (!isSqlScalar(value)) {
      throw new Error("Unexpected SQLite column value");
    }
    row[key] = value;
  }
  return row;
}

function toBunBinding(
  value: SqlScalar,
): string | number | null | Uint8Array {
  if (typeof value === "boolean") {
    return value ? 1 : 0;
  }
  if (ArrayBuffer.isView(value)) {
    return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  }
  if (typeof value === "object" && value !== null) {
    return new Uint8Array(value);
  }
  return value;
}

function createTestAdapters(overrides?: {
  captureQueue?: Array<CaptureResult>;
  bankResult?: BankHandoffResult;
  launchPayeeId?: string | null;
}) {
  const sqlite = new Database(":memory:");
  const executor: SqlExecutor = {
    async execute(sql: string, params: Array<SqlScalar> = []) {
      const bindings = params.map(toBunBinding);
      const stmt = sqlite.query(sql);
      if (stmt.columnNames.length > 0) {
        return { rows: stmt.all(...bindings).map(toSqlRow) };
      }
      const result = stmt.run(...bindings);
      return {
        rows: [],
        rowsAffected: result.changes,
        insertId: Number(result.lastInsertRowid),
      };
    },
  };
  const connection: SqlConnection = {
    execute: executor.execute,
    async transaction(fn) {
      sqlite.run("BEGIN");
      try {
        await fn(executor);
        sqlite.run("COMMIT");
      } catch (error) {
        sqlite.run("ROLLBACK");
        throw error;
      }
    },
    close: () => sqlite.close(),
  };
  const repository = createSqliteLibraryRepository(connection);

  const captureQueue = [...(overrides?.captureQueue ?? [])];
  const handedOffPayloads: Array<string> = [];
  const syncedLinks: Array<number> = [];
  const colorSchemes: Array<string> = [];
  const foregroundListeners = new Set<() => void>();

  const adapters: AppAdapters = {
    openRepository: async () => repository,
    qrMedia: {
      captureQr: async () => captureQueue.shift() ?? { kind: "cancelled" },
      renderQr: async (raw) => ({
        uri: `file:///${raw.slice(-4)}.png`,
        exportImage: async () => true,
        release: () => {},
      }),
      openBankApp: async (_bankId, raw) => {
        handedOffPayloads.push(raw);
        return overrides?.bankResult ?? "opened";
      },
      removeTempHandoffCopy: async () => true,
    },
    contacts: {
      hasReadAccess: async () => true,
      ensureReadAccess: async () => true,
      pickContact: async () => ({ lookupKey: "k1", displayName: "Contact A" }),
      resolveContact: async () => null,
      syncConnectedApps: async (links) => {
        syncedLinks.push(links.length);
        return true;
      },
      consumeLaunchPayeeId: async () => overrides?.launchPayeeId ?? null,
    },
    directory: {
      search: async () => [],
    },
    system: {
      isMalay: () => false,
      openListingUrl: async () => {},
      setColorScheme: (theme) => {
        colorSchemes.push(theme);
      },
      onForeground: (listener) => {
        foregroundListeners.add(listener);
        return () => {
          foregroundListeners.delete(listener);
        };
      },
    },
  };

  return {
    repository,
    adapters,
    handedOffPayloads,
    syncedLinks,
    colorSchemes,
    triggerForeground: () => {
      for (const listener of foregroundListeners) {
        listener();
      }
    },
  };
}

async function flush() {
  await Promise.resolve();
  await Promise.resolve();
  await new Promise<void>((resolve) => {
    setTimeout(resolve, 10);
  });
}

test("engine separates invalid QR missing-field notice from missing MAE app notice", async () => {
  const missingFieldCase = cases.find((c) => c.id === "missing-name");
  expect(missingFieldCase).toBeDefined();

  const { adapters, handedOffPayloads } = createTestAdapters({
    captureQueue: [{ kind: "captured", payload: missingFieldCase!.raw }],
    bankResult: "missing_app",
  });
  const events: Array<EngineEvent> = [];
  const engine = createLibraryEngine(adapters, (e) => events.push(e));
  const stop = engine.start();
  await flush();

  try {
    expect(engine.getState().ready).toBe(true);
    const sheet = await engine.scan("photo");
    expect(sheet).toBeNull();
    expect(events).toContainEqual({
      type: "notice",
      notice: { kind: "qr_rejected", reason: "missing" },
    });

    // Attempting to hand off an invalid payload is blocked by domain policy
    const blocked = await engine.handoffToBank(
      { payload: missingFieldCase!.raw },
      "mae",
    );
    expect(blocked).toBe("blocked");
    expect(handedOffPayloads).toHaveLength(0);
    expect(events).toContainEqual({
      type: "notice",
      notice: { kind: "handoff", outcome: "blocked" },
    });

    // Valid eligible payload reaches bank adapter and preserves missing_app notice
    const missingApp = await engine.handoffToBank(
      { payload: cases[0].raw },
      "mae",
    );
    expect(missingApp).toBe("missing_app");
    expect(handedOffPayloads).toEqual([cases[0].raw]);
    expect(events).toContainEqual({
      type: "notice",
      notice: { kind: "handoff", outcome: "missing_app" },
    });
  } finally {
    stop();
  }
});

test("engine resumes stashes on startup/foreground and manages scan -> save -> link lifecycle", async () => {
  const { repository, adapters, triggerForeground, syncedLinks } =
    createTestAdapters({
      captureQueue: [{ kind: "captured", payload: cases[0].raw }],
    });
  await repository.recordScan(cases[1].raw, 1000);

  const events: Array<EngineEvent> = [];
  const engine = createLibraryEngine(adapters, (e) => events.push(e));
  const stop = engine.start();
  await flush();

  try {
    expect(events).toContainEqual({ type: "resumeStashes" });
    expect(engine.getState().unhandledScanCount).toBe(1);

    const scanSheet = await engine.scan("camera");
    expect(scanSheet?.kind).toBe("scan");
    expect(engine.getState().unhandledScanCount).toBe(2);

    // Scanning the same QR after saving opens duplicate mode
    if (scanSheet?.kind === "scan") {
      const saved = await engine.saveScan(scanSheet.scanId);
      expect(saved?.updated).toBe(false);
      expect(engine.getState().items).toHaveLength(1);

      const okFav = await engine.toggleFavorite(saved!.qr.id);
      expect(okFav).toBe(true);
      expect(engine.getState().items[0]).toMatchObject({ favorite: true });

      await engine.linkPayeeContact(saved!.qr.payeeId, {
        lookupKey: "contact-1",
        displayName: "Linked Ali",
      });
      expect(engine.getState().payees[0]?.cachedName).toBe("Linked Ali");
      expect(syncedLinks.at(-1)).toBe(1);

      await engine.unlinkPayeeContact(saved!.qr.payeeId);
      expect(engine.getState().payees[0]?.lookupKey).toBeNull();
      expect(syncedLinks.at(-1)).toBe(0);
    }

    events.length = 0;
    triggerForeground();
    await flush();
    expect(events).toContainEqual({ type: "resumeStashes" });
  } finally {
    stop();
  }
});

test("engine routes connected app launch to PayeeSheet without triggering stashes", async () => {
  const payee = createPayee("Ali", "lookup-1", "Ali");
  const { repository, adapters } = createTestAdapters({
    launchPayeeId: payee.id,
  });
  await repository.saveQr({
    id: "q1",
    payload: cases[0].raw,
    qrType: "Personal",
    payee,
  });
  await repository.recordScan(cases[1].raw, 1000);

  const events: Array<EngineEvent> = [];
  const engine = createLibraryEngine(adapters, (e) => events.push(e));
  const stop = engine.start();
  await flush();

  try {
    expect(events).toContainEqual({ type: "openPayee", payeeId: payee.id });
    expect(events).not.toContainEqual({ type: "resumeStashes" });
    expect(engine.getState().connectedPayeeId).toBe(payee.id);
  } finally {
    stop();
  }
});
