import { useCallback, useReducer } from "react";
import type { Entry } from "../domain/library";
export type EntrySheetMode =
  | "details"
  | "duplicate"
  | "listing"
  | "scan"
  | "scanned"
  | "fixed"
  | "temporary"
  | "delete"
  | "edit"
  | "preview";

export type SheetState =
  | { kind: "closed" }
  | { kind: "add" }
  | { kind: "recent" }
  | { kind: "payee"; payeeId: string }
  | { kind: "sort" }
  | { kind: "filters"; scope: "saved" | "discover" }
  | { kind: "entry"; entry: Entry; mode: EntrySheetMode };

export type ActiveSheet = Exclude<SheetState, { kind: "closed" }>;

const CLOSED: SheetState = { kind: "closed" };

type State = {
  presentation: number;
  sheet: SheetState;
  closing: boolean;
  pending?: ActiveSheet;
};
type Event = ActiveSheet | "close" | "dismissed";

export function transition(state: State, event: Event): State {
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
  return state.closing
    ? { ...state, pending: event }
    : { presentation: state.presentation, sheet: event, closing: false };
}

export function useSheet(initial: SheetState = CLOSED) {
  const [{ sheet, closing, presentation }, dispatch] = useReducer(transition, {
    presentation: 0,
    sheet: initial,
    closing: false,
  });
  const openSheet = useCallback((next: ActiveSheet) => dispatch(next), []);
  const close = useCallback(() => dispatch("close"), []);
  const onDismiss = useCallback(() => dispatch("dismissed"), []);
  return { presentation, sheet, closing, openSheet, close, onDismiss };
}
