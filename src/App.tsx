import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BackHandler,
  Keyboard,
  StatusBar,
  View,
  useColorScheme,
} from "react-native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import {
  DarkTheme,
  DefaultTheme,
  NavigationContainer,
  useNavigationContainerRef,
} from "@react-navigation/native";
import type { NavigatorScreenParams } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { BackGestureProvider } from "react-native-back-gesture";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AppProvider, useApp } from "./app/AppProvider";
import { useDirectorySearch, useSavedSearch } from "./app/search";
import type { DirectorySearchState, SavedSearchState } from "./app/search";
import { useSheet } from "./app/sheetState";
import type { AppAdapters } from "./domain/ports";
import { LocalizationProvider, useMessages } from "./theme/Localization";
import { ThemeProvider } from "./theme/ThemeProvider";
import { darkTheme, lightTheme } from "./theme/tokens";
import {
  entryInitials,
  listingLocation,
  presentDirectoryListingRow,
  presentSavedLibrary,
} from "./ui/presenters/libraryView";
import { MaterialControl } from "./ui/primitives/MaterialControl";
import { StatusNotice, useNotice } from "./ui/primitives/StatusNotice";
import { LibraryScreen } from "./ui/screens/LibraryScreen";
import type { LibraryScreenProps } from "./ui/screens/LibraryScreen";
import { SettingsScreen } from "./ui/screens/SettingsScreen";
import { MotionPreference } from "./ui/primitives/MotionPreference";
import { DeleteQrDialog } from "./ui/sheets/DeleteQrDialog";
import { AppSheet } from "./ui/sheets/AppSheet";
import { SharedPhotos } from "./ui/sheets/SharedPhotos";
import { PickerHost, useInAppPickers } from "./ui/sheets/useInAppPickers";
import type {
  ActivePickerRequest,
  PickerSettlement,
} from "./ui/sheets/useInAppPickers";

type TabRoutes = { Saved: undefined; Discover: undefined };
type RootRoutes = {
  Main: NavigatorScreenParams<TabRoutes> | undefined;
  Settings: undefined;
};

const Tabs = createBottomTabNavigator<TabRoutes>();
const RootStack = createNativeStackNavigator<RootRoutes>();

function noMatches(
  copy: ReturnType<typeof useMessages>["library"],
  search: SavedSearchState | DirectorySearchState,
): LibraryScreenProps["emptyState"] {
  const { filtered, query } = search;
  return {
    icon: "Search",
    title: copy.noMatches,
    message: filtered ? copy.tryFilters : copy.tryAgain,
    action: filtered || query.trim()
      ? {
          label: filtered ? copy.clearFilters : copy.clearQuery,
          onPress: filtered ? search.clearFilters : search.clearSearch,
        }
      : undefined,
  };
}

