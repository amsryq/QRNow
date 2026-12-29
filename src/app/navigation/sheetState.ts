import { useCallback, useReducer } from "react";
import type { DirectoryResult, DirectoryListing } from "../../types/models";

export type QrSheetView =
  "details" | "duplicate" | "edit" | "move" | "preview" | "info";

export type SheetState =
  | { readonly kind: "closed" }
  | { readonly kind: "add"; readonly payeeId?: string }
  | { readonly kind: "scanner" }
  | { readonly kind: "recent" }
  | { readonly kind: "stashes" }
  | { readonly kind: "inbox"; readonly payloads: ReadonlyArray<string> }
  | {
      readonly kind: "payee";
      readonly payeeId: string;
      readonly editing?: boolean;
      readonly fromContacts?: boolean;
    }
  | { readonly kind: "sort" }
  | {
      readonly kind: "qr";
      readonly qrId: string;
      readonly view: QrSheetView;
      readonly justSaved?: boolean;
    }
  | {
      readonly kind: "scan";
      readonly scanId: number;
      readonly view?: "review" | "preview" | "info" | "save";
    }
  | {
      readonly kind: "listing";
      readonly listing: DirectoryResult;
    }
  | {
      readonly kind: "listingPreview";
      readonly payload: string;
      readonly listing: DirectoryListing;
      readonly fetchedAt: number;
      readonly view: "preview" | "info";
    }
  | { readonly kind: "howItWorks" };

export type ActiveSheet = Exclude<SheetState, { readonly kind: "closed" }>;

export function isPayeePageSheet(sheet: ActiveSheet): boolean {
  return (
    (sheet.kind === "payee" && !sheet.editing) ||
    (sheet.kind === "qr" && sheet.view === "details")
  );
}

const CLOSED: SheetState = { kind: "closed" };

export function sheetIdentity(sheet: ActiveSheet): string {
  switch (sheet.kind) {
    case "qr":
      return `qr:${sheet.view}:${sheet.qrId}`;
    case "scan":
      return `scan:${sheet.view ?? "review"}:${sheet.scanId}`;
    case "listing":
      return `listing:${sheet.listing.id}`;
    case "payee":
      return `payee:${sheet.payeeId}:${Boolean(sheet.editing)}`;
    case "add":
    case "scanner":
    case "recent":
    case "inbox":
    case "stashes":
    case "sort":
    case "listingPreview":
    case "howItWorks":
      return sheet.kind;
  }
}

export type SheetEntry = {
  readonly id: number;
  readonly sheet: ActiveSheet;
  readonly closing: boolean;
  readonly animated?: boolean;
};

export type SheetMachineState = {
  readonly nextId: number;
  readonly stack: ReadonlyArray<SheetEntry>;
  readonly pending?: { readonly afterId: number; readonly sheet: ActiveSheet };
};

export type SheetEvent =
  | ActiveSheet
  | "resume"
  | "close"
  | "back"
  | { readonly kind: "dismiss"; readonly id: number }
  | { readonly kind: "dismissed"; readonly id: number }
  | {
      readonly kind: "remapPayee";
      readonly previous: string;
      readonly owner: string;
    }
  | {
      readonly kind: "reviewQr";
      readonly qrId: string;
    }
  | {
      readonly kind: "savedScan";
      readonly scanId: number;
      readonly qrId: string;
    };

function applyPendingSheet(
  remaining: ReadonlyArray<SheetEntry>,
  nextId: number,
  sheet: ActiveSheet,
): Pick<SheetMachineState, "nextId" | "stack"> {
  if (sheet.kind === "qr" && sheet.view === "details") {
    const existingDetailsIndex = remaining.findIndex(
      (entry) =>
        !entry.closing &&
        entry.sheet.kind === "qr" &&
        entry.sheet.view === "details",
    );
    if (existingDetailsIndex >= 0) {
      return {
        nextId,
        stack: remaining.map((entry, index) =>
          index === existingDetailsIndex ? { ...entry, sheet } : entry,
        ),
      };
    }
  }
  return {
    nextId: nextId + 1,
    stack: [...remaining, { id: nextId, sheet, closing: false }],
  };
}

