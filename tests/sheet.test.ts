import { expect, test } from "bun:test";
import { transition } from "../src/app/sheetState";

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
  const root = {
    presentation: 7,
    sheet: { kind: "scan", scanId: 42 } as const,
    closing: false,
  };
  const review = transition(root, { kind: "reviewQr", qrId: "one" });
  expect(review.sheet).toEqual({ kind: "qr", qrId: "one", view: "edit" });
  const main = transition(review, "back");
  expect(main.sheet).toEqual({ kind: "qr", qrId: "one", view: "details" });
  const share = transition(main, {
    kind: "qr",
    qrId: "one",
    view: "preview",
  });
  expect(transition(share, "back")).toEqual(main);
  expect(main.presentation).toBe(7);
  expect(main.closing).toBe(false);
  expect(transition(main, "back").closing).toBe(true);
});

test("resuming preserves an editor and back returns to Stashes after saving", () => {
  const stashes = transition(
    { presentation: 0, sheet: { kind: "closed" }, closing: false },
    "resume",
  );
  expect(stashes.sheet.kind).toBe("stashes");
  const editor = transition(stashes, { kind: "reviewQr", qrId: "one" });
  expect(transition(editor, "resume")).toBe(editor);
  expect(transition(transition(editor, "back"), "back").sheet.kind).toBe(
    "stashes",
  );
});
