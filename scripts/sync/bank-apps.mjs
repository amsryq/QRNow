import { readFileSync, writeFileSync } from "node:fs";
import { BANK_OPTIONS } from "../../src/features/banks/catalog.ts";

const main = "android/app/src/main/";
const packages = BANK_OPTIONS.map((app) => app.androidPackage);

function syncBlock(path, pattern, lines) {
  const source = readFileSync(path, "utf8");
  if (!pattern.test(source)) {
    throw new Error(`Missing payment app block in ${path}`);
  }
  const newline = source.includes("\r\n") ? "\r\n" : "\n";
  const updated = source.replace(pattern, (_, start, end) =>
    [start, ...lines, end].join(newline),
  );
  if (updated !== source) {
    writeFileSync(path, updated);
  }
}

syncBlock(
  main + "AndroidManifest.xml",
  /(<!-- Payment apps -->)[\s\S]*?( {4}<!-- End payment apps -->)/,
  packages.map((name) => `    <package android:name="${name}" />`),
);
syncBlock(
  "Modules/LibraryStore/android/src/main/java/com/margelo/nitro/app/librarystore/HybridLibraryStore.kt",
  /(private val bankPackages = setOf\()[\s\S]*?(\))/,
  packages.map((name) => `  "${name}",`),
);