export function transition(
  state: SheetMachineState,
  event: SheetEvent,
): SheetMachineState {
  const top = state.stack.at(-1);
  if (top?.closing && top.sheet.kind === "payee" && !top.sheet.editing) {
    if (
      event === "back" ||
      (typeof event !== "string" &&
        event.kind === "dismiss" &&
        event.id === top.id)
    ) {
      return { ...state, pending: undefined };
    }
    if (
      typeof event !== "string" &&
      ((event.kind === "qr" && event.view === "details") ||
        (event.kind === "payee" && event.editing))
    ) {
      return state;
    }
  }
  if (event === "resume") {
    return state.stack.length === 0
      ? transition(state, { kind: "stashes" })
      : state;
  }
  if (event === "close") {
    if (state.stack.length === 0 || state.stack[0].closing) {
      return state.pending ? { ...state, pending: undefined } : state;
    }
    return {
      ...state,
      pending: undefined,
      stack: state.stack.map((entry, index) =>
        index === 0 ? { ...entry, closing: true } : entry,
      ),
    };
  }
  if (event === "back") {
    for (let i = state.stack.length - 1; i >= 0; i -= 1) {
      if (!state.stack[i].closing) {
        return {
          ...state,
          stack: state.stack.map((entry, index) =>
            index === i ? { ...entry, closing: true } : entry,
          ),
        };
      }
    }
    return state;
  }
  if (event.kind === "dismiss") {
    const index = state.stack.findIndex((entry) => entry.id === event.id);
    if (index < 0 || state.stack[index].closing) {
      return state;
    }
    return {
      ...state,
      stack: state.stack.map((entry, i) =>
        i === index ? { ...entry, closing: true } : entry,
      ),
    };
  }
  if (event.kind === "dismissed") {
    const index = state.stack.findIndex((entry) => entry.id === event.id);
    if (index < 0) {
      return state;
    }
    const remaining = state.stack.slice(0, index);
    const pending = state.pending;
    if (
      pending?.afterId === event.id &&
      !remaining.some((entry) => entry.closing)
    ) {
      return applyPendingSheet(remaining, state.nextId, pending.sheet);
    }
    return {
      nextId: state.nextId,
      pending: remaining.some((entry) => entry.id === pending?.afterId)
        ? pending
        : undefined,
      stack: remaining,
    };
  }
  if (event.kind === "remapPayee") {
    const remap = (sheet: ActiveSheet): ActiveSheet =>
      sheet.kind === "payee" && sheet.payeeId === event.previous
        ? { ...sheet, payeeId: event.owner }
        : sheet;
    const stack = state.stack.map((entry) => ({
      ...entry,
      sheet: remap(entry.sheet),
    }));
    const pending = state.pending && {
      ...state.pending,
      sheet: remap(state.pending.sheet),
    };
    // A merge can collapse two payee sheets into one. Keep one visible sheet,
    // preserve Contacts attribution, and cancel any queued replacement that
    // would reopen a duplicate.
    let cancelledPending = false;
    const ownerIndex = stack.findIndex(
      (entry) =>
        !entry.closing &&
        entry.sheet.kind === "payee" &&
        entry.sheet.payeeId === event.owner,
    );
    let nextStack = stack;
    if (ownerIndex >= 0) {
      const duplicateIndexes = stack
        .map((entry, index) =>
          entry.sheet.kind === "payee" &&
          entry.sheet.payeeId === event.owner &&
          index !== ownerIndex
            ? index
            : -1,
        )
        .filter((index) => index >= 0);
      if (duplicateIndexes.length > 0) {
        const fromContacts = stack.some(
          (entry, index) =>
            (index === ownerIndex || duplicateIndexes.includes(index)) &&
            entry.sheet.kind === "payee" &&
            entry.sheet.fromContacts,
        );
        const ownerSheet = stack[ownerIndex].sheet;
        nextStack = stack.map((entry, index) => {
          if (index === ownerIndex) {
            return fromContacts &&
              ownerSheet.kind === "payee" &&
              !ownerSheet.fromContacts
              ? {
                  ...entry,
                  sheet: { ...ownerSheet, fromContacts: true },
                }
              : entry;
          }
          if (duplicateIndexes.includes(index)) {
            return { ...entry, closing: true };
          }
          return entry;
        });
        if (
          pending &&
          duplicateIndexes.some((index) => stack[index].id === pending.afterId)
        ) {
          cancelledPending = true;
        }
      }
    }
    // Keep the owner visible even on sheets animating out during a merge.
    const seen = new Set<string>();
    for (const { sheet, closing } of nextStack) {
      if (closing) {
        break;
      }
      if (sheet.kind === "payee" && sheet.payeeId === event.owner) {
        const key = sheetIdentity(sheet);
        if (seen.has(key)) {
          return transition(
            {
              ...state,
              stack,
              pending: cancelledPending ? undefined : pending,
            },
            sheet,
          );
        }
        seen.add(key);
      }
    }
    return {
      ...state,
      stack: nextStack,
      pending: cancelledPending ? undefined : pending,
    };
  }
  if (event.kind === "reviewQr") {
    if (
      top?.sheet.kind !== "scan" ||
      top.sheet.view !== "save" ||
      top.closing ||
      state.stack[0].closing
    ) {
      return state;
    }
    const details: ActiveSheet = {
      kind: "qr",
      qrId: event.qrId,
      view: "details",
    };
    const parent = state.stack.at(-2);
    if (parent?.sheet.kind === "scan" && parent.sheet.scanId === top.sheet.scanId) {
      const grandParent = state.stack.at(-3);
      const base =
        grandParent?.sheet.kind === "inbox" && !grandParent.closing
          ? [grandParent]
          : [];
      return {
        ...state,
        stack: [
          ...base,
          { ...parent, sheet: details },
          { ...top, closing: true },
        ],
      };
    }
    return {
      ...state,
      stack: [...state.stack.slice(0, -1), { ...top, sheet: details }],
    };
  }
  if (event.kind === "savedScan") {
    if (
      top?.sheet.kind !== "scan" ||
      top.sheet.scanId !== event.scanId ||
      top.closing
    ) {
      return state;
    }
    const parent = state.stack.at(-2);
    const base =
      parent?.sheet.kind === "inbox" && !parent.closing ? [parent] : [];
    return {
      nextId: state.nextId + 1,
      stack: [
        ...base,
        {
          id: state.nextId,
          closing: false,
          sheet: {
            kind: "qr",
            qrId: event.qrId,
            view: "details",
            justSaved: true,
          },
        },
      ],
    };
  }
  if (state.stack.length > 0 && state.stack[0].closing) {
    return { ...state, pending: { afterId: state.stack[0].id, sheet: event } };
  }
  const nextIdentity = sheetIdentity(event);
  const existingIndex = state.stack.findIndex(
    (entry) => !entry.closing && sheetIdentity(entry.sheet) === nextIdentity,
  );
  if (existingIndex >= 0) {
    const current =
      event.kind === "payee" && event.fromContacts
        ? {
            ...state,
            stack: state.stack.map((entry, index) =>
              index === existingIndex ? { ...entry, sheet: event } : entry,
            ),
          }
        : state;
    const aboveIndex = existingIndex + 1;
    if (aboveIndex >= state.stack.length || state.stack[aboveIndex].closing) {
      return current;
    }
    return {
      ...current,
      stack: current.stack.map((entry, index) =>
        index === aboveIndex ? { ...entry, closing: true } : entry,
      ),
    };
  }
  if (event.kind === "qr" && event.view === "details") {
    const existingDetailsIndex = state.stack.findIndex(
      (entry) =>
        !entry.closing &&
        entry.sheet.kind === "qr" &&
        entry.sheet.view === "details",
    );
    if (existingDetailsIndex >= 0) {
      const aboveIndex = existingDetailsIndex + 1;
      if (aboveIndex >= state.stack.length) {
        return {
          ...state,
          stack: state.stack.map((entry, index) =>
            index === existingDetailsIndex ? { ...entry, sheet: event } : entry,
          ),
        };
      }
      const target = state.stack[aboveIndex];
      if (target.closing) {
        return state;
      }
      return {
        ...state,
        stack: state.stack.map((entry, index) =>
          index === aboveIndex ? { ...entry, closing: true } : entry,
        ),
        pending: { afterId: target.id, sheet: event },
      };
    }
  }
  if (
    top?.sheet.kind === "scanner" ||
    (top?.sheet.kind === "payee" &&
      !top.sheet.editing &&
      event.kind === "qr" &&
      event.view === "details")
  ) {
    return {
      ...state,
      stack: state.stack.map((entry, index) =>
        index === state.stack.length - 1 ? { ...entry, closing: true } : entry,
      ),
      pending: { afterId: top.id, sheet: event },
    };
  }
  return {
    ...state,
    nextId: state.nextId + 1,
    stack: [...state.stack, { id: state.nextId, sheet: event, closing: false }],
  };
}

