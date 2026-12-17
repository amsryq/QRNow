import { createContext, useContext } from "react";
import type { ReactNode } from "react";
import { messagesByLanguage } from "./messages";
import type { AppMessages } from "./messages";

const LocaleContext = createContext<AppMessages>(messagesByLanguage.en);

export function LocalizationProvider({
  isMalay,
  children,
}: {
  isMalay: boolean;
  children: ReactNode;
}) {
  const messages = isMalay ? messagesByLanguage.ms : messagesByLanguage.en;
  return (
    <LocaleContext.Provider value={messages}>{children}</LocaleContext.Provider>
  );
}

export function useMessages(): AppMessages {
  return useContext(LocaleContext);
}
