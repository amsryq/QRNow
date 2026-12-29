import { inspectQrPayload } from "../features/qr/metadata";
import { suggestedPayeeCategory } from "../features/payees/categories";
import { parseListingUrl } from "../features/discover/listings";
import { payeeDisplayName } from "../features/payees/model";
import type { BookmarkedListing, DirectoryListing, LibraryItem, LibrarySnapshot, Payee, SavedQr, ScanEvent, ThemePreference } from "../types/models";
import type { LibraryRepository, SaveQrCommand } from "../app/adapters";
import {
  DEFAULT_HISTORY_LIMIT,
  DEFAULT_THEME,
  ITEM_SELECT_SQL,
  PAYEE_SELECT_SQL,
  SCHEMA_VERSION,
  STARTUP_SNAPSHOT_QUERIES,
} from "./startupSnapshot";

export type SqlScalar =
  string | number | boolean | null | ArrayBuffer | ArrayBufferView;

export type SqlRow = Record<string, SqlScalar | undefined>;

export type SqlResult = {
  readonly rows: ReadonlyArray<SqlRow>;
  readonly rowsAffected?: number;
  readonly insertId?: number;
};

export type SqlExecutor = {
  readonly execute: (
    sql: string,
    params?: Array<SqlScalar>,
  ) => Promise<SqlResult>;
};

export type SqlConnection = {
  readonly execute: SqlExecutor["execute"];
  readonly transaction: (
    fn: (tx: SqlExecutor) => Promise<void>,
  ) => Promise<void>;
  readonly close?: () => void;
};

