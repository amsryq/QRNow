import { rejects } from "node:assert/strict";
import { expect, test } from "bun:test";
import { createPayee, payeeDisplayName } from "../../../src/features/payees/model";
import { parseListingUrl } from "../../../src/features/discover/listings";
import type { DirectoryListing } from "../../../src/types/models";
import { createSqliteLibraryRepository } from "../../../src/storage/libraryRepository";
import { createInMemoryConnection } from "../../support/sqlite";
import cases from "../../fixtures/qr-cases.json";

test("payees exist only while a saved QR references them", async () => {
  const repo = createSqliteLibraryRepository(createInMemoryConnection());
  const first = createPayee("First");
  const second = createPayee("Second");

  expect((await repo.loadSnapshot()).payees).toEqual([]);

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

  expect((await repo.loadSnapshot()).payees).toEqual([first]);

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
  expect(
    (await repo.loadSnapshot()).payees.find((p) => p.id === first.id),
  ).toEqual(first);

  await repo.saveQr({
    id: "two",
    payload: "b",
    qrType: "Personal",
    payee: second,
    previousPayeeId: first.id,
  });
  expect(
    (await repo.loadSnapshot()).payees.find((p) => p.id === first.id) ?? null,
  ).toBeNull();
  const scansAfter = await repo.listScans();
  expect(scansAfter.find((s) => s.id === scan.id)?.payeeId).toBeNull();

  await repo.removeItem("two");
  await repo.removeItem("three");
  expect((await repo.loadSnapshot()).payees).toEqual([]);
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
  expect((await repo.loadSnapshot()).payees.length).toBe(2);

  await repo.saveQr({
    id: "bank",
    payload: "bank",
    qrType: "Business",
    payee: b,
    previousPayeeId: a.id,
  });
  const snap1 = await repo.loadSnapshot();
  const bankQr = snap1.items.find((i) => i.kind === "qr" && i.id === "bank");
  expect(bankQr?.kind === "qr" ? bankQr.qrType : undefined).toBe("Business");
  expect((await repo.listScans()).find((s) => s.id === scan.id)?.payeeId).toBe(
    b.id,
  );
  expect(snap1.payees).toEqual([b]);

  const typed = createPayee("Ali");
  await repo.saveQr({
    id: "bank",
    payload: "bank",
    qrType: "Business",
    payee: typed,
    previousPayeeId: b.id,
  });
  const snap2 = await repo.loadSnapshot();
  const qrOf = (id: string) => {
    const entry = snap2.items.find((i) => i.kind === "qr" && i.id === id);
    return entry?.kind === "qr" ? entry : undefined;
  };
  expect(qrOf("wallet")?.payeeId).toBe(b.id);
  expect(qrOf("bank")?.payeeId).toBe(typed.id);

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
  const snapshot = await repo.loadSnapshot();
  expect(snapshot.payees).toEqual([current]);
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
  expect((await repo.loadSnapshot()).unhandledScanCount).toBe(1);

  expect(await repo.dismissScan(first.id)).toBe(2);
  expect((await repo.loadSnapshot()).unhandledScanCount).toBe(0);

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
  const snapshot = await repo.loadSnapshot();
  expect(snapshot.payees).toEqual([]);
  expect(snapshot.items).toHaveLength(1);
  expect(snapshot.items[0]?.kind).toBe("listing");
});

test("bank and display name edits persist and reset without changing the QR payload", async () => {
  const repo = createSqliteLibraryRepository(createInMemoryConnection());
  await repo.loadSnapshot();
  const qr = { id: "one", payload: "original", qrType: "Personal", payee: createPayee("Ali") } as const;
  await repo.saveQr(qr);
  await repo.saveQr({ ...qr, providerOverride: "cimb", qrNameOverride: "  Cafe  " });
  expect((await repo.loadSnapshot()).items[0]).toMatchObject({
    providerOverride: "cimb",
    qrNameOverride: "Cafe",
    payload: "original",
  });
  await repo.saveQr({ ...qr, qrNameOverride: "   " });
  const entry = (await repo.loadSnapshot()).items[0];
  expect(entry.kind === "qr" && entry.qrNameOverride).toBeUndefined();
  expect(entry.kind === "qr" && entry.providerOverride).toBeUndefined();
});

test("linked names follow contacts until overridden and revert when cleared", async () => {
  const db = createInMemoryConnection();
  const repo = createSqliteLibraryRepository(db);
  const payee = createPayee("Original");
  await repo.saveQr({ id: "qr", payload: "a", qrType: "Personal", payee });
  await repo.renamePayee(payee.id, "", { lookupKey: "a", displayName: "Ali" });
  const current = async () => (await repo.loadSnapshot()).payees[0];
  expect(payeeDisplayName(await current())).toBe("Ali");
  await repo.renamePayee(payee.id, " Abang ");
  await repo.linkPayeeContact(payee.id, "b", "Ali Hassan", "a");
  expect(payeeDisplayName(await current())).toBe("Abang");
  expect((await current()).cachedName).toBe("Ali Hassan");
  await repo.renamePayee(payee.id, "");
  expect(payeeDisplayName(await current())).toBe("Ali Hassan");
  await repo.renamePayee(payee.id, "Original", null);
  expect(await current()).toEqual(payee);
});

test("upgrading a linked v1 payee keeps its contact and original name", async () => {
  const db = createInMemoryConnection();
  const repo = createSqliteLibraryRepository(db);
  const payee = createPayee("Original", "contact", "Ali");
  await repo.saveQr({ id: "legacy", payload: "a", qrType: "Personal", payee });
  await db.execute("DROP TABLE payee_name_overrides");
  await db.execute("ALTER TABLE payees DROP COLUMN category");
  await db.execute("PRAGMA user_version = 1");
  const upgraded = createSqliteLibraryRepository(db);
  expect((await upgraded.loadSnapshot()).payees).toEqual([payee]);
  await upgraded.renamePayee(payee.id, "Abang");
  expect(payeeDisplayName((await upgraded.loadSnapshot()).payees[0])).toBe("Abang");
});

test("v2 payees use the first QR as a suggestion and keep later category edits on reopen", async () => {
  const db = createInMemoryConnection();
  const repo = createSqliteLibraryRepository(db);
  const payee = createPayee("Shop", "contact", "Shop contact");
  await repo.saveQr({ id: "first", payload: cases[1].raw, qrType: "Personal", payee });
  await repo.saveQr({ id: "second", payload: cases[0].raw, qrType: "Personal", payee });
  await repo.renamePayee(payee.id, "Local shop");
  await db.execute("ALTER TABLE payees DROP COLUMN category");
  await db.execute("PRAGMA user_version = 2");

  const upgraded = createSqliteLibraryRepository(db);
  const snapshot = await upgraded.loadSnapshot();
  expect(snapshot.payees).toEqual([{ ...payee, category: "Business", nameOverride: "Local shop" }]);
  expect(snapshot.items.map((item) => item.id)).toEqual(["second", "first"]);
  await upgraded.renamePayee(payee.id, "Local shop", undefined, "Personal");
  const reopened = await createSqliteLibraryRepository(db).loadSnapshot();
  expect(reopened.payees).toEqual([{ ...payee, nameOverride: "Local shop" }]);
  expect(reopened.items).toEqual(snapshot.items);
});
