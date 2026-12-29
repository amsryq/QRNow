import { rejects } from "node:assert/strict";
import { expect, test } from "bun:test";
import { inspectQrPayload } from "../../src/features/qr/metadata";
import { openLibrary } from "../../src/storage/connection";
import cases from "../fixtures/qr-cases.json";
import { createInMemoryConnection } from "../support/sqlite";

test("NitroUI saves, reloads, detects duplicates and removes a QR through the SQL bridge", async () => {
  const connection = createInMemoryConnection();
  const store = {
    async execute(sql: string, bindings: string) {
      return JSON.stringify(
        await connection.execute(sql, JSON.parse(bindings)),
      );
    },
  };
  try {
    const db = openLibrary(store);
    const raw = cases.find((item) => item.id === "personal")!.raw;
    const { code } = inspectQrPayload(raw);
    if (!code || code.verdict !== "eligible") {
      throw new Error("Expected eligible fixture");
    }

    const scan = await db.recordScan(raw);
    expect(scan.event.status).toBe("UNHANDLED");

    const saved = await db.saveQr({
      id: "qr-1",
      payload: raw,
      qrType: "Personal",
      qrNameOverride: "Test friend",
      payee: {
        id: "payee-1",
        category: "Personal",
        manualName: code.qrName,
        lookupKey: null,
        cachedName: null,
      },
      fromScanId: scan.event.id,
    });

    const executedOnReopen: Array<string> = [];
    const trackedStore = {
      async execute(sql: string, bindings: string) {
        executedOnReopen.push(sql);
        return store.execute(sql, bindings);
      },
    };
    const reopened = openLibrary(trackedStore);
    expect((await reopened.listScans())[0]?.status).toBe("SAVED");
    expect(
      executedOnReopen.some((sql) => sql.startsWith("CREATE ")),
    ).toBe(false);
    const snapshot = await reopened.loadSnapshot();
    expect(snapshot.items).toHaveLength(1);
    expect(
      snapshot.items[0]?.kind === "qr" && snapshot.items[0].qrNameOverride,
    ).toBe("Test friend");

    const duplicate = await reopened
      .saveQr({
        id: "qr-2",
        payload: raw,
        qrType: "Personal",
        qrNameOverride: "Duplicate",
        payee: {
          id: "payee-2",
          category: "Personal",
          manualName: code.qrName,
          lookupKey: null,
          cachedName: null,
        },
      })
      .catch((error: unknown) => error);
    expect(duplicate).toBeInstanceOf(Error);
    expect((await reopened.loadSnapshot()).items).toEqual(snapshot.items);

    await reopened.setFavorite(saved.id, true);
    const updated = await reopened.loadSnapshot();
    expect(updated.items[0]?.kind === "qr" && updated.items[0].favorite).toBe(
      true,
    );

    expect(await reopened.removeItem(saved.id)).toBe(true);
    expect((await reopened.loadSnapshot()).items).toEqual([]);
  } finally {
    connection.close?.();
  }
});

test("NitroUI SQL bridge rolls back on COMMIT failure and rejects malformed responses", async () => {
  const calls: Array<string> = [];
  const badStore = {
    async execute(sql: string) {
      calls.push(sql);
      if (sql === "COMMIT") {
        throw new Error("commit_failed");
      }
      if (sql === "PRAGMA foreign_keys") {
        return JSON.stringify({ rows: [{ foreign_keys: 1 }] });
      }
      return JSON.stringify({ rows: [] });
    },
  };
  const db = openLibrary(badStore);
  await rejects(db.loadSnapshot(), /commit_failed/);
  expect(calls).toContain("ROLLBACK");

  const invalidStore = {
    async execute() {
      return JSON.stringify({ rows: "bad" });
    },
  };
  await rejects(
    openLibrary(invalidStore).loadSnapshot(),
    /Invalid library response/,
  );
});
