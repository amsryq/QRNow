import { rejects } from "node:assert/strict";
import { Database } from "bun:sqlite";
import { expect, mock, test } from "bun:test";

const sqlite = new Database(":memory:");
const executor = {
  async execute(sql: string, params: Array<string | number | null> = []) {
    const stmt = sqlite.query(sql);
    if (stmt.columnNames.length) {
      return { rows: stmt.all(...params) };
    }
    const result = stmt.run(...params);
    return {
      rows: [],
      rowsAffected: result.changes,
      insertId: result.lastInsertRowid,
    };
  },
};

await mock.module("@op-engineering/op-sqlite", () => ({
  isSQLCipher: () => true,
  open: () => ({
    ...executor,
    async transaction(run: (tx: typeof executor) => Promise<void>) {
      sqlite.run("BEGIN");
      try {
        await run(executor);
        sqlite.run("COMMIT");
      } catch (error) {
        sqlite.run("ROLLBACK");
        throw error;
      }
    },
  }),
}));

test("payees exist only while a saved QR references them", async () => {
  const { createLibraryDatabase, draftPayee } =
    await import("../src/storage/libraryDatabase");
  const db = createLibraryDatabase("test");
  const first = draftPayee("First");
  const second = draftPayee("Second");
  const entry = { id: "one", payload: "a", name: "First", tags: "" };
  expect(await db.readPayees()).toEqual([]);
  const scan = await db.recordScan(entry.payload);
  await db.saveScannedEntry(scan, entry, first);
  await rejects(
    db.saveQrEntry({ ...entry, id: "duplicate" }, second),
    /qr_payload_conflict/,
  );
  expect(await db.readPayees()).toEqual([first]);
  await db.saveQrEntry({ ...entry, id: "two", payload: "b" }, first);
  await db.saveQrEntry({ ...entry, id: "three", payload: "c" }, second);
  await db.removeQrEntry("one");
  expect(await db.readPayee(first.id)).toEqual(first);
  await db.reassignQrPayee("two", second.id);
  expect(await db.readPayee(first.id)).toBeNull();
  expect((await db.readScan(scan))?.payeeId).toBeNull();
  await db.removeQrEntry("two");
  await db.removeQrEntry("three");
  expect(await db.readPayees()).toEqual([]);
  await rejects(db.savePayee(second), /payee_not_found/);
});

test("same names stay distinct until assignment, including scan history", async () => {
  const { createLibraryDatabase, draftPayee } =
    await import("../src/storage/libraryDatabase");
  const db = createLibraryDatabase("test");
  const a = draftPayee("Ali");
  const b = draftPayee("Ali");
  const qr = {
    id: "bank",
    payload: "bank",
    name: "Ali",
    tags: "",
    qrType: "Business" as const,
  };
  const scan = await db.recordScan(qr.payload);
  await db.saveScannedEntry(scan, qr, a);
  await db.saveQrEntry({ ...qr, id: "wallet", payload: "wallet" }, b);
  expect((await db.readPayees()).length).toBe(2);
  await db.saveQrEntry(qr, b, a.id);
  expect((await db.readQrEntry(qr.id))?.qrType).toBe("Business");
  expect((await db.readScan(scan))?.payeeId).toBe(b.id);
  expect(await db.readPayees()).toEqual([b]);
  const typed = draftPayee("Ali");
  await db.saveQrEntry(qr, typed, b.id);
  expect((await db.readQrEntry("wallet"))?.payeeId).toBe(b.id);
  expect((await db.readQrEntry("bank"))?.payeeId).toBe(typed.id);
  await db.removeQrEntry("wallet");
  await db.removeQrEntry("bank");
});

test("a contact with a changed lookup key owns both QRs and their scans", async () => {
  const { createLibraryDatabase, draftPayee } =
    await import("../src/storage/libraryDatabase");
  const db = createLibraryDatabase("test");
  const old = draftPayee("Ali", "old", "Ali");
  const current = draftPayee("Ali", "current", "Ali");
  const qr = { id: "bank", payload: "bank", name: "Ali", tags: "" };
  const scan = await db.recordScan(qr.payload);
  await db.saveScannedEntry(scan, qr, old);
  await db.saveQrEntry({ ...qr, id: "wallet", payload: "wallet" }, current);
  expect(await db.updatePayeeLink(old.id, "current", "Ali", "old")).toBe(current.id);
  expect(await db.readPayees()).toEqual([current]);
  expect((await db.readQrEntries()).map((entry) => entry.payeeId)).toEqual([
    current.id, current.id,
  ]);
  expect((await db.readScan(scan))?.payeeId).toBe(current.id);
  await db.removeQrEntry("wallet");
  await db.removeQrEntry("bank");
});
