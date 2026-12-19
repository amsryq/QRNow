import { useCallback, useReducer } from "react";
import type { BookmarkedListing, DirectoryListing } from "../domain/model";

export type QrSheetView =
  | "details"
  | "duplicate"
  | "edit"
  | "preview"
  | "info";

export type SheetState =
  | { readonly kind: "closed" }
  | { readonly kind: "add" }
  | { readonly kind: "scanner" }
  | { readonly kind: "recent" }
  | { readonly kind: "stashes" }
  | { readonly kind: "payee"; readonly payeeId: string; readonly editing?: boolean }
  | { readonly kind: "sort" }
  | { readonly kind: "filters"; readonly scope: "saved" | "discover" }
  | { readonly kind: "qr"; readonly qrId: string; readonly view: QrSheetView }
  | {
      readonly kind: "scan";
      readonly scanId: number;
      readonly view?: "review" | "preview" | "info";
    }
  | {
      readonly kind: "listing";
      readonly listing: DirectoryListing | BookmarkedListing;
    }
  | { readonly kind: "howItWorks" };

export type ActiveSheet = Exclude<SheetState, { readonly kind: "closed" }>;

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
    case "filters":
      return `filters:${sheet.scope}`;
    case "add":
    case "scanner":
    case "recent":
    case "stashes":
    case "sort":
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
  | { readonly kind: "reviewQr"; readonly qrId: string };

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
  if (event.kind === "reviewQr") {
    if (!top || top.closing || state.stack[0].closing) {
      return state;
    }
    const details: ActiveSheet = {
      kind: "qr",
      qrId: event.qrId,
      view: "details",
    };
    const edit: ActiveSheet = { kind: "qr", qrId: event.qrId, view: "edit" };
    if (top.sheet.kind === "recent" || top.sheet.kind === "stashes") {
      return {
        ...state,
        nextId: state.nextId + 2,
        stack: [
          ...state.stack,
          { id: state.nextId, sheet: details, closing: false, animated: false },
          { id: state.nextId + 1, sheet: edit, closing: false },
        ],
      };
    }
    return {
      ...state,
      nextId: state.nextId + 1,
      stack: [
        ...state.stack.slice(0, -1),
        { ...top, sheet: details },
        { id: state.nextId, sheet: edit, closing: false },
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
    const aboveIndex = existingIndex + 1;
    if (aboveIndex >= state.stack.length || state.stack[aboveIndex].closing) {
      return state;
    }
    return {
      ...state,
      stack: state.stack.map((entry, index) =>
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
  const reviewQr = useCallback(
    (qrId: string) => dispatch({ kind: "reviewQr", qrId }),
    [],
  );

  return {
    stack,
    sheet: stack.at(-1)?.sheet ?? CLOSED,
    resumeStashes,
    back,
    reviewQr,
    openSheet,
    close,
    dismiss,
    onDismiss,
  };
}

export type SheetController = ReturnType<typeof useSheet>;
