import { expect, test } from "bun:test";
import { delimiter, join } from "node:path";
import {
  assertAutomationFree,
  assertFixtureTarget,
  connectedEmulators,
  gradleEnv,
  selectAbi,
  selectEmulator,
} from "../../scripts/android/dev.mjs";

test("detects a busy Android automation session before Maestro setup", () => {
  expect(() =>
    assertAutomationFree(
      () => "State\r\nUi Automation[eventTypes=TYPES_ALL_MASK]",
    ),
  ).toThrow(/busy/);
  expect(() => assertAutomationFree(() => "Global Info")).not.toThrow();
});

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
  expect(gradleEnv(explicit, "linux", (p) => p === join(dir, "ccache"))).toBe(
    explicit,
  );
});

const installed =
  (version) =>
  (...args) =>
    args.includes("dumpsys")
      ? "  versionName=" + version
      : "package:dev.amsryq.qrnow";

test("Maestro only replaces or resets a marked fixture", () => {
  expect(() => assertFixtureTarget(installed("0.1.0"), true)).toThrow();
  expect(() => assertFixtureTarget(installed("0.1.0"))).toThrow();
  expect(() => assertFixtureTarget(installed("0.1.0-maestro"))).not.toThrow();
  expect(() => assertFixtureTarget(() => "")).toThrow();
  expect(() => assertFixtureTarget(() => "", true)).not.toThrow();
  expect(() => assertFixtureTarget(() => "Error: unavailable", true)).toThrow();
});

test("auto-selects the unique fixture, ignoring phones, offline and legacy packages", () => {
  const devices = connectedEmulators((command, serial, ...args) => {
    if (command === "devices") {
      return "phone\tdevice\r\nemulator-5554\tdevice\r\nemulator-5556\tdevice\r\nemulator-5558\toffline\r\nemulator-5560\tdevice";
    }
    if (serial === "emulator-5560") {
      return "package:dev.amsryq.qrnow.maestro";
    }
    return installed(serial === "emulator-5556" ? "0.1-maestro" : "0.1")(
      ...args,
    );
  });
  expect(devices.map((device) => device.install)).toEqual([
    "regular",
    "fixture",
    "empty",
  ]);
  expect(selectEmulator(devices)).toBe("emulator-5556");
  expect(selectEmulator(devices.slice(2))).toBe("emulator-5560");
  expect(() => selectEmulator([])).toThrow();
  expect(() => selectEmulator([devices[0], devices[2]])).toThrow();
  expect(() =>
    selectEmulator([
      ...devices,
      { serial: "emulator-5562", install: "fixture" },
    ]),
  ).toThrow();
});
