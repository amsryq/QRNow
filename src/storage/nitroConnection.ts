import type { LibraryRepository } from "../domain/ports";
import { createSqliteLibraryRepository } from "./sqliteLibraryRepository";
import type { SqlExecutor, SqlResult } from "./sqliteLibraryRepository";

function isSqlResult(value: unknown): value is SqlResult {
  return (
    typeof value === "object" &&
    value !== null &&
    "rows" in value &&
    Array.isArray(value.rows) &&
    value.rows.every(
      (row: unknown) =>
        typeof row === "object" &&
        row !== null &&
        !Array.isArray(row) &&
        Object.values(row).every(
          (field: unknown) =>
            field === null ||
            typeof field === "string" ||
            typeof field === "number",
        ),
    ) &&
    (!("rowsAffected" in value) || typeof value.rowsAffected === "number") &&
    (!("insertId" in value) || typeof value.insertId === "number")
  );
}

export function openLibrary(store: {
  execute(sql: string, bindings: string): Promise<string>;
}): LibraryRepository {
  const execute: SqlExecutor["execute"] = async (sql, params = []) => {
    const bindings = params.map((value) => {
      if (value !== null && typeof value === "object") {
        throw new Error("Unexpected blob");
      }
      return typeof value === "boolean" ? Number(value) : value;
    });
    const result: unknown = JSON.parse(
      await store.execute(sql, JSON.stringify(bindings)),
    );
    if (!isSqlResult(result)) {
      throw new Error("Invalid library response");
    }
    return result;
  };
  return createSqliteLibraryRepository({
    execute,
    async transaction(run) {
      await execute("BEGIN");
      try {
        await run({ execute });
        await execute("COMMIT");
      } catch (error) {
        await execute("ROLLBACK").catch(() => undefined);
        throw error;
      }
    },
  });
}
