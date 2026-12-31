import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import type { ReactNode } from "react";
import type { AppAdapters } from "./adapters";
import { useMessages } from "../i18n/Localization";
import { resolveNoticeMessage } from "../i18n/messages";
import { haptic } from "../native/store";
import { createLibraryEngine } from "./libraryEngine";
import type { EngineEvent, LibraryEngine, LibraryState } from "./libraryEngine";
import type { SheetController } from "./navigation/sheetState";

type AppContextValue = {
  readonly engine: LibraryEngine;
  readonly state: LibraryState;
  readonly sheets: SheetController;
  readonly tell: (message: string) => void;
};

const AppContext = createContext<AppContextValue | null>(null);

type ExitWrite = <T>(write: () => Promise<T>) => Promise<T>;
const ExitContext = createContext<ExitWrite>((write) => write());

export function useExitWrite() {
  return useContext(ExitContext);
}

// A write can publish its refreshed library before its promise resolves.
// Keep the outgoing view intact while the destination reads live data.
export function ExitBoundary({
  entryId,
  children,
}: {
  readonly entryId?: number;
  readonly children: ReactNode;
}) {
  const app = useApp();
  const [held, setHeld] = useState<{ id?: number; state: LibraryState }>();
  if (held && held.id !== entryId) {
    setHeld(undefined);
  }

  async function run<T>(write: () => Promise<T>): Promise<T> {
    const snapshot = { id: entryId, state: app.state };
    setHeld((current) => current ?? snapshot);
    let succeeded = false;
    try {
      const result = await write();
      succeeded = Boolean(result);
      return result;
    } finally {
      if (!succeeded) {
        setHeld((current) => current === snapshot ? undefined : current);
      }
    }
  }

  return (
    <ExitContext.Provider value={run}>
      <AppContext.Provider value={held ? { ...app, state: held.state } : app}>
        {children}
      </AppContext.Provider>
    </ExitContext.Provider>
  );
}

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
  const { openSheet, sheet, remapPayee } = sheets;
  const selection =
    sheet.kind === "qr" && sheet.view !== "details"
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
            if (
              event.notice.kind === "updated" ||
              event.notice.kind === "saved" ||
              event.notice.kind === "removed"
            ) {
              haptic("confirm");
            } else if (
              event.notice.kind === "qr_rejected" ||
              (event.notice.kind === "capture" && event.notice.reason === "decode_failed")
            ) {
              haptic("reject");
            }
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
          case "itemAdded":
            haptic("confirm");
            onItemAdded();
            break;
        }
      }),
    [engine, messages, tell, openSheet, remapPayee, onItemAdded],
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