export function useSheet(initial: SheetState = CLOSED) {
  const [{ stack }, dispatch] = useReducer(transition, initial, (first) =>
    first.kind === "closed"
      ? { nextId: 0, stack: [] }
      : { nextId: 1, stack: [{ id: 0, sheet: first, closing: false }] },
  );
  const openSheet = useCallback((next: ActiveSheet) => dispatch(next), []);
  const resumeStashes = useCallback(() => dispatch("resume"), []);
  const close = useCallback(() => dispatch("close"), []);
  const back = useCallback(() => dispatch("back"), []);
  const dismiss = useCallback(
    (id: number) => dispatch({ kind: "dismiss", id }),
    [],
  );
  const onDismiss = useCallback(
    (id: number) => dispatch({ kind: "dismissed", id }),
    [],
  );
  const remapPayee = useCallback(
    (previous: string, owner: string) =>
      dispatch({ kind: "remapPayee", previous, owner }),
    [],
  );
  const reviewQr = useCallback(
    (qrId: string) => dispatch({ kind: "reviewQr", qrId }),
    [],
  );
  const savedScan = useCallback(
    (scanId: number, qrId: string) =>
      dispatch({ kind: "savedScan", scanId, qrId }),
    [],
  );
  return {
    stack,
    sheet: stack.at(-1)?.sheet ?? CLOSED,
    resumeStashes,
    back,
    reviewQr,
    savedScan,

    remapPayee,
    openSheet,
    close,
    dismiss,
    onDismiss,
  };
}

export type SheetController = ReturnType<typeof useSheet>;
