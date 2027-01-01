import initSqlJs from "sql.js";
import { openDB } from "idb";
import { createSqliteLibraryRepository } from "../src/storage/libraryRepository";
import type { SqlExecutor } from "../src/storage/libraryRepository";

import type { DBSchema } from "idb";
interface LibraryDB extends DBSchema {
  library: { key: string; value: Snapshot };
  keys: { key: string; value: CryptoKey };
}
type Snapshot = {
  revision: number;
  iv: Uint8Array<ArrayBuffer>;
  data: ArrayBuffer;
};

export async function openRepository() {
  const SQL = await initSqlJs({ locateFile: () => "/sql-wasm.wasm" });
  const store = await openDB<LibraryDB>("qrnow", 1, {
    upgrade(db) {
      db.createObjectStore("library");
      db.createObjectStore("keys");
    },
  });
  const generated = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
  const setup = store.transaction(["library", "keys"], "readwrite");
  const snapshot: Snapshot | undefined = await setup
    .objectStore("library")
    .get("snapshot");
  let key = await setup.objectStore("keys").get("key");
  if (!key) {
    if (snapshot) {
      throw Error("Missing library key");
    }
    key = generated;
    await setup.objectStore("keys").add(key, "key");
  }
  await setup.done;
  const bytes = snapshot
    ? new Uint8Array(
        await crypto.subtle.decrypt(
          { name: "AES-GCM", iv: snapshot.iv },
          key,
          snapshot.data,
        ),
      )
    : undefined;
  const db = new SQL.Database(bytes);
  let revision = snapshot?.revision ?? 0;
  let blocked = false;
  const execute: SqlExecutor["execute"] = async (sql, params = []) => {
    const statement = db.prepare(sql);
    try {
      statement.bind(
        params.map((p) => {
          if (typeof p === "object" && p !== null) {
            throw Error("Unexpected blob");
          }
          return typeof p === "boolean" ? Number(p) : p;
        }),
      );
      const rows = [];
      while (statement.step()) {
        rows.push(statement.getAsObject());
      }
      return {
        rows,
        rowsAffected: db.getRowsModified(),
        insertId: /^\s*INSERT/i.test(sql)
          ? Number(db.exec("SELECT last_insert_rowid()")[0].values[0][0])
          : undefined,
      };
    } finally {
      statement.free();
    }
  };
  const changes = () =>
    db
      .exec(
        "SELECT total_changes(), (SELECT user_version FROM pragma_user_version)",
      )[0]
      .values[0].join("/");
  return createSqliteLibraryRepository({
    execute,
    async transaction(run) {
      if (blocked) {
        throw Error("Reload required");
      }
      const before = changes();
      db.run("BEGIN");
      try {
        await run({ execute });
        db.run("COMMIT");
      } catch (error) {
        try {
          db.run("ROLLBACK");
        } catch {
          // Ignore rollback failure so the original error surfaces.
        }
        throw error;
      }
      if (before === changes()) {
        return;
      }
      // sql.js reopens the connection on export, resetting connection pragmas.
      try {
        const data = new Uint8Array(db.export());
        db.run("PRAGMA foreign_keys=ON");
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const encrypted = await crypto.subtle.encrypt(
          { name: "AES-GCM", iv },
          key,
          data,
        );
        const tx = store.transaction("library", "readwrite");
        const current: Snapshot | undefined = await tx.store.get("snapshot");
        if ((current?.revision ?? 0) !== revision) {
          throw Error("Library changed in another tab");
        }
        await tx.store.put(
          { revision: ++revision, iv, data: encrypted },
          "snapshot",
        );
        await tx.done;
        if (revision === 2) {
          void navigator.storage?.persist?.().catch(() => false);
        }
      } catch (error) {
        // Never acknowledge or reuse an in-memory commit that failed to persist.
        blocked = true;
        window.dispatchEvent(new Event("library-blocked"));
        throw error;
      }
    },
  });
}
