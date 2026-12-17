import { createContext, useContext } from "react";
import type { ReactNode } from "react";
import { messagesByLanguage } from "./messages";
import type { AppMessages } from "./messages";

const LanguageContext = createContext<((enabled: boolean) => void) | undefined>(
  undefined,
);

export function useLanguage() {
  return {
    isMalay: useMessages() === messagesByLanguage.ms,
    setMalay: useContext(LanguageContext),
  };
}

const LocaleContext = createContext<AppMessages>(messagesByLanguage.en);

export function LocalizationProvider({
  isMalay,
  onChange,
  children,
}: {
  isMalay: boolean;
  onChange?: (enabled: boolean) => void;
  children: ReactNode;
}) {
  const messages = isMalay ? messagesByLanguage.ms : messagesByLanguage.en;
  return (
    <LanguageContext.Provider value={onChange}>
      <LocaleContext.Provider value={messages}>
        {children}
      </LocaleContext.Provider>
    </LanguageContext.Provider>
  );
}

export function useMessages(): AppMessages {
  return useContext(LocaleContext);
}
