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
  | { kind: "stashes" }
  | { kind: "payee"; payeeId: string; editing?: boolean }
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
  history?: Array<ActiveSheet>;
};
type Event =
  | ActiveSheet
  | "resume"
  | "close"
  | "dismissed"
  | "back"
  | { kind: "review"; entry: Entry };

export function transition(state: State, event: Event): State {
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
  if (event.kind === "review") {
    if (state.closing || state.sheet.kind === "closed") {
      return state;
    }
    const parents =
      state.sheet.kind === "recent" || state.sheet.kind === "stashes"
        ? [...history, state.sheet] : history;
    return {
      ...state,
      sheet: { kind: "entry", entry: event.entry, mode: "edit" },
      history: [
        ...parents,
        { kind: "entry", entry: event.entry, mode: "details" },
      ],
    };
  }
  if (state.closing) {
    return { ...state, pending: event };
  }
  return {
    ...state,
    sheet: event,
    history: state.sheet.kind === "closed" ? [] : [...history, state.sheet],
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
  const review = useCallback(
    (entry: Entry) => dispatch({ kind: "review", entry }),
    [],
  );
  return {
    resumeStashes,
    back,
    review,
    nested: Boolean(history?.length),
    presentation,
    sheet,
    closing,
    openSheet,
    close,
    onDismiss,
  };
}
