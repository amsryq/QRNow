import { Database } from "bun:sqlite";
import type {
  SqlConnection,
  SqlExecutor,
  SqlRow,
  SqlScalar,
} from "../src/storage/sqliteLibraryRepository";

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

export function createInMemoryConnection(): SqlConnection {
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
