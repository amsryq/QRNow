import { useCallback, useMemo, useState } from "react";
import { AppProvider } from "./AppProvider";
import { useDirectorySearch } from "../features/discover/useDirectorySearch";
import { useSavedSearch } from "../features/library/useSavedSearch";
import { useSheet } from "./navigation/sheetState";
import type { AppAdapters } from "./adapters";
import { useNavigationContainerRef } from "@react-navigation/core";
import { useMessages, LocalizationProvider } from "../i18n/Localization";
import { MotionPreference } from "../ui/components/MotionPreference";
import { useNotice } from "../ui/components/StatusNotice";
import { useInAppPickers } from "../ui/pickers/useInAppPickers";
import { AppNavigator } from "./navigation/AppNavigator";
import type { RootRoutes } from "./navigation/AppNavigator";

function AppWithEngine({
  adapters,
  onReady,
}: {
  readonly adapters: AppAdapters;
  readonly onReady?: () => void;
}) {
  const messages = useMessages();
  const navigation = useNavigationContainerRef<RootRoutes>();
  const sheets = useSheet();
  const { message, tell } = useNotice();
  const saved = useSavedSearch();
  const discover = useDirectorySearch(
    adapters.directory,
    tell,
    messages.app.directoryUnavailable,
    messages.sheets.entry.rateLimit,
  );

  const { clearSearch } = saved;
  const handleItemAdded = useCallback(() => {
    clearSearch();
    if (navigation.current?.getCurrentRoute()?.name !== "Payee") {
      navigation.current?.navigate("Main", { screen: "Saved" });
    }
  }, [clearSearch, navigation]);

  const {
    request,
    settleRequest,
    cancelPicker,
    openPhotoPicker,
    openContactPicker,
  } = useInAppPickers(adapters);
  const effectiveAdapters = useMemo<AppAdapters>(() => {
    const hasPhotoPicker = Boolean(
      adapters.qrMedia.listPhotos && adapters.qrMedia.decodePhoto,
    );
    const hasContactPicker = Boolean(adapters.contacts.searchContacts);
    if (!hasPhotoPicker && !hasContactPicker) {
      return adapters;
    }
    return {
      ...adapters,
      qrMedia: hasPhotoPicker
        ? { ...adapters.qrMedia, captureQr: openPhotoPicker }
        : adapters.qrMedia,
      contacts: hasContactPicker
        ? { ...adapters.contacts, pickContact: openContactPicker }
        : adapters.contacts,
    };
  }, [adapters, openPhotoPicker, openContactPicker]);

  return (
    <AppProvider
      adapters={effectiveAdapters}
      sheets={sheets}
      tell={tell}
      onItemAdded={handleItemAdded}
    >
      <AppNavigator
        navigation={navigation}
        saved={saved}
        discover={discover}
        message={message}
        adapters={effectiveAdapters}
        pickerRequest={request}
        cancelPicker={cancelPicker}
        onSettlePicker={settleRequest}
        onReady={onReady}
      />
    </AppProvider>
  );
}

export function App({
  adapters,
  onReady,
}: {
  readonly adapters: AppAdapters;
  readonly onReady?: () => void;
}) {
  const [isMalay, setMalay] = useState(adapters.system.isMalay);
  return (
    <LocalizationProvider
      isMalay={isMalay}
      onChange={(enabled) => {
        adapters.system.setMalay(enabled);
        setMalay(enabled);
      }}
    >
      <MotionPreference>
        <AppWithEngine adapters={adapters} onReady={onReady} />
      </MotionPreference>
    </LocalizationProvider>
  );
}
