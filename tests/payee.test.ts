import { rejects } from "node:assert/strict";
import { Database } from "bun:sqlite";
import { expect, mock, test } from "bun:test";

const sqlite = new Database(":memory:");
const executor = {
  async execute(sql: string, params: Array<string | number | null> = []) {
    const stmt = sqlite.query(sql);
    if (stmt.columnNames.length) {return { rows: stmt.all(...params) };}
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
