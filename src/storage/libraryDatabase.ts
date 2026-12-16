import { isSQLCipher, open } from "@op-engineering/op-sqlite";
import type { DB, Scalar, Transaction } from "@op-engineering/op-sqlite";
import { isValidListingUrl } from "../domain/library";
import type { Entry, ThemePreference } from "../domain/library";

export type Payee = {
  id: string;
  manualName: string;
  lookupKey: string | null;
  cachedName: string | null;
};

export type ScanStatus = "UNHANDLED" | "SAVED" | "DISMISSED";

export type LibrarySnapshot = {
  theme: ThemePreference;
  saved: Array<LibraryQrEntry>;
};

export type LibraryQrEntry = Entry & {
  payeeId: string;
  payee: Payee;
  position: number;
};

export type ScanHistoryEvent = {
  id: number;
  payload: string;
  timestamp: number;
  payeeId: string | null;
  status: ScanStatus;
};

export type LibraryDatabase = {
  readLibrary: () => Promise<LibrarySnapshot>;
  readPayees: () => Promise<Array<Payee>>;
  readPayee: (payeeId: string) => Promise<Payee | null>;
  readPayeeByLookupKey: (lookupKey: string) => Promise<Payee | null>;
  savePayee: (payee: Payee) => Promise<Payee>;
  updatePayeeLink: (
    payeeId: string,
    lookupKey: string | null,
    cachedName: string | null,
    expectedKey?: string,
  ) => Promise<string | null>;
  readQrEntries: () => Promise<Array<LibraryQrEntry>>;
  readQrEntry: (entryId: string) => Promise<LibraryQrEntry | null>;
  readQrEntryByPayload: (payload: string) => Promise<LibraryQrEntry | null>;
  resolveSavedScans: () => Promise<void>;
  countUnhandledScans: () => Promise<number>;
  saveQrEntry: (entry: Entry, payee: Payee, previousPayeeId?: string) => Promise<LibraryQrEntry>;
  saveScannedEntry: (
    scanId: number,
    entry: Entry,
    payee: Payee,
  ) => Promise<LibraryQrEntry>;
  reassignQrPayee: (entryId: string, payeeId: string) => Promise<boolean>;
  removeQrEntry: (entryId: string) => Promise<boolean>;
  recordScan: (payload: string, timestamp?: number) => Promise<number>;
  readScan: (scanId: number) => Promise<ScanHistoryEvent | null>;
  updateScanStatus: (
    scanId: number,
    status: ScanStatus,
    payeeId?: string | null,
  ) => Promise<boolean>;
  dismissScan: (scanId: number) => Promise<boolean>;
  readScanHistory: (
    limit?: number,
    offset?: number,
  ) => Promise<Array<ScanHistoryEvent>>;
  readTheme: () => Promise<ThemePreference>;
  setTheme: (theme: ThemePreference) => Promise<void>;
};

type SqlRow = Record<string, Scalar>;
type Executor = Pick<DB, "execute"> | Pick<Transaction, "execute">;
type DbConnection = { key: string; db: DB; ready: Promise<void> };

