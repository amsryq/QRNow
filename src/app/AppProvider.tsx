import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from "react";
import type { ReactNode } from "react";
import type { AppAdapters } from "../domain/ports";
import { useMessages } from "../theme/Localization";
import { resolveNoticeMessage } from "../theme/messages";
import { createLibraryEngine } from "./libraryEngine";
import type { EngineEvent, LibraryEngine, LibraryState } from "./libraryEngine";

type AppContextValue = {
  readonly engine: LibraryEngine;
  readonly state: LibraryState;
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({
  adapters,
  tell,
  onOpenPayee,
  onResumeStashes,
  onItemAdded,
  children,
}: {
  readonly adapters: AppAdapters;
  readonly tell: (message: string) => void;
  readonly onOpenPayee: (payeeId: string) => void;
  readonly onResumeStashes: () => void;
  readonly onItemAdded: () => void;
  readonly children: ReactNode;
}) {
  const messages = useMessages();
  const engine = useMemo(() => createLibraryEngine(adapters), [adapters]);

  useEffect(
    () =>
      engine.subscribeEvents((event: EngineEvent) => {
        switch (event.type) {
          case "notice":
            tell(resolveNoticeMessage(event.notice, messages));
            break;
          case "openPayee":
            onOpenPayee(event.payeeId);
            break;
          case "resumeStashes":
            onResumeStashes();
            break;
          case "itemAdded":
            onItemAdded();
            break;
        }
      }),
    [engine, messages, tell, onOpenPayee, onResumeStashes, onItemAdded],
  );

  useEffect(() => engine.start(), [engine]);

  const state = useSyncExternalStore(
    engine.subscribe,
    engine.getState,
    engine.getState,
  );

  const value = useMemo(() => ({ engine, state }), [engine, state]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

function useAppContext(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("AppProvider is missing");
  }
  return ctx;
}

export function useLibraryState(): LibraryState {
  return useAppContext().state;
}

export function useLibraryEngine(): LibraryEngine {
  return useAppContext().engine;
}

export function useThemeSettings() {
  const { engine, state } = useAppContext();
  return {
    theme: state.theme,
    setTheme: engine.setTheme,
    removeTempHandoffCopy: engine.removeTempHandoffCopy,
  };
}

export function useScanHistory() {
  const { engine, state } = useAppContext();
  return {
    history: state.history,
    payees: state.payees,
    unhandledScanCount: state.unhandledScanCount,
    loadHistoryPage: engine.loadHistoryPage,
    saveScan: engine.saveScan,
    dismissScan: engine.dismissScan,
  };
}

export function usePayeeSlice() {
  const { engine, state } = useAppContext();
  return {
    payees: state.payees,
    items: state.items,
    connectedPayeeId: state.connectedPayeeId,
    renamePayee: engine.renamePayee,
    linkPayeeContact: engine.linkPayeeContact,
    unlinkPayeeContact: engine.unlinkPayeeContact,
    pickContact: engine.pickContact,
  };
}
