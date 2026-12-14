import { useCallback, useEffect, useState } from "react";
import type { Entry } from "../domain/library";
import { SHEET_EXIT_MS, shouldDismiss } from "../ui/primitives/sheetPhysics";

export { SHEET_EXIT_MS, SHEET_EXIT_MS as exitMs, shouldDismiss };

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
  | { kind: "settings" }
  | { kind: "add" }
  | { kind: "recent" }
  | { kind: "sort" }
  | { kind: "filters"; scope: "saved" | "discover" }
  | { kind: "entry"; entry: Entry; mode: EntrySheetMode };

export type ActiveSheet = Exclude<SheetState, { kind: "closed" }>;

const CLOSED: SheetState = { kind: "closed" };

// Keep the active sheet (including any draft inputs) mounted through dismissal.
export function useSheet(initial: SheetState = CLOSED) {
  const [sheet, setSheet] = useState<SheetState>(initial);
  const [closing, setClosing] = useState(false);

  const openSheet = useCallback((next: ActiveSheet) => {
    setSheet(next);
    setClosing(false);
  }, []);

  const close = useCallback(() => {
    setClosing(true);
  }, []);

  useEffect(() => {
    if (!closing) {
      return;
    }
    const timer = setTimeout(() => {
      setSheet(CLOSED);
      setClosing(false);
    }, SHEET_EXIT_MS);
    return () => clearTimeout(timer);
  }, [closing]);

  return { sheet, closing, openSheet, close };
}
