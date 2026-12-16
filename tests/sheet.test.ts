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

test("review and share navigate back inside one presentation", () => {
  const entry = { id: "one", payload: "raw", name: "Name", tags: "" };
  const root = {
    presentation: 7,
    sheet: { kind: "entry", mode: "scan", entry } as const,
    closing: false,
  };
  const review = transition(root, { kind: "review", entry });
  expect(review.sheet).toEqual({ kind: "entry", entry, mode: "edit" });
  const main = transition(review, "back");
  expect(main.sheet).toEqual({ kind: "entry", entry, mode: "details" });
  const share = transition(main, { kind: "entry", entry, mode: "preview" });
  expect(transition(share, "back")).toEqual(main);
  expect(main.presentation).toBe(7);
  expect(main.closing).toBe(false);
  expect(transition(main, "back").closing).toBe(true);
});

test("resuming preserves an editor and back returns to Stashes after saving", () => {
  const entry = { id: "one", payload: "raw", name: "Name", tags: "" };
  const stashes = transition(
    { presentation: 0, sheet: { kind: "closed" }, closing: false },
    "resume",
  );
  expect(stashes.sheet.kind).toBe("stashes");
  const editor = transition(stashes, { kind: "review", entry });
  expect(transition(editor, "resume")).toBe(editor);
  expect(transition(transition(editor, "back"), "back").sheet.kind).toBe("stashes");
});
