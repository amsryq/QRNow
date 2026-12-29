import { readFileSync, writeFileSync } from "node:fs";
import {
  DEFAULT_HISTORY_LIMIT,
  DEFAULT_THEME,
  SCHEMA_VERSION,
  STARTUP_SNAPSHOT_QUERIES,
} from "../../src/storage/startupSnapshot.ts";

const DEFAULT_TARGET_PATH =
  "Modules/LibraryStore/android/src/main/java/com/margelo/nitro/app/librarystore/HybridLibraryStore.kt";
const BLOCK_START =
  "    // Generated from STARTUP_SNAPSHOT by bun scripts/sync/startup-snapshot.mjs";
const BLOCK_END = "    // End generated startup snapshot";

function kotlinString(value) {
  return `"${value
    .replaceAll("\\", String.raw`\\`)
    .replaceAll('"', String.raw`\"`)
    .replaceAll("$", String.raw`\$`)
    .replaceAll("\r", String.raw`\r`)
    .replaceAll("\n", String.raw`\n`)
    .replaceAll("\t", String.raw`\t`)}"`;
}

function renderBlock(newline) {
  return [
    BLOCK_START,
    `    private const val SCHEMA_VERSION = ${SCHEMA_VERSION}L`,
    `    private const val DEFAULT_THEME = ${kotlinString(DEFAULT_THEME)}`,
    `    private const val DEFAULT_HISTORY_LIMIT = ${DEFAULT_HISTORY_LIMIT}`,
    `    private const val USER_VERSION_SQL = ${kotlinString(STARTUP_SNAPSHOT_QUERIES.userVersion)}`,
    `    private const val UNHANDLED_SCAN_COUNT_SQL = ${kotlinString(STARTUP_SNAPSHOT_QUERIES.unhandledScanCount)}`,
    `    private const val RECONCILE_SAVED_SCANS_SQL = ${kotlinString(STARTUP_SNAPSHOT_QUERIES.reconcileSavedScans)}`,
    `    private const val THEME_SQL = ${kotlinString(STARTUP_SNAPSHOT_QUERIES.theme)}`,
    `    private const val PAYEES_SQL = ${kotlinString(STARTUP_SNAPSHOT_QUERIES.payees)}`,
    `    private const val ITEMS_SQL = ${kotlinString(STARTUP_SNAPSHOT_QUERIES.items)}`,
    `    private const val HISTORY_SQL = ${kotlinString(STARTUP_SNAPSHOT_QUERIES.history)}`,
    BLOCK_END,
  ].join(newline);
}

const args = process.argv.slice(2);
const check = args.includes("--check");
const targetPath = args.find((arg) => arg !== "--check") ?? DEFAULT_TARGET_PATH;

const source = readFileSync(targetPath, "utf8");
const start = source.indexOf(BLOCK_START);
const end = source.indexOf(BLOCK_END);
if (start === -1 || end === -1 || end <= start) {
  throw new Error(`Missing generated startup snapshot block in ${targetPath}`);
}

const newline = source.includes("\r\n") ? "\r\n" : "\n";
const updated =
  source.slice(0, start) +
  renderBlock(newline) +
  source.slice(end + BLOCK_END.length);

if (updated !== source) {
  if (check) {
    process.stderr.write(
      `${targetPath} is out of date. Run: bun scripts/sync/startup-snapshot.mjs\n`,
    );
    process.exit(1);
  }
  writeFileSync(targetPath, updated);
}
