import { expect, test } from "bun:test";
import { selectAbi } from "../scripts/android-dev.mjs";

test("selects the first supported NitroUI ABI reported by Android", () => {
  expect(selectAbi("x86_64,x86,arm64-v8a")).toBe("x86_64");
  expect(selectAbi("arm64-v8a,armeabi-v7a")).toBe("arm64-v8a");
  expect(() => selectAbi("x86,armeabi-v7a")).toThrow();
});
