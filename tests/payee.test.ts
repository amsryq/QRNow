import { rejects } from "node:assert/strict";
import { Database } from "bun:sqlite";
import { expect, test } from "bun:test";
import { createPayee, parseListingUrl } from "../src/domain/model";
import type { DirectoryListing } from "../src/domain/model";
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

function createInMemoryConnection(): SqlConnection {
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

  return {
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
}

test("payees exist only while a saved QR references them", async () => {
  const repo = createSqliteLibraryRepository(createInMemoryConnection());
  const first = createPayee("First");
  const second = createPayee("Second");

  expect(await repo.readPayees()).toEqual([]);

  const { event: scan } = await repo.recordScan("a");
  await repo.saveQr({
    id: "one",
    payload: "a",
    qrType: "Personal",
    payee: first,
    fromScanId: scan.id,
  });

  await rejects(
    repo.saveQr({
      id: "duplicate",
      payload: "a",
      qrType: "Personal",
      payee: second,
    }),
    /qr_payload_conflict/,
  );

  expect(await repo.readPayees()).toEqual([first]);

  await repo.saveQr({
    id: "two",
    payload: "b",
    qrType: "Personal",
    payee: first,
  });
  await repo.saveQr({
    id: "three",
    payload: "c",
    qrType: "Personal",
    payee: second,
  });
  await repo.removeItem("one");
  expect(await repo.readPayee(first.id)).toEqual(first);

  await repo.saveQr({
    id: "two",
    payload: "b",
    qrType: "Personal",
    payee: second,
    previousPayeeId: first.id,
  });
  expect(await repo.readPayee(first.id)).toBeNull();
  const scansAfter = await repo.listScans();
  expect(scansAfter.find((s) => s.id === scan.id)?.payeeId).toBeNull();

  await repo.removeItem("two");
  await repo.removeItem("three");
  expect(await repo.readPayees()).toEqual([]);
  await rejects(repo.renamePayee(second.id, "Renamed"), /payee_not_found/);
});

test("same names stay distinct until assignment, including scan history", async () => {
  const repo = createSqliteLibraryRepository(createInMemoryConnection());
  const a = createPayee("Ali");
  const b = createPayee("Ali");

  const { event: scan } = await repo.recordScan("bank");
  await repo.saveQr({
    id: "bank",
    payload: "bank",
    qrType: "Business",
    payee: a,
    fromScanId: scan.id,
  });
  await repo.saveQr({
    id: "wallet",
    payload: "wallet",
    qrType: "Business",
    payee: b,
  });
  expect((await repo.readPayees()).length).toBe(2);

  await repo.saveQr({
    id: "bank",
    payload: "bank",
    qrType: "Business",
    payee: b,
    previousPayeeId: a.id,
  });
  expect((await repo.readQrById("bank"))?.qrType).toBe("Business");
  expect((await repo.listScans()).find((s) => s.id === scan.id)?.payeeId).toBe(
    b.id,
  );
  expect(await repo.readPayees()).toEqual([b]);

  const typed = createPayee("Ali");
  await repo.saveQr({
    id: "bank",
    payload: "bank",
    qrType: "Business",
    payee: typed,
    previousPayeeId: b.id,
  });
  expect((await repo.readQrById("wallet"))?.payeeId).toBe(b.id);
  expect((await repo.readQrById("bank"))?.payeeId).toBe(typed.id);

  await repo.removeItem("wallet");
  await repo.removeItem("bank");
});

test("a contact with a changed lookup key owns both QRs and their scans", async () => {
  const repo = createSqliteLibraryRepository(createInMemoryConnection());
  const old = createPayee("Ali", "old", "Ali");
  const current = createPayee("Ali", "current", "Ali");

  const { event: scan } = await repo.recordScan("bank");
  await repo.saveQr({
    id: "bank",
    payload: "bank",
    qrType: "Personal",
    payee: old,
    fromScanId: scan.id,
  });
  await repo.saveQr({
    id: "wallet",
    payload: "wallet",
    qrType: "Personal",
    payee: current,
  });

  expect(
    await repo.linkPayeeContact(old.id, "current", "Ali", "old"),
  ).toBe(current.id);
  expect(await repo.readPayees()).toEqual([current]);
  const snapshot = await repo.loadSnapshot();
  expect(
    snapshot.items.map((item) =>
      item.kind === "qr" ? item.payeeId : undefined,
    ),
  ).toEqual([current.id, current.id]);
  expect((await repo.listScans()).find((s) => s.id === scan.id)?.payeeId).toBe(
    current.id,
  );
});

test("dismissScan reports all dismissed duplicates and bookmarks stay out of payees", async () => {
  const repo = createSqliteLibraryRepository(createInMemoryConnection());
  const { event: first } = await repo.recordScan("dup-payload", 100);
  await repo.recordScan("dup-payload", 200);
  expect(await repo.countUnhandledScans()).toBe(1);

  expect(await repo.dismissScan(first.id)).toBe(2);
  expect(await repo.countUnhandledScans()).toBe(0);

  const url = parseListingUrl("https://sedekah.je/masjid/masjid-test");
  if (!url) {
    throw new Error("Expected valid URL");
  }
  const listing: DirectoryListing = {
    kind: "listing",
    id: "listing-1",
    name: "Masjid Test",
    institutionType: "Masjid",
    state: "Selangor",
    city: "Klang",
    url,
  };
  await repo.saveBookmark(listing);
  expect(await repo.readPayees()).toEqual([]);
  const snapshot = await repo.loadSnapshot();
  expect(snapshot.items).toHaveLength(1);
  expect(snapshot.items[0]?.kind).toBe("listing");
});
