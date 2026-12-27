import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useSyncExternalStore,
} from "react";
import type { ReactNode } from "react";
import type { AppAdapters } from "../domain/ports";
import { useMessages } from "../theme/Localization";
import { resolveNoticeMessage } from "../theme/messages";
import { createLibraryEngine } from "./libraryEngine";
import type { EngineEvent, LibraryEngine, LibraryState } from "./libraryEngine";
import type { SheetController } from "./sheetState";

type AppContextValue = {
  readonly engine: LibraryEngine;
  readonly state: LibraryState;
  readonly sheets: SheetController;
  readonly tell: (message: string) => void;
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({
  adapters,
  sheets,
  tell,
  onItemAdded,
  children,
}: {
  readonly adapters: AppAdapters;
  readonly sheets: SheetController;
  readonly tell: (message: string) => void;
  readonly onItemAdded: () => void;
  readonly children: ReactNode;
}) {
  const messages = useMessages();
  const engine = useMemo(() => createLibraryEngine(adapters), [adapters]);
  const { openSheet, resumeStashes, sheet, remapPayee } = sheets;
  const selection =
    sheet.kind === "qr"
      ? sheet.qrId
      : sheet.kind === "listing" ? sheet.listing.id
      : sheet.kind === "scan"
        ? sheet.scanId
        : undefined;

  useEffect(() => {
    if (selection !== undefined) {
      void engine.discardHandoffCopy();
    }
  }, [engine, selection]);

  useLayoutEffect(
    () =>
      engine.subscribeEvents((event: EngineEvent) => {
        switch (event.type) {
          case "notice":
            tell(resolveNoticeMessage(event.notice, messages));
            break;
          case "payeeMerged":
            remapPayee(event.previous, event.owner);
            break;
          case "openPayee": {
            const codes = engine.getState().items.filter(
              (item) => item.kind === "qr" && item.payeeId === event.payeeId,
            );
            openSheet(codes.length === 1
              ? { kind: "qr", qrId: codes[0].id, view: "details" }
              : { kind: "payee", payeeId: event.payeeId, fromContacts: true });
            break;
          }
          case "resumeStashes":
            resumeStashes();
            break;
          case "itemAdded":
            onItemAdded();
            break;
        }
      }),
    [engine, messages, tell, openSheet, resumeStashes, remapPayee, onItemAdded],
  );

  useLayoutEffect(() => engine.start(), [engine]);

  const state = useSyncExternalStore(
    engine.subscribe,
    engine.getState,
    engine.getState,
  );

  const value = useMemo(
    () => ({ engine, state, sheets, tell }),
    [engine, state, sheets, tell],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("AppProvider is missing");
  }
  return ctx;
}
