import { isSQLCipher, open } from "@op-engineering/op-sqlite";
import type { DB } from "@op-engineering/op-sqlite";
import type { LibraryRepository } from "../domain/ports";
import type { SqlConnection } from "./sqliteLibraryRepository";
import { createSqliteLibraryRepository } from "./sqliteLibraryRepository";

type CachedConnection = {
  readonly key: string;
  readonly repository: LibraryRepository;
};

let cached: CachedConnection | null = null;

function wrapDb(db: DB): SqlConnection {
  return {
    execute: (sql, params) => db.execute(sql, params),
    transaction: (fn) => db.transaction((tx) => fn(tx)),
    close: () => db.close(),
  };
}

/** Opens the single SQLCipher connection for the process; native Keystore code supplies the key. */
export function openEncryptedLibrary(encryptionKey: string): LibraryRepository {
  if (!encryptionKey) {
    throw new Error("storage_key_missing");
  }
  if (!isSQLCipher()) {
    throw new Error("sqlcipher_unavailable");
  }
  if (cached && cached.key !== encryptionKey) {
    throw new Error("storage_key_changed");
  }
  if (!cached) {
    // Native Keystore provisioning owns cleanup of library.v1 and its alias; there is no legacy migration path here.
    const db = open({ name: "qrnow-library-v2.sqlite", encryptionKey });
    cached = {
      key: encryptionKey,
      repository: createSqliteLibraryRepository(wrapDb(db)),
    };
  }
  return cached.repository;
}
