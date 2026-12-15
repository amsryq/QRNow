import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { messagesByLanguage } from "./messages";

void i18n.use(initReactI18next).init({
  resources: {
    en: { translation: messagesByLanguage.en },
    ms: { translation: messagesByLanguage.ms },
  },
  lng: "en",
  fallbackLng: "en",
  interpolation: { escapeValue: false },
  returnNull: false,
  returnEmptyString: false,
});

export default i18n;
