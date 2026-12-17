import { expect, test } from "bun:test";
import { transition } from "../src/app/sheetState";

const EMPTY = { nextId: 0, stack: [] } as const;

test("retains the draft until native dismissal and queues a replacement", () => {
  const open = transition(EMPTY, { kind: "add" });
  expect(open.stack).toEqual([
    { id: 0, sheet: { kind: "add" }, closing: false },
  ]);
  const closing = transition(open, "close");
  expect(closing.stack).toEqual([
    { id: 0, sheet: { kind: "add" }, closing: true },
  ]);
  expect(transition(open, { kind: "dismissed", id: 0 }).stack).toEqual([]);
  const queued = transition(closing, { kind: "recent" });
  expect(transition(queued, { kind: "dismissed", id: 0 })).toEqual({
    nextId: 2,
    stack: [{ id: 1, sheet: { kind: "recent" }, closing: false }],
  });
});

test("stacks sheets and dismisses top sheet on back or whole stack on close", () => {
  const root = transition(EMPTY, { kind: "payee", payeeId: "p1" });
  const details = transition(root, { kind: "qr", qrId: "one", view: "details" });
  const share = transition(details, {
    kind: "qr",
    qrId: "one",
    view: "preview",
  });
  expect(share.stack.map((entry) => entry.sheet.kind)).toEqual([
    "payee",
    "qr",
    "qr",
  ]);

  const closingTop = transition(share, "back");
  expect(closingTop.stack.map((entry) => entry.closing)).toEqual([
    false,
    false,
    true,
  ]);
  const afterBack = transition(closingTop, {
    kind: "dismissed",
    id: share.stack[2].id,
  });
  expect(afterBack.stack).toEqual(details.stack);

  const closingAll = transition(afterBack, "close");
  expect(closingAll.stack.map((entry) => entry.closing)).toEqual([true, false]);
  expect(
    transition(closingAll, { kind: "dismissed", id: closingAll.stack[0].id })
      .stack,
  ).toEqual([]);
});

test("reviewQr replaces scan in-place behind stacked edit sheet", () => {
  const root = transition(EMPTY, { kind: "scan", scanId: 42 });
  const review = transition(root, { kind: "reviewQr", qrId: "one" });
  expect(review.stack).toEqual([
    { id: 0, sheet: { kind: "qr", qrId: "one", view: "details" }, closing: false },
    { id: 1, sheet: { kind: "qr", qrId: "one", view: "edit" }, closing: false },
  ]);
  const closingEdit = transition(review, "back");
  const main = transition(closingEdit, { kind: "dismissed", id: 1 });
  expect(main.stack).toEqual([
    { id: 0, sheet: { kind: "qr", qrId: "one", view: "details" }, closing: false },
  ]);
  expect(transition(main, "back").stack[0].closing).toBe(true);
});

test("resuming preserves an editor and dismissing returns to Stashes after saving", () => {
  const stashes = transition(EMPTY, "resume");
  expect(stashes.stack.map((entry) => entry.sheet.kind)).toEqual(["stashes"]);
  const editor = transition(stashes, { kind: "reviewQr", qrId: "one" });
  expect(transition(editor, "resume")).toBe(editor);
  expect(editor.stack).toEqual([
    { id: 0, sheet: { kind: "stashes" }, closing: false },
    {
      id: 1,
      sheet: { kind: "qr", qrId: "one", view: "details" },
      closing: false,
      animated: false,
    },
    { id: 2, sheet: { kind: "qr", qrId: "one", view: "edit" }, closing: false },
  ]);
  const afterEdit = transition(editor, { kind: "dismissed", id: 2 });
  const afterDetails = transition(afterEdit, { kind: "dismissed", id: 1 });
  expect(afterDetails.stack.map((entry) => entry.sheet.kind)).toEqual([
    "stashes",
  ]);
});

test("unwinds to an existing sheet instead of stacking loops or duplicates", () => {
  const payee = transition(EMPTY, { kind: "payee", payeeId: "ali" });
  expect(transition(payee, { kind: "payee", payeeId: "ali" })).toBe(payee);

  const qr = transition(payee, { kind: "qr", qrId: "one", view: "details" });
  const preview = transition(qr, { kind: "qr", qrId: "one", view: "preview" });
  expect(preview.stack).toHaveLength(3);

  const unwinding = transition(preview, { kind: "payee", payeeId: "ali" });
  expect(unwinding.stack.map((entry) => entry.closing)).toEqual([
    false,
    true,
    false,
  ]);
  expect(transition(unwinding, { kind: "payee", payeeId: "ali" })).toBe(
    unwinding,
  );

  const unwound = transition(unwinding, {
    kind: "dismissed",
    id: unwinding.stack[1].id,
  });
  expect(unwound.stack).toEqual(payee.stack);
});

test("opening a sheet from scanner dismisses scanner before presenting the scan", () => {
  const scanner = transition(EMPTY, { kind: "scanner" });
  const closingScanner = transition(scanner, { kind: "scan", scanId: 7 });
  expect(closingScanner.stack).toEqual([
    { id: 0, sheet: { kind: "scanner" }, closing: true },
  ]);
  expect(closingScanner.pending).toEqual({ kind: "scan", scanId: 7 });

  const opened = transition(closingScanner, { kind: "dismissed", id: 0 });
  expect(opened.stack).toEqual([
    { id: 1, sheet: { kind: "scan", scanId: 7 }, closing: false },
  ]);
  expect(opened.pending).toBeUndefined();
});
