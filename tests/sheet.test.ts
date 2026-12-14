import { expect, test } from "bun:test";
import { shouldDismiss } from "../src/state/useSheet";

test("a short pull springs back unless released with downward speed", () => {
  expect(shouldDismiss(30, 0, 260)).toBe(false);
  expect(shouldDismiss(30, 1000, 260)).toBe(true);
  expect(shouldDismiss(5, 1200, 260)).toBe(false);
});

test("dismissal distance scales with the sheet and is capped for tall forms", () => {
  expect(shouldDismiss(90, 0, 220)).toBe(true);
  expect(shouldDismiss(90, 0, 720)).toBe(false);
  expect(shouldDismiss(180, 0, 720)).toBe(true);
});

test("reversing a drag before release keeps the sheet open", () => {
  expect(shouldDismiss(210, -500, 640)).toBe(false);
});
