import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "bun:test";
import { splitStaticFramework } from "../../node_modules/nitro-ui-bundler/src/staticFramework.ts";

const repoRoot = resolve(import.meta.dirname, "../..");

test("Android release static framework bundles a single React instance", async () => {
  const appConfig = JSON.parse(
    readFileSync(resolve(repoRoot, "app.json"), "utf8"),
  );
  const split = await splitStaticFramework(
    resolve(repoRoot, "src/index.tsx"),
    {
      mode: "production",
      platform: "android",
      reactCompiler: true,
      appPlugins: {
        root: repoRoot,
        entries: appConfig.bundler?.plugins ?? [],
      },
    },
    false,
    false,
  );

  const combined = `${split.framework}\n${split.app}`;
  const reactEntries = [
    ...combined.matchAll(/^\/\/ (.*react\/index\.js)$/gm),
  ].map((match) => match[1]);
  const sharedInternals = combined.match(/\bvar ReactSharedInternals\s*=\s*\{/g) ?? [];

  expect(reactEntries).toEqual(["node_modules/react/index.js"]);
  expect(sharedInternals).toHaveLength(1);
});
