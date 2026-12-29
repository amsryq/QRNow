import { expect, test } from "bun:test";

test("Android fragment animations match the app motion definitions", () => {
  const result = Bun.spawnSync([
    "bun",
    "scripts/sync/navigation.mjs",
    "--check",
  ]);
  expect(result.exitCode, result.stderr.toString()).toBe(0);
});
