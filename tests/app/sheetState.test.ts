import { expect, test } from "bun:test";
import { transition } from "../../src/app/navigation/sheetState";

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

test("payee selection waits for dismissal and Back leaves no picker", () => {
  const picker = transition(EMPTY, { kind: "payee", payeeId: "ali" });
  const qr = { kind: "qr", qrId: "wallet", view: "details" } as const;
  const closing = transition(picker, qr);
  expect(closing.stack).toEqual([{ ...picker.stack[0], closing: true }]);
  expect(closing.pending).toEqual({ afterId: 0, sheet: qr });
  expect(transition(closing, { ...qr, qrId: "other" })).toBe(closing);
  for (const cancel of ["back", "close", { kind: "dismiss", id: 0 }] as const) {
    const cancelled = transition(closing, cancel);
    expect(transition(cancelled, qr)).toBe(cancelled);
    expect(transition(cancelled, { kind: "dismissed", id: 0 }).stack).toEqual([]);
  }

  const details = transition(closing, { kind: "dismissed", id: 0 });
  expect(details.stack).toEqual([{ id: 1, sheet: qr, closing: false }]);
  const back = transition(details, "back");
  expect(back.stack[0].closing).toBe(true);
  expect(transition(back, { kind: "dismissed", id: 1 }).stack).toEqual([]);
});

test("a nested payee picker unwinds to the same QR or replaces only the picker", () => {
  const recent = transition(EMPTY, { kind: "recent" });
  const qr = { kind: "qr", qrId: "one", view: "details" } as const;
  const details = transition(recent, qr);
  const picker = transition(details, { kind: "payee", payeeId: "ali" });
  const same = transition(picker, qr);
  expect(same.pending).toBeUndefined();
  expect(same.stack[2].closing).toBe(true);
  expect(transition(same, { kind: "dismissed", id: 2 }).stack).toEqual(details.stack);

  const other = { ...qr, qrId: "two" };
  const closing = transition(picker, other);
  expect(closing.stack.map((entry) => entry.closing)).toEqual([false, false, true]);
  const opened = transition(closing, { kind: "dismissed", id: 2 });
  expect(opened.stack).toEqual([
    ...recent.stack,
    { id: 1, sheet: other, closing: false },
  ]);
  expect(opened.pending).toBeUndefined();
});

test("replaces an existing QR details sheet in place instead of stacking", () => {
  const recent = transition(EMPTY, { kind: "recent" });
  const qrOne = { kind: "qr", qrId: "one", view: "details" } as const;
  const qrTwo = { kind: "qr", qrId: "two", view: "details" } as const;
  const qrThree = { kind: "qr", qrId: "three", view: "details" } as const;

  // Directly on top: replaces in place
  const first = transition(recent, qrOne);
  const replaced = transition(first, qrTwo);
  expect(replaced.stack).toEqual([
    ...recent.stack,
    { id: 1, sheet: qrTwo, closing: false },
  ]);

  // Nested behind another sheet (e.g. preview + payee): unwinds above it and replaces
  const preview = transition(replaced, { kind: "qr", qrId: "two", view: "preview" });
  const picker = transition(preview, { kind: "payee", payeeId: "ali" });
  const unwinding = transition(picker, qrThree);
  expect(unwinding.stack.map((entry) => entry.closing)).toEqual([
    false,
    false,
    true,
    false,
  ]);
  expect(unwinding.pending).toEqual({ afterId: 2, sheet: qrThree });
  expect(transition(unwinding, qrThree)).toBe(unwinding);

  const settled = transition(unwinding, { kind: "dismissed", id: 2 });
  expect(settled.stack).toEqual([
    ...recent.stack,
    { id: 1, sheet: qrThree, closing: false },
  ]);
  expect(settled.pending).toBeUndefined();
});

test("closing an ancestor cancels the picker replacement in either dismissal order", () => {
  const recent = transition(EMPTY, { kind: "recent" });
  const qr = { kind: "qr", qrId: "one", view: "details" } as const;
  const details = transition(recent, qr);
  const picker = transition(details, { kind: "payee", payeeId: "ali" });
  const queued = transition(picker, { ...qr, qrId: "two" });
  for (const action of ["close", { kind: "dismiss", id: 0 }] as const) {
    const closing = transition(queued, action);
    expect(closing.stack[0].closing).toBe(true);
    const childFirst = transition(closing, { kind: "dismissed", id: 2 });
    expect(childFirst.pending).toBeUndefined();
    for (const state of [closing, childFirst]) {
      const closed = transition(state, { kind: "dismissed", id: 0 });
      expect(closed.stack).toEqual([]);
      expect(closed.pending).toBeUndefined();
    }
  }
  const unwind = transition(queued, { kind: "recent" });
  const child = transition(unwind, { kind: "dismissed", id: 2 });
  expect(transition(child, { kind: "dismissed", id: 1 }).stack).toEqual(recent.stack);
});