function SavedTabScreen({
  saved,
  sharedHeader,
}: {
  readonly saved: SavedSearchState;
  readonly sharedHeader: LibraryScreenProps["headerActions"];
}) {
  const messages = useMessages();
  const {
    state: library,
    engine,
    sheets: { openSheet, resumeStashes },
  } = useApp();
  const [deleteId, setDeleteId] = useState<string>();
  const presented = useMemo(
    () =>
      presentSavedLibrary({
        items: library.items,
        payees: library.payees,
        query: saved.query,
        group: saved.group,
        recent: saved.recent,
        messages,
        qrActions: (qr) => [
          {
            label: messages.sheets.entry.editDetails,
            onPress: () => openSheet({ kind: "qr", qrId: qr.id, view: "edit" }),
          },
          {
            label: messages.sheets.entry.shareQr,
            onPress: () =>
              openSheet({ kind: "qr", qrId: qr.id, view: "preview" }),
          },
          {
            label: qr.favorite
              ? messages.sheets.entry.removeFavorite
              : messages.sheets.entry.addFavorite,
            onPress: () => {
              void engine.toggleFavorite(qr.id);
            },
          },
          {
            label: messages.sheets.entry.deleteConfirm,
            onPress: () => setDeleteId(qr.id),
          },
        ],
        payeeActions: (payeeId) => [
          {
            label: messages.sheets.entry.managePayee,
            onPress: () => openSheet({ kind: "payee", payeeId }),
          },
          {
            label: messages.sheets.payee.edit,
            onPress: () => openSheet({ kind: "payee", payeeId, editing: true }),
          },
        ],
        listingActions: (listing) => [
          {
            label: messages.sheets.titles.listing,
            onPress: () => openSheet({ kind: "listing", listing }),
          },
          {
            label: messages.sheets.entry.openListing,
            onPress: () => {
              void engine.openListingUrl(listing.url);
            },
          },
        ],
        onOpenQr: (qrId) => openSheet({ kind: "qr", qrId, view: "details" }),
        onOpenPayee: (payeeId) => openSheet({ kind: "payee", payeeId }),
        onOpenListing: (listing) => openSheet({ kind: "listing", listing }),
      }),
    [
      library.items,
      library.payees,
      engine,
      saved.query,
      saved.group,
      saved.recent,
      messages,
      openSheet,
    ],
  );

  return (
    <>
      <LibraryScreen
        brandTitle={messages.app.brand}
        scrollKey={saved.revision}
        bottomPadding={104}
        headerActions={sharedHeader}
        attention={
          library.unhandledScanCount
            ? {
                title: messages.library.unhandledScans(
                  library.unhandledScanCount,
                ),
                onPress: resumeStashes,
              }
            : undefined
        }
        search={{
          placeholder: messages.library.searchSavedPlaceholder,
          filtersLabel: messages.sheets.titles.filters,
          onQueryChange: saved.setQuery,
          clearFiltersLabel: messages.library.clearFilters,
          activeFilterLabel: saved.filtered
            ? messages.sheets.filters.groupLabel(saved.group)
            : undefined,
          onOpenFilters: () => openSheet({ kind: "filters", scope: "saved" }),
          onClearFilters: saved.clearFilters,
        }}
        favorites={{
          title: messages.library.favorites,
          items: presented.favorites,
        }}
        list={{
          heading:
            saved.query.trim() || saved.filtered
              ? messages.library.resultsHeading
              : messages.library.payeesHeading,
          items: presented.rows,
          sort: {
            label: saved.recent
              ? messages.library.sortRecentlyUsed
              : messages.library.sortNewest,
            onPress: () => openSheet({ kind: "sort" }),
          },
        }}
        emptyState={
          !library.ready || !presented.isEmpty
            ? undefined
            : presented.hasAnyItems || saved.query.trim() || saved.filtered
              ? noMatches(messages.library, saved)
              : {
                  icon: "ScanLine",
                  title: messages.library.emptySavedTitle,
                  message: messages.library.emptySaved,
                  action: {
                    label: messages.library.addQr,
                    icon: "Plus",
                    onPress: () => openSheet({ kind: "add" }),
                  },
                }
        }
      />
      {deleteId && (
        <DeleteQrDialog qrId={deleteId} onDismiss={() => setDeleteId(undefined)} />
      )}
    </>
  );
}

function DiscoverTabScreen({
  discover,
  sharedHeader,
}: {
  readonly discover: DirectorySearchState;
  readonly sharedHeader: LibraryScreenProps["headerActions"];
}) {
  const messages = useMessages();
  const {
    sheets: { openSheet },
  } = useApp();
  const copy = messages.library;
  const rows = useMemo(
    () =>
      discover.items.map((listing) => ({
        ...presentDirectoryListingRow(listing, (selected) =>
          openSheet({ kind: "listing", listing: selected }),
        ),
        avatarText: entryInitials(listing.name),
        distance: listing.distanceKm === undefined ? undefined :
          listing.distanceKm < 0.1 ? "<0.1 km" : `${listing.distanceKm.toFixed(1)} km`,
        subtitle: [
          listingLocation(listing),
          listing.sourceOnly && messages.library.sourceOnly,
        ]
          .filter(Boolean)
          .join(" · "),
      })),
    [discover.items, openSheet, messages],
  );

  return (
    <LibraryScreen
      brandTitle={messages.app.brand}
      scrollKey={discover.revision}
      bottomPadding={104}
      headerActions={sharedHeader}
      banner={
        rows.length
          ? undefined
          : {
              title: messages.library.discoverTitle,
              subtitle: messages.library.discoverNotice,
            }
      }
      search={{
        placeholder: messages.library.searchDiscoverPlaceholder,
        filtersLabel: messages.sheets.titles.filters,
        onQueryChange: discover.setQuery,
        clearFiltersLabel: messages.library.clearFilters,
        activeFilterLabel:
          [
            discover.group !== "All" &&
              messages.sheets.filters.groupLabel(discover.group),
            discover.stateFilter,
          ]
            .filter(Boolean)
            .join(", ") || undefined,
        onOpenFilters: () => openSheet({ kind: "filters", scope: "discover" }),
        onClearFilters: discover.clearFilters,
        nearby: !discover.loading && discover.findNearby ? {
          label: copy.nearby,
          onPress: () => { Keyboard.dismiss(); void discover.findNearby?.(); },
        } : undefined,
        submitLabel: rows.length
          ? undefined
          : discover.loading
            ? copy.searching
            : discover.failed
              ? messages.sheets.pickers.retry
              : discover.query.trim() || discover.filtered
                ? copy.searchButton
                : copy.browse,
        onSubmit: () => {
          Keyboard.dismiss();
          if (discover.failed && discover.nearby) { void discover.findNearby?.(); }
          else { void discover.lookup(); }
        },
      }}
      list={{
        heading: discover.nearby ? copy.nearest : copy.discoverTitle,
        toggle: discover.findNearby ? {
          label: discover.nearby ? copy.browse : copy.nearby,
          onPress: () => {
            if (discover.nearby) { void discover.lookup(); }
            else { void discover.findNearby?.(); }
          },
        } : undefined,
        items: rows,
        directory: true,
        loading: discover.loading,
        more: discover.loadMore
          ? {
              label: discover.failed
                ? messages.sheets.pickers.retry
                : copy.more,
              onPress: () => {
                void discover.loadMore?.();
              },
            }
          : undefined,
      }}
      emptyState={
        discover.loading
          ? undefined
          : discover.locationFailed ? {
              icon: "Compass",
              title: copy.locationFailed,
              message: copy.locationHelp,
            } : discover.failed
            ? {
                icon: "Search",
                title: messages.app.directoryUnavailable,
                message: copy.connectionHint,
              }
            : discover.searched
              ? noMatches(copy, discover)
              : {
                  icon: "Search",
                  title: copy.discoverHeading,
                  message: copy.browseHint,
                }
      }
    />
  );
}