let connection: DbConnection | null = null;

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS payees (
    id TEXT PRIMARY KEY NOT NULL,
    manual_name TEXT NOT NULL CHECK (length(trim(manual_name)) > 0),
    lookup_key TEXT UNIQUE,
    cached_name TEXT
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

/** Opens one SQLCipher connection for the process; native Keystore code supplies the key. */
export function draftPayee(
  manualName: string,
  lookupKey: string | null = null,
  cachedName: string | null = null,
): Payee {
  return { id: createId("payee"), manualName, lookupKey, cachedName };
}

export function createLibraryDatabase(encryptionKey: string): LibraryDatabase {
  if (!encryptionKey) {throw new Error("storage_key_missing");}
  if (!isSQLCipher()) {throw new Error("sqlcipher_unavailable");}

  if (connection && connection.key !== encryptionKey) {
    throw new Error("storage_key_changed");
  }
  if (!connection) {
    // Native Keystore provisioning owns cleanup of library.v1 and its alias; there is no legacy migration path here.
    const db = open({ name: "qrnow-library-v2.sqlite", encryptionKey });
    connection = { key: encryptionKey, db, ready: initialize(db) };
  }
  const current = connection;

  async function transaction<T>(
    run: (tx: Transaction) => Promise<T>,
  ): Promise<T> {
    await current.ready;
    let result!: T;
    await current.db.transaction(async (tx) => {
      result = await run(tx);
    });
    return result;
  }

  return {
    readLibrary: () =>
      transaction(async (tx) => {
        const theme = await readTheme(tx);
        const saved = await readQrEntries(tx);
        return { saved, theme };
      }),

    readPayees: () =>
      transaction(async (tx) => {
        const { rows } = await tx.execute(
          "SELECT id, manual_name, lookup_key, cached_name FROM payees ORDER BY manual_name COLLATE NOCASE, id",
        );
        return rows.map(mapPayee);
      }),

    readPayee: (payeeId) => transaction((tx) => selectPayee(tx, payeeId)),

    readPayeeByLookupKey: (lookupKey) =>
      transaction((tx) => selectPayeeByLookupKey(tx, lookupKey)),

    savePayee: (payee) =>
      transaction(async (tx) => {
        if (!(await selectPayee(tx, payee.id))) {throw new Error("payee_not_found");}
        await upsertPayee(tx, payee);
        return { ...payee, lookupKey: normalizeLookupKey(payee.lookupKey) };
      }),

    updatePayeeLink: (payeeId, lookupKey, cachedName, expectedKey) =>
      transaction(async (tx) => {
        const payee = await selectPayee(tx, payeeId);
        if (!payee || (expectedKey && payee.lookupKey !== expectedKey)) {
          return null;
        }
        const key = normalizeLookupKey(lookupKey);
        const target = key ? await selectPayeeByLookupKey(tx, key) : null;
        if (target && target.id !== payeeId) {
          await tx.execute("UPDATE qr_entries SET payee_id = ? WHERE payee_id = ?", [target.id, payeeId]);
          await tx.execute("UPDATE scan_history SET payee_id = ? WHERE payee_id = ?", [target.id, payeeId]);
          await deleteOrphanPayee(tx, payeeId);
        }
        const owner = target ?? payee;
        await upsertPayee(tx, { ...owner, lookupKey: key, cachedName });
        return owner.id;
      }),

    readQrEntries: () => transaction((tx) => readQrEntries(tx)),

    readQrEntry: (entryId) => transaction((tx) => selectQrEntry(tx, entryId)),

    readQrEntryByPayload: (payload) =>
      transaction((tx) => selectQrEntryByPayload(tx, payload)),

    resolveSavedScans: () =>
      transaction(async (tx) => {
        await tx.execute(
          `UPDATE scan_history SET status = 'SAVED',
             payee_id = (SELECT payee_id FROM qr_entries WHERE payload = scan_history.payload LIMIT 1)
           WHERE status = 'UNHANDLED'
             AND EXISTS (SELECT 1 FROM qr_entries WHERE payload = scan_history.payload)`,
        );
      }),

    countUnhandledScans: () =>
      transaction(async (tx) => {
        const { rows } = await tx.execute(
          "SELECT COUNT(DISTINCT payload) AS count FROM scan_history WHERE status = 'UNHANDLED'",
        );
        return numberValue(rows[0]?.count);
      }),

    saveQrEntry: (entry, payee, previousPayeeId) =>
      transaction(async (tx) => {
        await upsertPayee(tx, payee);
        if (previousPayeeId && previousPayeeId !== payee.id) {
          const changed = await tx.execute(
            "UPDATE qr_entries SET payee_id = ? WHERE id = ? AND payee_id = ? AND payload = ?",
            [payee.id, entry.id, previousPayeeId, entry.payload],
          );
          if (changed.rowsAffected !== 1) {throw new Error("qr_payee_conflict");}
          await tx.execute(
            "UPDATE scan_history SET payee_id = ? WHERE payload = ? AND status = 'SAVED'",
            [payee.id, entry.payload],
          );
          await deleteOrphanPayee(tx, previousPayeeId);
        }
        return upsertQrEntry(tx, entry, payee);
      }),

    saveScannedEntry: (scanId, entry, payee) =>
      transaction(async (tx) => {
        const event = await selectScan(tx, scanId);
        if (!event || event.status !== "UNHANDLED")
          {throw new Error("scan_already_resolved");}
        if (event.payload !== entry.payload)
          {throw new Error("scan_payload_mismatch");}
        await upsertPayee(tx, payee);
        const saved = await upsertQrEntry(tx, entry, payee);
        const changed = await tx.execute(
          "UPDATE scan_history SET status = 'SAVED', payee_id = ? WHERE payload = ? AND status = 'UNHANDLED'",
          [payee.id, event.payload],
        );
        if (changed.rowsAffected < 1)
          {throw new Error("scan_already_resolved");}
        return saved;
      }),

    reassignQrPayee: (entryId, payeeId) =>
      transaction(async (tx) => {
        const entry = await selectQrEntry(tx, entryId);
        if (!entry) {return false;}
        if (!(await selectPayee(tx, payeeId)))
          {throw new Error("payee_not_found");}
        if (entry.payeeId === payeeId) {return true;}
        const result = await tx.execute(
          "UPDATE qr_entries SET payee_id = ? WHERE id = ?",
          [payeeId, entryId],
        );
        await deleteOrphanPayee(tx, entry.payeeId);
        return result.rowsAffected === 1;
      }),

    removeQrEntry: (entryId) =>
      transaction(async (tx) => {
        const entry = await selectQrEntry(tx, entryId);
        if (!entry) {return false;}
        const result = await tx.execute("DELETE FROM qr_entries WHERE id = ?", [
          entryId,
        ]);
        await tx.execute(
          "UPDATE qr_entries SET position = position - 1 WHERE position > ?",
          [entry.position],
        );
        await deleteOrphanPayee(tx, entry.payeeId);
        return result.rowsAffected === 1;
      }),

    recordScan: (payload, timestamp = Date.now()) =>
      transaction(async (tx) => {
        if (!payload) {throw new Error("scan_payload_empty");}
        const result = await tx.execute(
          `INSERT INTO scan_history (payload, timestamp, status, payee_id)
           VALUES (?, ?,
             CASE WHEN EXISTS (SELECT 1 FROM qr_entries WHERE payload = ?)
               THEN 'SAVED' ELSE 'UNHANDLED' END,
             (SELECT payee_id FROM qr_entries WHERE payload = ? LIMIT 1))`,
          [payload, timestamp, payload, payload],
        );
        if (result.insertId === undefined)
          {throw new Error("scan_insert_failed");}
        return result.insertId;
      }),

    readScan: (scanId) => transaction((tx) => selectScan(tx, scanId)),

    updateScanStatus: (scanId, status, payeeId = null) =>
      transaction(async (tx) => {
        if (payeeId !== null && !(await selectPayee(tx, payeeId))) {
          throw new Error("payee_not_found");
        }
        const result = await tx.execute(
          "UPDATE scan_history SET status = ?, payee_id = ? WHERE id = ? AND status = 'UNHANDLED'",
          [status, payeeId, scanId],
        );
        return result.rowsAffected === 1;
      }),

    dismissScan: (scanId) =>
      transaction(async (tx) => {
        const event = await selectScan(tx, scanId);
        if (!event || event.status !== "UNHANDLED") {return false;}
        const result = await tx.execute(
          "UPDATE scan_history SET status = 'DISMISSED' WHERE payload = ? AND status = 'UNHANDLED'",
          [event.payload],
        );
        return result.rowsAffected === 1;
      }),

    readScanHistory: (limit = 100, offset = 0) =>
      transaction(async (tx) => {
        validatePage(limit, offset);
        const { rows } = await tx.execute(
          `SELECT id, payload, timestamp, payee_id, status FROM scan_history
         ORDER BY (status = 'UNHANDLED') DESC, timestamp DESC, id DESC LIMIT ? OFFSET ?`,
          [limit, offset],
        );
        return rows.map(mapScanEvent);
      }),

    readTheme: () => transaction(readTheme),

    setTheme: (theme) =>
      transaction(async (tx) => {
        await tx.execute(
          "INSERT INTO library_settings (key, value) VALUES ('theme', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
          [theme],
        );
      }),
  };
}

async function initialize(db: DB): Promise<void> {
  await db.execute("PRAGMA foreign_keys = ON");
  const foreignKeys = await db.execute("PRAGMA foreign_keys");
  if (Number(foreignKeys.rows[0]?.foreign_keys) !== 1) {
    db.close();
    throw new Error("foreign_keys_unavailable");
  }
  await db.transaction(async (tx) => {
    for (const sql of SCHEMA) {await tx.execute(sql);}
    await tx.execute(
      "DELETE FROM payees WHERE NOT EXISTS (SELECT 1 FROM qr_entries WHERE payee_id = payees.id)",
    );
    await tx.execute(
      "INSERT OR IGNORE INTO library_settings (key, value) VALUES ('theme', 'System')",
    );
  });
}

async function selectPayee(
  executor: Executor,
  id: string,
): Promise<Payee | null> {
  const { rows } = await executor.execute(
    "SELECT id, manual_name, lookup_key, cached_name FROM payees WHERE id = ? LIMIT 1",
    [id],
  );
  return rows[0] ? mapPayee(rows[0]) : null;
}

async function selectPayeeByLookupKey(
  executor: Executor,
  lookupKey: string,
): Promise<Payee | null> {
  const { rows } = await executor.execute(
    "SELECT id, manual_name, lookup_key, cached_name FROM payees WHERE lookup_key = ? LIMIT 1",
    [lookupKey],
  );
  return rows[0] ? mapPayee(rows[0]) : null;
}

async function upsertPayee(executor: Executor, payee: Payee): Promise<void> {
  if (!payee.manualName.trim()) {throw new Error("payee_name_required");}
  const lookupKey = normalizeLookupKey(payee.lookupKey);
  if (lookupKey) {
    const linked = await selectPayeeByLookupKey(executor, lookupKey);
    if (linked && linked.id !== payee.id)
      {throw new Error("lookup_key_conflict");}
  }
  await executor.execute(
    `INSERT INTO payees (id, manual_name, lookup_key, cached_name) VALUES (?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET manual_name = excluded.manual_name,
       lookup_key = excluded.lookup_key, cached_name = excluded.cached_name`,
    [payee.id, payee.manualName, lookupKey, payee.cachedName],
  );
}

async function readQrEntries(
  executor: Executor,
  entryId?: string,
): Promise<Array<LibraryQrEntry>> {
  const select = `SELECT q.id, q.payee_id, q.payload, q.name, q.tags,
      q.fav, q.used, q.kind, q.url, q.city, q.position,
      p.manual_name AS payee_manual_name, p.lookup_key AS payee_lookup_key,
      p.cached_name AS payee_cached_name
    FROM qr_entries q JOIN payees p ON p.id = q.payee_id`;
  const { rows } = entryId
    ? await executor.execute(
        `${select} WHERE q.id = ? ORDER BY q.position, q.id`,
        [entryId],
      )
    : await executor.execute(`${select} ORDER BY q.position, q.id`);
  return rows.map(mapQrEntry);
}

async function selectQrEntry(
  executor: Executor,
  id: string,
): Promise<LibraryQrEntry | null> {
  return (await readQrEntries(executor, id))[0] ?? null;
}

async function selectQrEntryByPayload(
  executor: Executor,
  payload: string,
): Promise<LibraryQrEntry | null> {
  const { rows } = await executor.execute(
    `SELECT q.id, q.payee_id, q.payload, q.name, q.tags,
      q.fav, q.used, q.kind, q.url, q.city, q.position,
      p.manual_name AS payee_manual_name, p.lookup_key AS payee_lookup_key,
      p.cached_name AS payee_cached_name
     FROM qr_entries q JOIN payees p ON p.id = q.payee_id
     WHERE q.payload = ? LIMIT 1`,
    [payload],
  );
  return rows[0] ? mapQrEntry(rows[0]) : null;
}

async function upsertQrEntry(
  executor: Executor,
  entry: Entry,
  payee: Payee,
): Promise<LibraryQrEntry> {
  validateEntry(entry);
  const { rows: idRows } = await executor.execute(
    "SELECT id, payee_id, position FROM qr_entries WHERE id = ? LIMIT 1",
    [entry.id],
  );
  const existing = idRows[0] as SqlRow | undefined;
  if (existing && stringValue(existing.payee_id) !== payee.id) {
    throw new Error("qr_payee_conflict");
  }
  const { rows: payloadRows } = await executor.execute(
    "SELECT id, payee_id FROM qr_entries WHERE payload = ? LIMIT 1",
    [entry.payload],
  );
  const payloadMatch = payloadRows[0] as SqlRow | undefined;
  if (payloadMatch && stringValue(payloadMatch.id) !== entry.id) {
    throw new Error("qr_payload_conflict");
  }
  if (payloadMatch && stringValue(payloadMatch.payee_id) !== payee.id) {
    throw new Error("qr_payee_conflict");
  }

  const oldPosition = existing ? numberValue(existing.position) : 0;
  const position = existing ? oldPosition : 0;
  if (!existing)
    {await executor.execute("UPDATE qr_entries SET position = position + 1");}
  await executor.execute(
    `INSERT INTO qr_entries (
      id, payee_id, payload, name, tags, note, keywords, fav, used, kind, url, city, position
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, name = excluded.name,
      tags = excluded.tags, note = excluded.note, keywords = excluded.keywords,
      fav = excluded.fav, used = excluded.used, kind = excluded.kind,
      url = excluded.url, city = excluded.city, position = excluded.position`,
    [
      entry.id,
      payee.id,
      entry.payload,
      entry.name,
      entry.kind ? entry.tags : "",
      null,
      null,
      entry.fav === undefined ? null : entry.fav ? 1 : 0,
      entry.used ?? null,
      entry.kind ?? entry.qrType ?? "Personal",
      entry.url ?? null,
      entry.city ?? null,
      position,
    ],
  );
  return {
    ...entry,
    contact: payee.manualName,
    contactId: payee.lookupKey ?? undefined,
    payeeId: payee.id,
    payee,
    position,
  };
}

async function selectScan(
  executor: Executor,
  id: number,
): Promise<ScanHistoryEvent | null> {
  const { rows } = await executor.execute(
    "SELECT id, payload, timestamp, payee_id, status FROM scan_history WHERE id = ? LIMIT 1",
    [id],
  );
  return rows[0] ? mapScanEvent(rows[0]) : null;
}

async function readTheme(executor: Executor): Promise<ThemePreference> {
  const { rows } = await executor.execute(
    "SELECT value FROM library_settings WHERE key = 'theme' LIMIT 1",
  );
  const value = rows[0]?.value;
  if (value === "System" || value === "Light" || value === "Dark") {return value;}
  return "System";
}

function mapPayee(row: SqlRow): Payee {
  return {
    id: stringValue(row.id),
    manualName: stringValue(row.manual_name),
    lookupKey: nullableStringValue(row.lookup_key),
    cachedName: nullableStringValue(row.cached_name),
  };
}

function mapQrEntry(row: SqlRow): LibraryQrEntry {
  const payee: Payee = {
    id: stringValue(row.payee_id),
    manualName: stringValue(row.payee_manual_name),
    lookupKey: nullableStringValue(row.payee_lookup_key),
    cachedName: nullableStringValue(row.payee_cached_name),
  };
  const fav = row.fav === null ? undefined : numberValue(row.fav) === 1;
  const used = row.used === null ? undefined : numberValue(row.used);
  const entry: Entry = {
    id: stringValue(row.id),
    payload: stringValue(row.payload),
    name: stringValue(row.name),
    tags: row.url ? stringValue(row.tags) : "",
    qrType: row.url ? undefined : row.kind === "Business" ? "Business" : "Personal",
    contact: payee.manualName,
    contactId: payee.lookupKey ?? undefined,
    fav,
    used,
    kind: row.url ? nullableStringValue(row.kind) ?? undefined : undefined,
    url: nullableStringValue(row.url) ?? undefined,
    city: nullableStringValue(row.city) ?? undefined,
  };
  return {
    ...entry,
    payeeId: payee.id,
    payee,
    position: numberValue(row.position),
  };
}

function mapScanEvent(row: SqlRow): ScanHistoryEvent {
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

function stringValue(value: Scalar | undefined): string {
  if (typeof value === "string") {return value;}
  throw new Error("storage_value_invalid");
}

function nullableStringValue(value: Scalar | undefined): string | null {
  return value === null || value === undefined ? null : stringValue(value);
}

function numberValue(value: Scalar | undefined): number {
  if (typeof value === "number" && Number.isFinite(value)) {return value;}
  throw new Error("storage_value_invalid");
}

function normalizeLookupKey(value: string | null | undefined): string | null {
  return value && value.length > 0 ? value : null;
}

function validateEntry(entry: Entry): void {
  if (
    !entry.id ||
    !entry.payload ||
    typeof entry.name !== "string" ||
    typeof entry.tags !== "string"
  ) {
    throw new Error("qr_entry_invalid");
  }
  if (entry.used !== undefined && !Number.isFinite(entry.used))
    {throw new Error("qr_entry_invalid");}
  if (entry.url !== undefined && !isValidListingUrl(entry.url))
    {throw new Error("qr_url_invalid");}
}

async function deleteOrphanPayee(
  executor: Executor,
  payeeId: string,
): Promise<void> {
  await executor.execute(
    `DELETE FROM payees WHERE id = ?
     AND NOT EXISTS (SELECT 1 FROM qr_entries WHERE payee_id = ?)`,
    [payeeId, payeeId],
  );
}

function validatePage(limit: number, offset: number): void {
  if (!Number.isInteger(limit) || limit < 1 || limit > 1000)
    {throw new Error("page_limit_invalid");}
  if (!Number.isInteger(offset) || offset < 0)
    {throw new Error("page_offset_invalid");}
}

function createId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}
