import { I18nextProvider, useTranslation } from "react-i18next";
import type { ReactNode } from "react";
import i18n from "./i18n";
import { messagesByLanguage } from "./messages";
import type { AppMessages } from "./messages";

export function LocalizationProvider({ children }: { children: ReactNode }) {
  return <I18nextProvider i18n={i18n}>{children}</I18nextProvider>;
}

export function useMessages(): AppMessages {
  useTranslation();
  return i18n.resolvedLanguage?.startsWith("ms")
    ? messagesByLanguage.ms
    : messagesByLanguage.en;
}
