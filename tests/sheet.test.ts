import { expect, test } from "bun:test";
import { transition } from "../src/state/useSheet";
test("retains the draft until native dismissal and queues a replacement", () => {
  const open = transition(
    { presentation: 0, sheet: { kind: "closed" }, closing: false },
    { kind: "add" },
  );
  const closing = transition(open, "close");
  expect(closing.sheet).toBe(open.sheet);
  expect(transition(open, "dismissed").sheet.kind).toBe("closed");
  const queued = transition(closing, { kind: "recent" });
  expect(transition(queued, "dismissed")).toEqual({
    presentation: 1,
    sheet: { kind: "recent" },
    closing: false,
  });
});