test("stacks sheets and dismisses top sheet on back or whole stack on close", () => {
  const root = transition(EMPTY, { kind: "recent" });
  const details = transition(root, { kind: "qr", qrId: "one", view: "details" });
  const share = transition(details, {
    kind: "qr",
    qrId: "one",
    view: "preview",
  });
  expect(share.stack.map((entry) => entry.sheet.kind)).toEqual([
    "recent",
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

test("confirming a payee replaces the scan with details without opening Edit QR", () => {
  const root = transition(EMPTY, { kind: "scan", scanId: 42 });
  const form = transition(root, { kind: "scan", scanId: 42, view: "save" });
  expect(transition(form, { kind: "dismissed", id: 1 }).stack).toEqual(root.stack);
  const review = transition(form, { kind: "reviewQr", qrId: "one" });
  expect(review.stack).toEqual([
    { id: 0, sheet: { kind: "qr", qrId: "one", view: "details" }, closing: false },
    { id: 1, sheet: { kind: "scan", scanId: 42, view: "save" }, closing: true },
  ]);
  const main = transition(review, { kind: "dismissed", id: 1 });
  expect(main.stack).toEqual([
    { id: 0, sheet: { kind: "qr", qrId: "one", view: "details" }, closing: false },
  ]);
  expect(transition(main, "back").stack[0].closing).toBe(true);
});

test("Save payee replaces the matching scan and returns to Saved on Back", () => {
  const recent = transition(EMPTY, { kind: "recent" });
  const review = transition(recent, { kind: "scan", scanId: 5 });
  const event = {
    kind: "savedScan",
    scanId: 5,
    qrId: "saved",
  } as const;
  expect(transition(transition(review, "back"), event)).toEqual(
    transition(review, "back"),
  );
  expect(transition(review, { ...event, scanId: 4 })).toBe(review);
  const page = transition(review, event);
  expect(page.stack).toEqual([
    {
      id: 2,
      closing: false,
      sheet: { kind: "qr", qrId: "saved", view: "details", justSaved: true },
    },
  ]);
  expect(
    transition(transition(page, "back"), { kind: "dismissed", id: 2 }).stack,
  ).toEqual([]);
});

test("Save payee from inbox keeps the inbox beneath the saved QR deck", () => {
  const inbox = transition(EMPTY, { kind: "inbox", payloads: ["a", "b"] });
  const review = transition(inbox, { kind: "scan", scanId: 5 });
  const page = transition(review, {
    kind: "savedScan",
    scanId: 5,
    qrId: "saved",
  });
  expect(page.stack).toEqual([
    inbox.stack[0],
    {
      id: 2,
      closing: false,
      sheet: { kind: "qr", qrId: "saved", view: "details", justSaved: true },
    },
  ]);
  const back = transition(page, "back");
  expect(transition(back, { kind: "dismissed", id: 2 }).stack).toEqual(
    inbox.stack,
  );
  // Closing inbox behind a nested scan must not retain it after save.
  const nested = transition(
    transition(transition(EMPTY, { kind: "add", payeeId: "p" }), {
      kind: "inbox",
      payloads: ["a", "b"],
    }),
    { kind: "scan", scanId: 5 },
  );
  expect(
    transition(nested, {
      kind: "savedScan",
      scanId: 5,
      qrId: "saved",
    }).stack.map((entry) => entry.sheet.kind),
  ).toEqual(["inbox", "qr"]);
  const closingInbox = transition(review, { kind: "dismiss", id: 0 });
  expect(
    transition(closingInbox, {
      kind: "savedScan",
      scanId: 5,
      qrId: "saved",
    }).stack.map((entry) => entry.sheet.kind),
  ).toEqual(["qr"]);
});

test("quick save opens the payee form and Back returns to recent scans", () => {
  const stashes = transition(EMPTY, "resume");
  expect(stashes.stack.map((entry) => entry.sheet.kind)).toEqual(["stashes"]);
  const editor = transition(stashes, { kind: "scan", scanId: 42, view: "save" });
  expect(transition(editor, "resume")).toBe(editor);
  const saved = transition(editor, { kind: "reviewQr", qrId: "one" });
  expect(saved.stack).toEqual([
    { id: 0, sheet: { kind: "stashes" }, closing: false },
    { id: 1, sheet: { kind: "qr", qrId: "one", view: "details" }, closing: false },
  ]);
  const back = transition(transition(saved, "back"), {
    kind: "dismissed",
    id: 1,
  });
  expect(back.stack).toEqual(stashes.stack);
});

test("unwinds to an existing sheet instead of stacking loops or duplicates", () => {
  const recent = transition(EMPTY, { kind: "recent" });
  expect(transition(recent, { kind: "recent" })).toBe(recent);

  const qr = transition(recent, { kind: "qr", qrId: "one", view: "details" });
  const preview = transition(qr, { kind: "qr", qrId: "one", view: "preview" });
  expect(preview.stack).toHaveLength(3);

  const unwinding = transition(preview, { kind: "recent" });
  expect(unwinding.stack.map((entry) => entry.closing)).toEqual([
    false,
    true,
    false,
  ]);
  expect(transition(unwinding, { kind: "recent" })).toBe(
    unwinding,
  );

  const unwound = transition(unwinding, {
    kind: "dismissed",
    id: unwinding.stack[1].id,
  });
  expect(unwound.stack).toEqual(recent.stack);
});

test("opening a sheet from scanner dismisses scanner before presenting the scan", () => {
  const scanner = transition(EMPTY, { kind: "scanner" });
  const closingScanner = transition(scanner, { kind: "scan", scanId: 7 });
  expect(closingScanner.stack).toEqual([
    { id: 0, sheet: { kind: "scanner" }, closing: true },
  ]);
  expect(closingScanner.pending).toEqual({
    afterId: 0,
    sheet: { kind: "scan", scanId: 7 },
  });

  const opened = transition(closingScanner, { kind: "dismissed", id: 0 });
  expect(opened.stack).toEqual([
    { id: 1, sheet: { kind: "scan", scanId: 7 }, closing: false },
  ]);
  expect(opened.pending).toBeUndefined();
});

test("Contacts updates an existing payee and follows merges without reopening it", () => {
  const payee = { kind: "payee", payeeId: "before" } as const;
  const launch = { ...payee, fromContacts: true };
  const open = transition(EMPTY, payee);
  expect(transition(open, launch).stack[0].sheet).toEqual(launch);
  const details = transition(open, { kind: "qr", qrId: "q", view: "details" });
  expect(details.stack[0].closing).toBe(true);
  expect(details.pending?.sheet).toEqual({ kind: "qr", qrId: "q", view: "details" });
  const resumed = transition(details, launch);
  expect(resumed.stack[0].closing).toBe(true);
  expect(resumed.pending?.sheet).toEqual(launch);
  const merge = { kind: "remapPayee", previous: "before", owner: "after" } as const;
  const owner = transition(EMPTY, { kind: "payee", payeeId: "after" });
  const duplicate = transition(transition(owner, launch), merge);
  expect(duplicate.stack[1].closing).toBe(true);
  expect(duplicate.stack[0].sheet).toEqual({ ...launch, payeeId: "after" });
  expect(duplicate.stack[1].sheet).toEqual(duplicate.stack[0].sheet);
  const reverse = transition(open, { ...launch, payeeId: "after" });
  const nested = transition(reverse, { kind: "qr", qrId: "q", view: "details" });
  expect(nested.pending?.sheet).toEqual({ kind: "qr", qrId: "q", view: "details" });
  const unwind = transition(nested, merge);
  expect(unwind.stack[1].closing).toBe(true);
  expect(unwind.stack[0].sheet).toEqual({ ...launch, payeeId: "after" });
  expect(unwind.pending).toBeUndefined();
  expect(transition(unwind, { kind: "dismissed", id: 1 }).stack).toHaveLength(1);
  const merged = transition(resumed, merge);
  expect(merged.stack[0].sheet).toEqual({ kind: "payee", payeeId: "after" });
  expect(merged.pending?.sheet).toEqual({ ...launch, payeeId: "after" });
  expect(transition(EMPTY, merge).stack).toHaveLength(0);
  const closed = transition(merged, { kind: "dismissed", id: 0 });
  expect(closed.stack[0].sheet).toEqual({ ...launch, payeeId: "after" });
  expect(transition(closed, payee).stack[1].sheet).toEqual(payee);
});