const CATEGORY_COLUMN = "category TEXT NOT NULL DEFAULT 'Personal' CHECK (category IN ('Personal', 'Business'))";
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS payees (
    id TEXT PRIMARY KEY NOT NULL,
    manual_name TEXT NOT NULL CHECK (length(trim(manual_name)) > 0),
    lookup_key TEXT UNIQUE,
    cached_name TEXT,
    ${CATEGORY_COLUMN}
  )`,
  `CREATE TABLE IF NOT EXISTS payee_name_overrides (
    payee_id TEXT PRIMARY KEY REFERENCES payees(id) ON DELETE CASCADE,
    name_override TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS qr_entries (
    id TEXT PRIMARY KEY NOT NULL,
    payee_id TEXT NOT NULL REFERENCES payees(id) ON DELETE RESTRICT,
    payload TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    tags TEXT NOT NULL,
    note TEXT,
    keywords TEXT,
    fav INTEGER CHECK (fav IS NULL OR fav IN (0, 1)),
    used REAL,
    kind TEXT,
    url TEXT,
    city TEXT,
    position INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS qr_provider_overrides (
    qr_id TEXT PRIMARY KEY NOT NULL REFERENCES qr_entries(id) ON DELETE CASCADE,
    provider_id TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS qr_name_overrides (
    qr_id TEXT PRIMARY KEY NOT NULL REFERENCES qr_entries(id) ON DELETE CASCADE,
    display_name TEXT NOT NULL CHECK (length(trim(display_name)) > 0)
  )`,
  "CREATE INDEX IF NOT EXISTS qr_entries_payee_id ON qr_entries(payee_id)",
  "CREATE INDEX IF NOT EXISTS qr_entries_position ON qr_entries(position, id)",
  `CREATE TABLE IF NOT EXISTS scan_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    payload TEXT NOT NULL,
    timestamp INTEGER NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('UNHANDLED', 'SAVED', 'DISMISSED')),
    payee_id TEXT REFERENCES payees(id) ON DELETE SET NULL
  )`,
  "CREATE INDEX IF NOT EXISTS scan_history_status_timestamp ON scan_history(status, timestamp DESC, id DESC)",
  "CREATE INDEX IF NOT EXISTS scan_history_timestamp ON scan_history(timestamp DESC, id DESC)",
  `CREATE TABLE IF NOT EXISTS library_settings (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
  )`,
] as const;

export function createSqliteLibraryRepository(
  connection: SqlConnection,
): LibraryRepository {
  const ready = initialize(connection);
  let queue: Promise<void> = Promise.resolve();

  function transaction<T>(run: (tx: SqlExecutor) => Promise<T>): Promise<T> {
    const next = queue.then(async () => {
      await ready;
      let result!: T;
      await connection.transaction(async (tx) => {
        result = await run(tx);
      });
      return result;
    });
    queue = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  return {
    loadSnapshot: (historyLimit = DEFAULT_HISTORY_LIMIT) =>
      transaction(async (tx) => {
        const [theme, payees, items, unhandledRow, history] = await Promise.all(
          [
            readTheme(tx),
            readPrivatePayees(tx),
            readLibraryItems(tx),
            queryOne(tx, STARTUP_SNAPSHOT_QUERIES.unhandledScanCount),
            readScanPage(tx, historyLimit, 0),
          ],
        );
        return {
          theme,
          payees,
          items,
          unhandledScanCount: numberValue(unhandledRow?.count),
          history,
        };
      }),

    saveQr: (command) =>
      transaction(async (tx) => {
        if (command.fromScanId !== undefined) {
          const event = await selectScan(tx, command.fromScanId);
          if (!event || event.status !== "UNHANDLED") {
            throw new Error("scan_already_resolved");
          }
          if (event.payload !== command.payload) {
            throw new Error("scan_payload_mismatch");
          }
        }
        await upsertPayee(tx, command.payee);
        if (
          command.previousPayeeId &&
          command.previousPayeeId !== command.payee.id
        ) {
          const changed = await tx.execute(
            "UPDATE qr_entries SET payee_id = ? WHERE id = ? AND payee_id = ? AND payload = ?",
            [
              command.payee.id,
              command.id,
              command.previousPayeeId,
              command.payload,
            ],
          );
          if ((changed.rowsAffected ?? 0) !== 1) {
            throw new Error("qr_payee_conflict");
          }
          await tx.execute(
            "UPDATE scan_history SET payee_id = ? WHERE payload = ? AND status = 'SAVED'",
            [command.payee.id, command.payload],
          );
          await deleteOrphanPayee(tx, command.previousPayeeId);
        }
        const saved = await upsertQrEntry(tx, command);
        if (command.fromScanId !== undefined) {
          const updated = await tx.execute(
            "UPDATE scan_history SET status = 'SAVED', payee_id = ? WHERE payload = ? AND status = 'UNHANDLED'",
            [command.payee.id, command.payload],
          );
          if ((updated.rowsAffected ?? 0) < 1) {
            throw new Error("scan_already_resolved");
          }
        }
        return saved;
      }),

    saveBookmark: (listing) => transaction((tx) => upsertBookmark(tx, listing)),

    setFavorite: (itemId, favorite) =>
      transaction(async (tx) => {
        const result = await tx.execute(
          "UPDATE qr_entries SET fav = ? WHERE id = ?",
          [favorite ? 1 : 0, itemId],
        );
        return (result.rowsAffected ?? 0) === 1;
      }),

    markQrUsed: (qrId, usedAt) =>
      transaction(async (tx) => {
        if (!Number.isFinite(usedAt)) {
          throw new Error("qr_entry_invalid");
        }
        const result = await tx.execute(
          "UPDATE qr_entries SET used = ? WHERE id = ? AND url IS NULL",
          [usedAt, qrId],
        );
        return (result.rowsAffected ?? 0) === 1;
      }),

    removePayee: (payeeId) =>
      transaction(async (tx) => {
        const { rows: codes } = await tx.execute(
          "SELECT position FROM qr_entries WHERE payee_id = ? ORDER BY position DESC",
          [payeeId],
        );
        await tx.execute("DELETE FROM qr_entries WHERE payee_id = ?", [
          payeeId,
        ]);
        for (const code of codes) {
          await tx.execute(
            "UPDATE qr_entries SET position = position - 1 WHERE position > ?",
            [numberValue(code.position)],
          );
        }
        await deleteOrphanPayee(tx, payeeId);
      }),

    removeItem: (itemId) =>
      transaction(async (tx) => {
        const existing = await queryOne(
          tx,
          "SELECT payee_id, position FROM qr_entries WHERE id = ? LIMIT 1",
          [itemId],
        );
        if (!existing) {
          return false;
        }
        const payeeId = stringValue(existing.payee_id);
        const position = numberValue(existing.position);
        const result = await tx.execute("DELETE FROM qr_entries WHERE id = ?", [
          itemId,
        ]);
        await tx.execute(
          "UPDATE qr_entries SET position = position - 1 WHERE position > ?",
          [position],
        );
        await deleteOrphanPayee(tx, payeeId);
        return (result.rowsAffected ?? 0) === 1;
      }),

    recordScan: (payload, timestamp = Date.now()) =>
      transaction(async (tx) => {
        if (!payload) {
          throw new Error("scan_payload_empty");
        }
        const result = await tx.execute(
          `INSERT INTO scan_history (payload, timestamp, status, payee_id)
           VALUES (?, ?,
             CASE WHEN EXISTS (SELECT 1 FROM qr_entries WHERE payload = ? AND url IS NULL)
               THEN 'SAVED' ELSE 'UNHANDLED' END,
             (SELECT payee_id FROM qr_entries WHERE payload = ? AND url IS NULL LIMIT 1))`,
          [payload, timestamp, payload, payload],
        );
        const event =
          result.insertId !== undefined
            ? await selectScan(tx, result.insertId)
            : null;
        if (!event) {
          throw new Error("scan_insert_failed");
        }
        const existingQr = await selectQrByPayload(tx, payload);
        return { event, existingQr };
      }),

    dismissScan: (scanId) =>
      transaction(async (tx) => {
        const event = await selectScan(tx, scanId);
        if (!event || event.status !== "UNHANDLED") {
          return 0;
        }
        const result = await tx.execute(
          "UPDATE scan_history SET status = 'DISMISSED' WHERE payload = ? AND status = 'UNHANDLED'",
          [event.payload],
        );
        return result.rowsAffected ?? 0;
      }),

    resolveSavedScans: () =>
      transaction(async (tx) => {
        await tx.execute(STARTUP_SNAPSHOT_QUERIES.reconcileSavedScans);
      }),

    listScans: (limit = DEFAULT_HISTORY_LIMIT, offset = 0) =>
      transaction((tx) => readScanPage(tx, limit, offset)),

    renamePayee: (payeeId, name, contact, category) =>
      transaction(async (tx) => {
        const existing = await selectPayeeBy(tx, "id", payeeId);
        if (!existing) {
          throw new Error("payee_not_found");
        }
        const linked =
          contact === undefined
            ? existing.lookupKey
            : (contact?.lookupKey ?? null);
        const cachedName =
          contact === undefined
            ? existing.cachedName
            : (contact?.displayName ?? null);
        const trimmed = name.trim();
        if (!linked && !trimmed) {
          throw new Error("payee_name_required");
        }
        const updated: Payee = {
          id: payeeId,
          category: category ?? existing.category,
          manualName: linked ? existing.manualName : trimmed,
          lookupKey: linked,
          cachedName,
          ...(linked && trimmed ? { nameOverride: trimmed } : null),
        };
        await upsertPayee(tx, updated);
        if (!updated.nameOverride) {
          await tx.execute("DELETE FROM payee_name_overrides WHERE payee_id = ?", [payeeId]);
        }
        await syncPayeeQrNames(tx, payeeId, payeeDisplayName(updated));
        return updated;
      }),

    linkPayeeContact: (payeeId, lookupKey, cachedName, expectedKey) =>
      transaction(async (tx) => {
        const payee = await selectPayeeBy(tx, "id", payeeId);
        if (!payee || (expectedKey && payee.lookupKey !== expectedKey)) {
          return null;
        }
        const key = normalizeLookupKey(lookupKey);
        if (!key) {
          throw new Error("lookup_key_required");
        }
        const target = await selectPayeeBy(tx, "lookup_key", key);
        if (target && target.id !== payeeId) {
          await tx.execute(
            "UPDATE qr_entries SET payee_id = ? WHERE payee_id = ?",
            [target.id, payeeId],
          );
          await tx.execute(
            "UPDATE scan_history SET payee_id = ? WHERE payee_id = ?",
            [target.id, payeeId],
          );
          await deleteOrphanPayee(tx, payeeId);
        }
        const owner = target ?? payee;
        await upsertPayee(tx, { ...owner, lookupKey: key, cachedName });
        await syncPayeeQrNames(
          tx,
          owner.id,
          owner.nameOverride ?? cachedName ?? owner.manualName,
        );
        return owner.id;
      }),

    unlinkPayeeContact: (payeeId) =>
      transaction(async (tx) => {
        const payee = await selectPayeeBy(tx, "id", payeeId);
        if (!payee) {
          return false;
        }
        await upsertPayee(tx, {
          ...payee,
          lookupKey: null,
          cachedName: null,
        });
        await tx.execute(
          "DELETE FROM payee_name_overrides WHERE payee_id = ?",
          [payeeId],
        );
        await syncPayeeQrNames(tx, payeeId, payee.manualName);
        return true;
      }),

    setTheme: (theme) =>
      transaction(async (tx) => {
        await tx.execute(
          "INSERT INTO library_settings (key, value) VALUES ('theme', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
          [theme],
        );
      }),
  };
}

async function initialize(connection: SqlConnection): Promise<void> {
  await connection.execute("PRAGMA foreign_keys = ON");
  const foreignKeys = await queryOne(connection, "PRAGMA foreign_keys");
  if (Number(foreignKeys?.foreign_keys) !== 1) {
    connection.close?.();
    throw new Error("foreign_keys_unavailable");
  }
  const version = await queryOne(
    connection,
    STARTUP_SNAPSHOT_QUERIES.userVersion,
  );
  if (Number(version?.user_version) === SCHEMA_VERSION) {
    return;
  }
  await connection.transaction(async (tx) => {
    for (const sql of SCHEMA) {
      await tx.execute(sql);
    }
    const category = await queryOne(tx, "SELECT name FROM pragma_table_info('payees') WHERE name = 'category'");
    if (!category) {
      await tx.execute(`ALTER TABLE payees ADD COLUMN ${CATEGORY_COLUMN}`);
      // Earlier scans always wrote Personal. Use the first saved QR as the
      // same starting suggestion a new payee would get today.
      const { rows } = await tx.execute(
        `SELECT payee_id, kind, payload FROM payees p JOIN qr_entries q ON q.id = (
           SELECT id FROM qr_entries WHERE payee_id = p.id AND url IS NULL
           ORDER BY position DESC, id LIMIT 1
         )`,
      );
      for (const row of rows) {
        const code = inspectQrPayload(stringValue(row.payload)).code;
        if (row.kind === "Business" || suggestedPayeeCategory(code?.category) === "Business") {
          await tx.execute("UPDATE payees SET category = 'Business' WHERE id = ?", [stringValue(row.payee_id)]);
        }
      }
    }
    await tx.execute(
      "DELETE FROM payees WHERE NOT EXISTS (SELECT 1 FROM qr_entries WHERE payee_id = payees.id)",
    );
    await tx.execute(
      "INSERT OR IGNORE INTO library_settings (key, value) VALUES ('theme', ?)",
      [DEFAULT_THEME],
    );
    await tx.execute(`PRAGMA user_version = ${SCHEMA_VERSION}`);
  });
}

async function queryOne(
  executor: SqlExecutor,
  sql: string,
  params?: Array<SqlScalar>,
): Promise<SqlRow | undefined> {
  return (await executor.execute(sql, params)).rows[0];
}

async function readPrivatePayees(executor: SqlExecutor): Promise<Array<Payee>> {
  const { rows } = await executor.execute(STARTUP_SNAPSHOT_QUERIES.payees);
  return rows.map(mapPayee);
}

async function selectPayeeBy(
  executor: SqlExecutor,
  column: "id" | "lookup_key",
  value: string,
): Promise<Payee | null> {
  const row = await queryOne(
    executor,
    `${PAYEE_SELECT_SQL} WHERE ${column} = ? LIMIT 1`,
    [value],
  );
  return row ? mapPayee(row) : null;
}

async function upsertPayee(executor: SqlExecutor, payee: Payee): Promise<void> {
  if (!payee.manualName.trim()) {
    throw new Error("payee_name_required");
  }
  const lookupKey = normalizeLookupKey(payee.lookupKey);
  if (lookupKey) {
    const linked = await selectPayeeBy(executor, "lookup_key", lookupKey);
    if (linked && linked.id !== payee.id) {
      throw new Error("lookup_key_conflict");
    }
  }
  await executor.execute(
    `INSERT INTO payees (id, manual_name, lookup_key, cached_name, category) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET manual_name = excluded.manual_name,
       lookup_key = excluded.lookup_key, cached_name = excluded.cached_name,
       category = excluded.category`,
    [payee.id, payee.manualName, lookupKey, payee.cachedName, payee.category],
  );
  if (payee.nameOverride) {
    await executor.execute(
      `INSERT INTO payee_name_overrides (payee_id, name_override) VALUES (?, ?)
       ON CONFLICT(payee_id) DO UPDATE SET name_override = excluded.name_override`,
      [payee.id, payee.nameOverride],
    );
  }
}

async function syncPayeeQrNames(
  executor: SqlExecutor,
  payeeId: string,
  name: string,
): Promise<void> {
  await executor.execute(
    "UPDATE qr_entries SET name = ? WHERE payee_id = ? AND url IS NULL",
    [name, payeeId],
  );
}

async function readLibraryItems(
  executor: SqlExecutor,
): Promise<Array<LibraryItem>> {
  const { rows } = await executor.execute(STARTUP_SNAPSHOT_QUERIES.items);
  return rows.map(mapLibraryItem);
}

async function selectQrByPayload(
  executor: SqlExecutor,
  payload: string,
): Promise<SavedQr | null> {
  const row = await queryOne(
    executor,
    `${ITEM_SELECT_SQL} WHERE payload = ? AND url IS NULL LIMIT 1`,
    [payload],
  );
  if (!row) {
    return null;
  }
  const item = mapLibraryItem(row);
  return item.kind === "qr" ? item : null;
}

async function writeEntry(
  executor: SqlExecutor,
  isNew: boolean,
  params: Array<SqlScalar>,
): Promise<void> {
  if (isNew) {
    await executor.execute("UPDATE qr_entries SET position = position + 1");
  }
  await executor.execute(
    `INSERT INTO qr_entries (
      id, payee_id, payload, name, tags, fav, used, kind, url, city, position
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, name = excluded.name,
      tags = excluded.tags, fav = excluded.fav, used = excluded.used,
      kind = excluded.kind, url = excluded.url, city = excluded.city,
      position = excluded.position`,
    params,
  );
}

async function upsertQrEntry(
  executor: SqlExecutor,
  command: SaveQrCommand,
): Promise<SavedQr> {
  if (!command.id || !command.payload) {
    throw new Error("qr_entry_invalid");
  }
  const existing = await queryOne(
    executor,
    "SELECT id, payee_id, fav, used, position FROM qr_entries WHERE id = ? LIMIT 1",
    [command.id],
  );
  if (existing && stringValue(existing.payee_id) !== command.payee.id) {
    throw new Error("qr_payee_conflict");
  }
  const payloadMatch = await queryOne(
    executor,
    "SELECT id, payee_id FROM qr_entries WHERE payload = ? LIMIT 1",
    [command.payload],
  );
  if (payloadMatch && stringValue(payloadMatch.id) !== command.id) {
    throw new Error("qr_payload_conflict");
  }
  if (payloadMatch && stringValue(payloadMatch.payee_id) !== command.payee.id) {
    throw new Error("qr_payee_conflict");
  }

  const position = existing ? numberValue(existing.position) : 0;
  const fav = existing?.fav ?? null;
  const used = existing?.used ?? null;
  await writeEntry(executor, !existing, [
    command.id,
    command.payee.id,
    command.payload,
    payeeDisplayName(command.payee),
    "",
    fav,
    used,
    command.qrType,
    null,
    null,
    position,
  ]);
  if (command.providerOverride) {
    await executor.execute(
      "INSERT OR REPLACE INTO qr_provider_overrides (qr_id, provider_id) VALUES (?, ?)",
      [command.id, command.providerOverride],
    );
  } else if (existing) {
    await executor.execute(
      "DELETE FROM qr_provider_overrides WHERE qr_id = ?",
      [command.id],
    );
  }
  const qrNameOverride = command.qrNameOverride?.trim() || undefined;
  if (qrNameOverride) {
    await executor.execute(
      "INSERT OR REPLACE INTO qr_name_overrides (qr_id, display_name) VALUES (?, ?)",
      [command.id, qrNameOverride],
    );
  } else if (existing) {
    await executor.execute("DELETE FROM qr_name_overrides WHERE qr_id = ?", [
      command.id,
    ]);
  }
  return {
    kind: "qr",
    qrNameOverride,
    providerOverride: command.providerOverride,
    id: command.id,
    payload: command.payload,
    payeeId: command.payee.id,
    qrType: command.qrType,
    favorite: fav !== null && numberValue(fav) === 1,
    lastUsedAt: used === null ? null : numberValue(used),
    position,
  };
}

async function upsertBookmark(
  executor: SqlExecutor,
  listing: DirectoryListing,
): Promise<BookmarkedListing> {
  if (!listing.id || !listing.name.trim()) {
    throw new Error("qr_entry_invalid");
  }
  if (!parseListingUrl(listing.url)) {
    throw new Error("qr_url_invalid");
  }
  const existing = await queryOne(
    executor,
    "SELECT payee_id, fav, position FROM qr_entries WHERE id = ? LIMIT 1",
    [listing.id],
  );
  const payeeId = existing
    ? stringValue(existing.payee_id)
    : `listing-payee:${listing.id}`;
  const position = existing ? numberValue(existing.position) : 0;
  const fav = existing?.fav ?? null;

  await upsertPayee(executor, {
    id: payeeId,
    manualName: listing.name,
    category: "Personal",
    lookupKey: null,
    cachedName: null,
  });

  await writeEntry(executor, !existing, [
    listing.id,
    payeeId,
    `listing:${listing.id}`,
    listing.name,
    listing.state,
    fav,
    null,
    listing.institutionType,
    listing.url,
    listing.city,
    position,
  ]);

  return {
    ...listing,
    favorite: fav !== null && numberValue(fav) === 1,
    position,
  };
}

async function readScanPage(
  executor: SqlExecutor,
  limit: number,
  offset: number,
): Promise<Array<ScanEvent>> {
  validatePage(limit, offset);
  const { rows } = await executor.execute(STARTUP_SNAPSHOT_QUERIES.history, [
    limit,
    offset,
  ]);
  return rows.map(mapScanEvent);
}

async function selectScan(
  executor: SqlExecutor,
  id: number,
): Promise<ScanEvent | null> {
  const row = await queryOne(
    executor,
    "SELECT id, payload, timestamp, payee_id, status FROM scan_history WHERE id = ? LIMIT 1",
    [id],
  );
  return row ? mapScanEvent(row) : null;
}

function parseThemeValue(value: unknown): ThemePreference {
  if (value === "System" || value === "Light" || value === "Dark") {
    return value;
  }
  return DEFAULT_THEME;
}

async function readTheme(executor: SqlExecutor): Promise<ThemePreference> {
  const row = await queryOne(executor, STARTUP_SNAPSHOT_QUERIES.theme);
  return parseThemeValue(row?.value);
}

function isSqlRow(value: unknown): value is SqlRow {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.values(value).every(
      (field: unknown) =>
        field === null ||
        typeof field === "string" ||
        typeof field === "number",
    )
  );
}

export function parsePreloadedSnapshot(raw: string): LibrarySnapshot | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      !("payees" in parsed) ||
      !("items" in parsed) ||
      !("history" in parsed) ||
      !("unhandledScanCount" in parsed) ||
      !Array.isArray(parsed.payees) ||
      !Array.isArray(parsed.items) ||
      !Array.isArray(parsed.history) ||
      typeof parsed.unhandledScanCount !== "number" ||
      !Number.isFinite(parsed.unhandledScanCount)
    ) {
      return null;
    }
    const payeeRows: ReadonlyArray<unknown> = parsed.payees;
    const itemRows: ReadonlyArray<unknown> = parsed.items;
    const historyRows: ReadonlyArray<unknown> = parsed.history;
    if (
      !payeeRows.every(isSqlRow) ||
      !itemRows.every(isSqlRow) ||
      !historyRows.every(isSqlRow)
    ) {
      return null;
    }
    return {
      theme: parseThemeValue("theme" in parsed ? parsed.theme : undefined),
      payees: payeeRows.map(mapPayee),
      items: itemRows.map(mapLibraryItem),
      unhandledScanCount: parsed.unhandledScanCount,
      history: historyRows.map(mapScanEvent),
    };
  } catch {
    return null;
  }
}

function mapPayee(row: SqlRow): Payee {
  return {
    id: stringValue(row.id),
    manualName: stringValue(row.manual_name),
    category: row.category === "Business" ? "Business" : "Personal",
    ...(row.name_override ? { nameOverride: stringValue(row.name_override) } : null),
    lookupKey: nullableStringValue(row.lookup_key),
    cachedName: nullableStringValue(row.cached_name),
  };
}

function mapLibraryItem(row: SqlRow): LibraryItem {
  const favorite = row.fav !== null && numberValue(row.fav) === 1;
  const position = numberValue(row.position);
  const rawUrl = nullableStringValue(row.url);
  if (rawUrl) {
    const url = parseListingUrl(rawUrl);
    if (!url) {
      throw new Error("qr_url_invalid");
    }
    return {
      kind: "listing",
      id: stringValue(row.id),
      name: stringValue(row.name),
      institutionType: row.kind === "Surau" ? "Surau" : "Masjid",
      state: stringValue(row.tags),
      city: nullableStringValue(row.city) ?? "",
      url,
      favorite,
      position,
    };
  }
  return {
    kind: "qr",
    id: stringValue(row.id),
    payload: stringValue(row.payload),
    payeeId: stringValue(row.payee_id),
    qrNameOverride:
      typeof row.display_name === "string" ? row.display_name : undefined,
    providerOverride:
      typeof row.provider_id === "string" ? row.provider_id : undefined,
    qrType: row.kind === "Business" ? "Business" : "Personal",
    favorite,
    lastUsedAt: row.used === null ? null : numberValue(row.used),
    position,
  };
}

function mapScanEvent(row: SqlRow): ScanEvent {
  const status = stringValue(row.status);
  if (status !== "UNHANDLED" && status !== "SAVED" && status !== "DISMISSED") {
    throw new Error("scan_status_invalid");
  }
  return {
    id: numberValue(row.id),
    payload: stringValue(row.payload),
    timestamp: numberValue(row.timestamp),
    payeeId: nullableStringValue(row.payee_id),
    status,
  };
}

function stringValue(value: SqlScalar | undefined): string {
  if (typeof value === "string") {
    return value;
  }
  throw new Error("storage_value_invalid");
}

function nullableStringValue(value: SqlScalar | undefined): string | null {
  return value === null || value === undefined ? null : stringValue(value);
}

function numberValue(value: SqlScalar | undefined): number {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  throw new Error("storage_value_invalid");
}

function normalizeLookupKey(value: string | null | undefined): string | null {
  return value && value.length > 0 ? value : null;
}

async function deleteOrphanPayee(
  executor: SqlExecutor,
  payeeId: string,
): Promise<void> {
  await executor.execute(
    `DELETE FROM payees WHERE id = ?
     AND NOT EXISTS (SELECT 1 FROM qr_entries WHERE payee_id = ?)`,
    [payeeId, payeeId],
  );
}

function validatePage(limit: number, offset: number): void {
  if (!Number.isInteger(limit) || limit < 1 || limit > 1000) {
    throw new Error("page_limit_invalid");
  }
  if (!Number.isInteger(offset) || offset < 0) {
    throw new Error("page_offset_invalid");
  }
}
