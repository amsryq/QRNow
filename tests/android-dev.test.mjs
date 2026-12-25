import { expect, test } from "bun:test";
import {
  classifyChangedFiles,
  formatDoctorBuildLine,
} from "../scripts/android-dev.mjs";

test("classifyChangedFiles separates clean, non-app, js, android, and native changes", () => {
  expect(classifyChangedFiles([])).toEqual({ kind: "clean", label: "clean" });
  expect(
    classifyChangedFiles([".agents/skills/qrnow-testing/SKILL.md", "docs/android-testing.md"]),
  ).toEqual({
    kind: "non-app",
    label: "non-app (no APK rebuild needed)",
  });
  expect(classifyChangedFiles(["src/ui/primitives/InfoDialog.tsx"])).toEqual({
    kind: "js",
    label: "js-only (Metro Fast Refresh; no APK rebuild needed)",
  });
  expect(
    classifyChangedFiles(["android/app/src/main/java/dev/amsryq/qrnow/MainActivity.kt"]),
  ).toEqual({
    kind: "android",
    label: "kotlin/android",
  });
  expect(classifyChangedFiles(["android/app/build.gradle.kts"])).toEqual({
    kind: "native",
    label: "native-deps/codegen (needs full build)",
  });
  expect(classifyChangedFiles(["src/platform/NativeQRTools.ts"])).toEqual({
    kind: "native",
    label: "native-deps/codegen (needs full build)",
  });
});

test("formatDoctorBuildLine clarifies when no APK rebuild is needed", () => {
  expect(
    formatDoctorBuildLine({
      abi: "x86_64",
      skipNative: false,
      changeKind: "js",
      metroRunning: true,
    }),
  ).toBe(
    "abi=x86_64, next=none (Metro Fast Refresh; if rebuilt: full-native (CMake runs))",
  );
  expect(
    formatDoctorBuildLine({
      abi: "x86_64",
      skipNative: true,
      changeKind: "js",
      metroRunning: false,
    }),
  ).toBe(
    "abi=x86_64, next=none (start Metro; if rebuilt: fast-kotlin (CMake skipped))",
  );
  expect(
    formatDoctorBuildLine({
      abi: "x86_64",
      skipNative: false,
      changeKind: "clean",
      metroRunning: true,
    }),
  ).toBe("abi=x86_64, next=none (if rebuilt: full-native (CMake runs))");
  expect(
    formatDoctorBuildLine({
      abi: "x86_64",
      skipNative: true,
      changeKind: "android",
      metroRunning: true,
    }),
  ).toBe("abi=x86_64, next=fast-kotlin (CMake skipped)");
  expect(
    formatDoctorBuildLine({
      abi: "arm64-v8a",
      skipNative: false,
      changeKind: "native",
      metroRunning: true,
    }),
  ).toBe("abi=arm64-v8a, next=full-native (CMake runs)");
});