function LibraryDock({ navigation, state, insets }: BottomTabBarProps) {
  const messages = useMessages();
  const { engine, sheets } = useApp();
  const [menu, setMenu] = useState<"closed" | "open" | "closing">("closed");
  const expanded = menu === "open";
  useEffect(() => {
    if (!expanded) {
      return;
    }
    const listener = BackHandler.addEventListener("hardwareBackPress", () => {
      setMenu("closing");
      return true;
    });
    return () => listener.remove();
  }, [expanded]);
  return (
    <MaterialControl
      style={{
        position: "absolute",
        bottom: 0,
        left: insets.left,
        right: insets.right,
        ...(menu === "closed" ? { height: 92 + insets.bottom } : { top: 0 }),
      }}
      model={{
        kind: "dock",
        bottom: insets.bottom + 12,
        expanded,
        closing: menu === "closing",
        index: state.index,
        saved: messages.tabs.saved,
        discover: messages.tabs.discover,
        add: messages.library.addQr,
        close: messages.t("Close menu", "Tutup menu"),
        camera: messages.sheets.add.scanCamera,
        photo: messages.sheets.add.choosePhoto,
      }}
      onAction={({ nativeEvent: { action } }) => {
        if (action === "collapsed") {
          setMenu((current) => (current === "closing" ? "closed" : current));
        } else if (action === "expand") {
          setMenu("open");
        } else if (expanded) {
          setMenu("closing");
        }
        if (action === "camera") {
          sheets.openSheet({ kind: "scanner" });
        } else if (action === "photo") {
          void engine.scan("photo").then((next) => {
            if (next) {
              sheets.openSheet(next);
            }
          });
        } else if (action === "saved" || action === "discover") {
          const route = state.routes[action === "saved" ? 0 : 1];
          const event = navigation.emit({
            type: "tabPress",
            target: route.key,
            canPreventDefault: true,
          });
          if (!event.defaultPrevented) {
            navigation.navigate(route.name);
          }
        }
      }}
    />
  );
}

