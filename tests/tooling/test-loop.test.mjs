import { EventEmitter } from "node:events";
import { spawnSync } from "node:child_process";
import { expect, test } from "bun:test";
import { quickChecks } from "../../scripts/test/quick.mjs";
import { findDevice, needsInstall } from "../../scripts/test/device.mjs";
import { startScreenRecord, videoFilename } from "../../scripts/android/screen-record.mjs";

test("quick checks focus on edited suites and broaden for shared code", () => {
  expect(quickChecks([])).toEqual([["test"]]);
  expect(quickChecks(["tests/app/engine.test.ts", "README.md"])).toEqual([
    ["test", "tests/app/engine.test.ts"],
  ]);
  expect(quickChecks(["tests/ui/QrPreview.smoke.tsx"])).toEqual([
    ["run", "test:ui:fast", "--runTestsByPath", "tests/ui/QrPreview.smoke.tsx"],
  ]);
  expect(
    quickChecks(["src/features/qr/QrPreview.tsx", "tests/ui/QrPreview.smoke.tsx"]),
  ).toEqual([
    ["test"],
    ["run", "test:ui:fast", "--runTestsByPath", "tests/ui/QrPreview.smoke.tsx"],
  ]);
  expect(
    quickChecks(["src/features/qr/QrPreview.tsx", "src/i18n/messages.ts"]),
  ).toEqual([["test"], ["run", "test:ui:fast"]]);
  expect(quickChecks(["tests/ui/deleted.smoke.tsx"])).toEqual([
    ["run", "test:ui:fast"],
  ]);
  expect(quickChecks(["tests/ui/palette.test.ts"])).toEqual([
    ["test", "tests/ui/palette.test.ts"],
  ]);
  expect(quickChecks(["tests/ui/mocks/renderer.tsx"])).toEqual([
    ["run", "test:ui:fast"],
  ]);
  expect(quickChecks(["src/ui/pickers/ContactPickerSheet.tsx"])).toEqual([
    ["test"],
    ["run", "test:ui:fast", "--runTestsByPath", "tests/ui/Pickers.smoke.tsx"],
  ]);
  for (const file of [
    "Modules/Store/src/Store.nitro.ts",
    "android/app/build.gradle.kts",
    "tests/fixtures/qr-variations.json",
  ]) {
    expect(quickChecks([file])).toEqual([
      ["test"],
      ["run", "verify", "--native"],
    ]);
  }
});

test("only reuse a prepared fixture with unchanged native inputs and same installed APK", () => {
  const previous = { key: "a", path: "package:/original/base.apk" };
  const device = (...args) => {
    if (args.includes("accessibility")) {
      return "";
    }
    if (args.includes("list")) {
      return "package:dev.amsryq.qrnow";
    }
    if (args.includes("dumpsys")) {
      return "versionName=1-live-maestro";
    }
    return previous.path;
  };
  expect(needsInstall(device, "a", previous, true)).toBe(false);
  expect(needsInstall(device, "b", previous, true)).toBe(true);
  expect(needsInstall(device, "a", previous, false)).toBe(true);
  expect(
    needsInstall(device, "a", { ...previous, path: "another" }, true),
  ).toBe(true);
  expect(needsInstall(() => "", "a", previous, true)).toBe(true);
  expect(() =>
    needsInstall(
      (...args) =>
        args.includes("package") ? "versionName=1" : device(...args),
      "a",
      previous,
      true,
    ),
  ).toThrow(/protected/);
  expect(() =>
    needsInstall(() => "Ui Automation[busy]", "a", previous, true),
  ).toThrow(/busy/);
});

test("only select the named AVD even when a phone and another emulator are connected", () => {
  const seen = [];
  const getDevice = (serial) => () => {
    seen.push(serial);
    return serial === "emulator-5558" ? "Medium_Phone_API_35" : "Other";
  };
  const devices =
    "phone\tdevice\r\nemulator-5554\tdevice\r\nemulator-5556\toffline";
  expect(findDevice(devices, getDevice)).toBeUndefined();
  expect(seen).toEqual(["emulator-5554"]);
  expect(findDevice(devices + "\r\nemulator-5558\tdevice", getDevice)).toBe(
    "emulator-5558",
  );
});

for (const args of [
  [],
  ["typo"],
  ["recent", "--device", "phone"],
  ["recent", "--device"],
  ["recent", "--baseline"],
  ["recent", "--capture", "--compare"],
  ["recent", "--record", "--record"],
  ["--record"],
]) {
  test(`device rejects ${JSON.stringify(args)} before boot or deployment`, () => {
    const result = spawnSync("node", ["scripts/test/device.mjs", ...args]);
    expect(result.status).toBe(1);
    expect(result.stdout.toString()).toContain("Flows:");
  });
}

test("videoFilename formats timestamp and flow slugs", () => {
  const fixed = new Date(2026, 11, 29, 9, 5, 7);
  expect(videoFilename([], fixed)).toBe("2026-12-29_090507-all.mp4");
  expect(videoFilename(["settings"], fixed)).toBe(
    "2026-12-29_090507-settings.mp4",
  );
  expect(videoFilename(["qr-details", "sharing", "recent", "payees"], fixed)).toBe(
    "2026-12-29_090507-qr-details-sharing-recent-etc.mp4",
  );
});

test("startScreenRecord stops with SIGINT, pulls, cleans remote file, and copies latest", async () => {
  const calls = [];
  const child = new EventEmitter();
  child.stderr = new EventEmitter();
  child.kill = () => {};

  const recorder = startScreenRecord({
    device: "emulator-5554",
    outputPath: "/repo/build/maestro-videos/run.mp4",
    latestPath: "/repo/build/maestro-videos/latest.mp4",
    remotePath: "/sdcard/test.mp4",
    spawnFn: (cmd, args) => {
      calls.push([cmd, ...args]);
      return child;
    },
    execFn: (cmd, args) => {
      calls.push([cmd, ...args]);
      if (args.includes("pkill")) {
        queueMicrotask(() => child.emit("close", 0));
      }
      return "";
    },
    mkdirFn: async () => {},
    statFn: async () => ({ size: 12_345 }),
    copyFileFn: async (src, dst) => {
      calls.push(["copy", src, dst]);
    },
  });

  const result = await recorder.stop();
  expect(result).toEqual({
    outputPath: "/repo/build/maestro-videos/run.mp4",
    latestPath: "/repo/build/maestro-videos/latest.mp4",
    bytes: 12_345,
  });
  expect(calls).toEqual([
    [
      "adb",
      "-s",
      "emulator-5554",
      "shell",
      "screenrecord",
      "--time-limit",
      "180",
      "--bit-rate",
      "4000000",
      "/sdcard/test.mp4",
    ],
    ["adb", "-s", "emulator-5554", "shell", "pkill", "-2", "screenrecord"],
    [
      "adb",
      "-s",
      "emulator-5554",
      "pull",
      "/sdcard/test.mp4",
      "/repo/build/maestro-videos/run.mp4",
    ],
    ["adb", "-s", "emulator-5554", "shell", "rm", "-f", "/sdcard/test.mp4"],
    [
      "copy",
      "/repo/build/maestro-videos/run.mp4",
      "/repo/build/maestro-videos/latest.mp4",
    ],
  ]);
});
