import { useCallback, useReducer } from "react";
import type { BookmarkedListing, DirectoryListing } from "../domain/model";

export type QrSheetView =
  | "details"
  | "duplicate"
  | "edit"
  | "preview"
  | "delete";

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
      readonly view?: "review" | "preview";
    }
  | {
      readonly kind: "listing";
      readonly listing: DirectoryListing | BookmarkedListing;
    };

export type ActiveSheet = Exclude<SheetState, { readonly kind: "closed" }>;

const CLOSED: SheetState = { kind: "closed" };

export type SheetMachineState = {
  readonly presentation: number;
  readonly sheet: SheetState;
  readonly closing: boolean;
  readonly pending?: ActiveSheet;
  readonly history?: Array<ActiveSheet>;
};

export type SheetEvent =
  | ActiveSheet
  | "resume"
  | "close"
  | "dismissed"
  | "back"
  | { readonly kind: "reviewQr"; readonly qrId: string };

export function transition(
  state: SheetMachineState,
  event: SheetEvent,
): SheetMachineState {
  if (event === "resume") {
    return state.sheet.kind === "closed" && !state.closing
      ? transition(state, { kind: "stashes" })
      : state;
  }
  if (event === "dismissed") {
    return {
      presentation: state.presentation + 1,
      sheet: state.pending ?? CLOSED,
      closing: false,
    };
  }
  if (event === "close") {
    return state.sheet.kind === "closed" ? state : { ...state, closing: true };
  }
  const history = state.history ?? [];
  if (event === "back") {
    if (state.closing) {
      return state;
    }
    const previous = history.at(-1);
    return previous
      ? { ...state, sheet: previous, history: history.slice(0, -1) }
      : transition(state, "close");
  }
  if (event.kind === "reviewQr") {
    if (state.closing || state.sheet.kind === "closed") {
      return state;
    }
    const parents =
      state.sheet.kind === "recent" || state.sheet.kind === "stashes"
        ? [...history, state.sheet]
        : history;
    return {
      ...state,
      sheet: { kind: "qr", qrId: event.qrId, view: "edit" },
      history: [
        ...parents,
        { kind: "qr", qrId: event.qrId, view: "details" },
      ],
    };
  }
  if (state.closing) {
    return { ...state, pending: event };
  }
  return {
    ...state,
    sheet: event,
    history:
      state.sheet.kind === "closed"
        ? []
        : state.sheet.kind === "scanner"
          ? history
          : [...history, state.sheet],
  };
}

export function useSheet(initial: SheetState = CLOSED) {
  const [{ sheet, closing, presentation, history }, dispatch] = useReducer(
    transition,
    {
      presentation: 0,
      sheet: initial,
      closing: false,
    },
  );
  const openSheet = useCallback((next: ActiveSheet) => dispatch(next), []);
  const resumeStashes = useCallback(() => dispatch("resume"), []);
  const close = useCallback(() => dispatch("close"), []);
  const onDismiss = useCallback(() => dispatch("dismissed"), []);
  const back = useCallback(() => dispatch("back"), []);
  const reviewQr = useCallback(
    (qrId: string) => dispatch({ kind: "reviewQr", qrId }),
    [],
  );

  return {
    resumeStashes,
    back,
    reviewQr,
    nested: Boolean(history?.length),
    presentation,
    sheet,
    closing,
    openSheet,
    close,
    onDismiss,
  };
}

export type SheetController = ReturnType<typeof useSheet>;
