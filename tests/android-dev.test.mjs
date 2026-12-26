import { expect, test } from "bun:test";
import { delimiter, join } from "node:path";
import { gradleEnv, selectAbi } from "../scripts/android-dev.mjs";

test("selects the first supported NitroUI ABI reported by Android", () => {
  expect(selectAbi("x86_64,x86,arm64-v8a")).toBe("x86_64");
  expect(selectAbi("arm64-v8a,armeabi-v7a")).toBe("arm64-v8a");
  expect(() => selectAbi("x86,armeabi-v7a")).toThrow();
});

test("auto-detects ccache or sccache without overriding explicit launcher env vars", () => {
  const dir = "/tools";
  const pathEnv = { PATH: [dir, "/other"].join(delimiter) };

  const withCcache = gradleEnv(
    pathEnv,
    "linux",
    (p) => p === join(dir, "ccache"),
  );
  expect(withCcache.CMAKE_C_COMPILER_LAUNCHER).toBe("ccache");
  expect(withCcache.CMAKE_CXX_COMPILER_LAUNCHER).toBe("ccache");
  expect(withCcache.CCACHE_COMPILERCHECK).toBe("content");

  const withSccache = gradleEnv(
    pathEnv,
    "linux",
    (p) => p === join(dir, "sccache"),
  );
  expect(withSccache.CMAKE_C_COMPILER_LAUNCHER).toBe("sccache");
  expect(withSccache.CMAKE_CXX_COMPILER_LAUNCHER).toBe("sccache");
  expect(withSccache.CCACHE_COMPILERCHECK).toBeUndefined();

  const explicit = { ...pathEnv, CMAKE_CXX_COMPILER_LAUNCHER: "" };
  expect(
    gradleEnv(explicit, "linux", (p) => p === join(dir, "ccache")),
  ).toBe(explicit);
});