function AppWorkspace({
  navigation,
  saved,
  discover,
  message,
  adapters,
  pickerRequest,
  cancelPicker,
  onSettlePicker,
}: {
  readonly navigation: ReturnType<typeof useNavigationContainerRef<RootRoutes>>;
  readonly saved: SavedSearchState;
  readonly discover: DirectorySearchState;
  readonly message: string;
  readonly adapters: AppAdapters;
  readonly pickerRequest: ActivePickerRequest | null;
  readonly cancelPicker: () => void;
  readonly onSettlePicker: (id: number, settlement: PickerSettlement) => void;
}) {
  const messages = useMessages();
  const { state: library, sheets } = useApp();
  const [keyboardVisible, setKeyboardVisible] = useState(() =>
    Keyboard.isVisible(),
  );
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () =>
      setKeyboardVisible(true),
    );
    const hide = Keyboard.addListener("keyboardDidHide", () =>
      setKeyboardVisible(false),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const theme = useColorScheme() === "dark" ? darkTheme : lightTheme;
  const navigationTheme = theme.dark ? DarkTheme : DefaultTheme;
  const status = library.busy ? messages.app.working : message;

  const sharedHeader: LibraryScreenProps["headerActions"] = {
    recentLabel: messages.sheets.titles.recent,
    settingsLabel: messages.settings.title,
    onOpenRecent: () => sheets.openSheet({ kind: "recent" }),
    onOpenSettings: () => navigation.current?.navigate("Settings"),
  };

  return (
    <ThemeProvider theme={theme}>
      <SafeAreaProvider>
        <StatusBar barStyle={theme.dark ? "light-content" : "dark-content"} />
        <View style={{ backgroundColor: theme.colors.paper, flex: 1 }}>
          <BackGestureProvider stackAnimation="scale">
            <NavigationContainer ref={navigation} theme={navigationTheme}>
              <RootStack.Navigator
                screenOptions={{
                  headerShown: false,
                  animation: "default",
                  contentStyle: { backgroundColor: theme.colors.paper },
                }}
              >
                <RootStack.Screen name="Main">
                  {() => (
                    <Tabs.Navigator
                      initialRouteName="Saved"
                      tabBar={(props) =>
                        keyboardVisible ? null : <LibraryDock {...props} />
                      }
                      screenOptions={{ headerShown: false }}
                    >
                      <Tabs.Screen
                        name="Saved"
                        options={{ title: messages.tabs.saved }}
                      >
                        {() => (
                          <SavedTabScreen
                            saved={saved}
                            sharedHeader={sharedHeader}
                          />
                        )}
                      </Tabs.Screen>
                      <Tabs.Screen
                        name="Discover"
                        options={{ title: messages.tabs.discover }}
                      >
                        {() => (
                          <DiscoverTabScreen
                            discover={discover}
                            sharedHeader={sharedHeader}
                          />
                        )}
                      </Tabs.Screen>
                    </Tabs.Navigator>
                  )}
                </RootStack.Screen>
                <RootStack.Screen
                  name="Settings"
                  options={{
                    animation: "default",
                    headerBackTitle: messages.settings.back,
                    headerShown: true,
                    headerShadowVisible: false,
                    headerTintColor: theme.colors.ink,
                    headerStyle: { backgroundColor: theme.colors.paper },
                    headerTitleStyle: {
                      color: theme.colors.ink,
                      fontSize: 20,
                      fontWeight: "600",
                    },
                    title: messages.settings.title,
                  }}
                >
                  {() => <SettingsScreen />}
                </RootStack.Screen>
              </RootStack.Navigator>
            </NavigationContainer>
            <AppSheet
              message={status}
              sort={{ recent: saved.recent, setRecent: saved.setRecent }}
              filters={{
                saved: {
                  group: saved.group,
                  groups: messages.sheets.filters.savedGroups,
                  setGroup: saved.setGroup,
                },
                discover: {
                  group: discover.group,
                  groups: messages.sheets.filters.discoverGroups,
                  setGroup: discover.setGroup,
                  onApply: () => { void discover.lookup(); },
                  category: discover.stateFilter,
                  categories: discover.states,
                  setCategory: discover.setStateFilter,
                  categoryHeading: messages.sheets.filters.stateHeading,
                },
              }}
            />
            <PickerHost
              request={pickerRequest}
              adapters={adapters}
              onSettle={onSettlePicker}
            />
            {sheets.sheet.kind === "closed" && <StatusNotice text={status} />}
            {library.ready && adapters.qrMedia.sharedPhotos && (
              <SharedPhotos
                source={adapters.qrMedia.sharedPhotos}
                cancelPicker={cancelPicker}
              />
            )}
          </BackGestureProvider>
        </View>
      </SafeAreaProvider>
    </ThemeProvider>
  );
}

function AppWithEngine({ adapters }: { readonly adapters: AppAdapters }) {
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
    navigation.current?.navigate("Main", { screen: "Saved" });
  }, [clearSearch, navigation]);

  const { request, settleRequest, cancelPicker, openPhotoPicker, openContactPicker } =
    useInAppPickers(adapters);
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
      <AppWorkspace
        navigation={navigation}
        saved={saved}
        discover={discover}
        message={message}
        adapters={effectiveAdapters}
        pickerRequest={request}
        cancelPicker={cancelPicker}
        onSettlePicker={settleRequest}
      />
    </AppProvider>
  );
}

export function App({ adapters }: { readonly adapters: AppAdapters }) {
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
        <AppWithEngine adapters={adapters} />
      </MotionPreference>
    </LocalizationProvider>
  );
}
