import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  createNavigatorFactory,
  useNavigationBuilder,
  useNavigationContainerRef,
} from "@react-navigation/core";
import type {
  DefaultNavigatorOptions,
  NavigatorScreenParams,
  ParamListBase,
  TypedNavigator,
} from "@react-navigation/core";
import { TabActions, TabRouter } from "@react-navigation/routers";
import type {
  TabActionHelpers,
  TabNavigationState,
  TabRouterOptions,
} from "@react-navigation/routers";
import {
  NavigationContainer,
  createStackNavigator,
  defaultBackTransition,
} from "nitro-ui-navigation";
import type { TabNavigationProp } from "nitro-ui-navigation";
import {
  Keyboard,
  View,
  useColorScheme,
  useKeyboardInset,
  useSafeAreaInsets,
} from "nitro-ui-renderer";
import type { EdgeInsets } from "nitro-ui-renderer";
import { AppProvider, ExitBoundary, useApp } from "./app/AppProvider";
import { useDirectorySearch, useSavedSearch } from "./app/search";
import type { DirectorySearchState, SavedSearchState } from "./app/search";
import { isPayeePageSheet, sheetIdentity, useSheet } from "./app/sheetState";
import type { SheetEntry } from "./app/sheetState";
import { PAYEE_CATEGORIES } from "./domain/model";
import type { AppAdapters } from "./domain/ports";
import {
  dispatchBackPress,
  useHasBackHandler,
} from "./host/native";
import { LocalizationProvider, useMessages } from "./theme/Localization";
import { ThemeProvider } from "./theme/ThemeProvider";
import { darkTheme, lightTheme } from "./theme/tokens";
import {
  listingLocation,
  presentDirectoryListingRow,
  presentSavedLibrary,
} from "./ui/presenters/libraryView";
import { LibraryDock } from "./ui/primitives/LibraryDock";
import { MotionPreference, ReducedMotion } from "./ui/primitives/MotionPreference";
import { OverlayHost } from "./ui/primitives/Overlay";
import { StatusNotice, useNotice } from "./ui/primitives/StatusNotice";
import { LibraryScreen } from "./ui/screens/LibraryScreen";
import type { LibraryScreenProps } from "./ui/screens/LibraryScreen";
import { SettingsScreen } from "./ui/screens/SettingsScreen";
import { AppSheet } from "./ui/sheets/AppSheet";
import { DeleteQrDialog } from "./ui/sheets/DeleteQrDialog";
import { PayeePage } from "./ui/sheets/PayeePage";
import { SharedPhotos } from "./ui/sheets/SharedPhotos";
import { PickerHost, useInAppPickers } from "./ui/sheets/useInAppPickers";
import type {
  ActivePickerRequest,
  PickerSettlement,
} from "./ui/sheets/useInAppPickers";

type TabRoutes = { Saved: undefined; Discover: undefined };
type RootRoutes = {
  Main: NavigatorScreenParams<TabRoutes> | undefined;
  Payee: undefined;
  Settings: undefined;
};

type DockTabOptions = { readonly title?: string };
type DockTabEventMap = {
  tabPress: { data: undefined; canPreventDefault: true };
};
type DockBarProps = {
  readonly state: TabNavigationState<ParamListBase>;
  readonly insets: EdgeInsets;
  readonly onSelectTab: (index: number) => void;
};
type DockNavigatorProps = DefaultNavigatorOptions<
  ParamListBase,
  undefined,
  TabNavigationState<ParamListBase>,
  DockTabOptions,
  DockTabEventMap,
  TabNavigationProp<ParamListBase>
> &
  TabRouterOptions & {
    readonly renderDock?: (props: DockBarProps) => ReactNode;
  };

function DockTabNavigator({ renderDock, ...props }: DockNavigatorProps) {
  const { state, navigation, descriptors, render } = useNavigationBuilder<
    TabNavigationState<ParamListBase>,
    TabRouterOptions,
    TabActionHelpers<ParamListBase>,
    DockTabOptions,
    DockTabEventMap
  >(TabRouter, props);
  const insets = useSafeAreaInsets();
  const route = state.routes[state.index];
  if (route === undefined) {
    throw new Error(`Missing route for tab ${state.index}`);
  }
  const descriptor = descriptors[route.key];
  if (descriptor === undefined) {
    throw new Error(`Missing descriptor for ${route.name}`);
  }

  function onSelectTab(index: number) {
    const target = state.routes[index];
    if (!target) {
      return;
    }
    const event = navigation.emit({
      type: "tabPress",
      target: target.key,
      canPreventDefault: true,
    });
    if (!event.defaultPrevented) {
      navigation.dispatch({
        ...TabActions.jumpTo(target.name),
        target: state.key,
      });
    }
  }

  return render(
    <View layout={{ flex: 1 }}>
      {descriptor.render()}
      {renderDock?.({ state, insets, onSelectTab })}
    </View>,
  );
}

type DockTabTypeBag<ParamList extends ParamListBase> = {
  ParamList: ParamList;
  NavigatorID: undefined;
  State: TabNavigationState<ParamList>;
  ScreenOptions: DockTabOptions;
  EventMap: DockTabEventMap;
  NavigationList: {
    [RouteName in keyof ParamList]: TabNavigationProp<ParamList, RouteName>;
  };
  Navigator: typeof DockTabNavigator;
};

const createDockTabNavigator: <ParamList extends ParamListBase>() => TypedNavigator<
  DockTabTypeBag<ParamList>
> = createNavigatorFactory(DockTabNavigator);

const Tabs = createDockTabNavigator<TabRoutes>();
const RootStack = createStackNavigator<RootRoutes>();

function noMatches(
  copy: ReturnType<typeof useMessages>["library"],
  search: SavedSearchState | DirectorySearchState,
): LibraryScreenProps["emptyState"] {
  const { filtered, query } = search;
  return {
    icon: "Search",
    title: copy.noMatches,
    message: filtered ? copy.tryFilters : copy.tryAgain,
    action:
      filtered || query.trim()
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
          query: saved.query,
          onQueryChange: saved.setQuery,
          chips: PAYEE_CATEGORIES.map((category) => ({
            testID: `saved-${category.toLowerCase()}`,
            label: messages.sheets.editor[category],
            selected: saved.group === category,
            onPress: () => saved.setGroup(saved.group === category ? "All" : category),
          })),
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
        <DeleteQrDialog
          qrId={deleteId}
          onDismiss={() => setDeleteId(undefined)}
        />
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
  const filters = messages.sheets.filters;
  useEffect(() => {
    if (
      !discover.searched &&
      !discover.loading &&
      !discover.failed &&
      !discover.locationFailed &&
      !discover.draft
    ) {
      void discover.lookup();
    }
  }, [discover]);

  const rows = useMemo(
    () =>
      discover.items.map((listing) => ({
        ...presentDirectoryListingRow(listing, (selected) =>
          openSheet({ kind: "listing", listing: selected }),
        ),
        distance:
          listing.distanceKm === undefined
            ? undefined
            : listing.distanceKm < 0.1
              ? "<0.1 km"
              : `${listing.distanceKm.toFixed(1)} km`,
        subtitle: listingLocation(listing),
      })),
    [discover.items, openSheet],
  );

  return (
    <LibraryScreen
      brandTitle={messages.app.brand}
      scrollKey={discover.revision}
      headerActions={sharedHeader}
      search={{
        placeholder: copy.searchDiscoverPlaceholder,
        source: {
          credit: copy.directoryCredit,
          title: copy.directoryInfo,
          notice: copy.discoverNotice,
          privacy: copy.directoryPrivacy,
        },
        query: discover.query,
        onQueryChange: discover.setQuery,
        chips: [
          {
            testID: "directory-type",
            label: discover.group === "All" ? filters.typeHeading : filters.groupLabel(discover.group),
            selected: discover.group !== "All",
            title: filters.typeHeading,
            options: filters.discoverGroups.map((group) => ({
              label: filters.groupLabel(group),
              selected: discover.group === group,
              on: () => discover.setGroup(group),
            })),
          },
          {
            testID: "directory-state",
            label: discover.stateFilter || filters.stateHeading,
            selected: !!discover.stateFilter,
            title: filters.stateHeading,
            options: ["", ...discover.states].map((state) => ({
              label: state || filters.allOption,
              selected: discover.stateFilter === state,
              on: () => discover.setStateFilter(state),
            })),
          },
          ...(discover.toggleNearby ? [{
            testID: "directory-nearby",
            label: copy.nearby,
            selected: discover.nearby,
            onPress: () => {
              void Keyboard.dismiss();
              void discover.toggleNearby?.();
            },
          }] : []),
        ],
        submitLabel: discover.failed || discover.locationFailed
          ? messages.sheets.pickers.retry
          : copy.searchButton,
        onSubmit: () => {
          void Keyboard.dismiss();
          void discover.lookup();
        },
      }}
      list={{
        heading: discover.nearby
          ? copy.nearest
          : discover.query.trim() || discover.filtered
            ? copy.resultsHeading
            : copy.discoverHeading,
        items: rows,
        directory: true,
        loading: discover.loading ? copy.searching : undefined,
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
          : discover.locationFailed
            ? {
                icon: "Compass",
                title: copy.locationFailed,
                message: copy.locationHelp,
              }
            : discover.failed
              ? {
                  icon: "Search",
                  title: messages.app.directoryUnavailable,
                  message: copy.connectionHint,
                }
              : discover.searched
                ? noMatches(copy, discover)
                : {
                    icon: "Mosque",
                    title: copy.discoverHeading,
                    message: copy.filterHint,
                  }
      }
    />
  );
}

function stillBackTransition() {
  return {};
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
  onReady,
}: {
  readonly navigation: ReturnType<typeof useNavigationContainerRef<RootRoutes>>;
  readonly saved: SavedSearchState;
  readonly discover: DirectorySearchState;
  readonly message: string;
  readonly adapters: AppAdapters;
  readonly pickerRequest: ActivePickerRequest | null;
  readonly cancelPicker: () => void;
  readonly onSettlePicker: (id: number, settlement: PickerSettlement) => void;
  readonly onReady?: () => void;
}) {
  const messages = useMessages();
  const { state: library, sheets } = useApp();
  const keyboardVisible = useKeyboardInset() > 0;
  const hasBack = useHasBackHandler();
  const theme = useColorScheme() === "dark" ? darkTheme : lightTheme;

  useLayoutEffect(() => {
    if (library.ready || library.failed) {
      onReady?.();
    }
  }, [library.ready, library.failed, onReady]);

  const sharedHeader: LibraryScreenProps["headerActions"] = {
    recentLabel: messages.sheets.titles.recent,
    settingsLabel: messages.settings.title,
    onOpenRecent: () => sheets.openSheet({ kind: "recent" }),
    onOpenSettings: () => navigation.current?.navigate("Settings"),
  };

  const reduced = useContext(ReducedMotion);
  const payeeIndex = sheets.stack.findIndex(({ sheet }) =>
    isPayeePageSheet(sheet),
  );
  const payeeEntry = payeeIndex >= 0 ? sheets.stack[payeeIndex] : undefined;
  const shouldShowPayee =
    payeeEntry !== undefined &&
    !payeeEntry.closing &&
    !sheets.stack[0]?.closing;
  const payeeCovered =
    payeeEntry !== undefined && payeeIndex < sheets.stack.length - 1;
  const [lastPayeeEntry, setLastPayeeEntry] = useState<SheetEntry | undefined>(
    payeeEntry,
  );
  if (payeeEntry && payeeEntry !== lastPayeeEntry) {
    setLastPayeeEntry(payeeEntry);
  }
  const activePayeeEntry = payeeEntry ?? lastPayeeEntry;
  const shownPayeeIdRef = useRef<number | null>(null);
  const stackRef = useRef(sheets.stack);
  const onDismissRef = useRef(sheets.onDismiss);
  useLayoutEffect(() => {
    stackRef.current = sheets.stack;
    onDismissRef.current = sheets.onDismiss;
  });

  const syncPayeeRoute = useCallback(() => {
    const nav = navigation.current;
    if (!nav || !nav.isReady()) {
      return;
    }
    const routes = nav.getState()?.routes ?? [];
    const hasPayeeRoute = routes.some((route) => route.name === "Payee");
    if (shouldShowPayee && payeeEntry) {
      shownPayeeIdRef.current = payeeEntry.id;
      if (!hasPayeeRoute) {
        nav.navigate("Payee");
      }
    } else if (hasPayeeRoute) {
      nav.goBack();
    }
  }, [navigation, payeeEntry, shouldShowPayee]);

  useLayoutEffect(() => {
    syncPayeeRoute();
  }, [syncPayeeRoute]);

  useEffect(() => {
    const nav = navigation.current;
    if (!nav) {
      return;
    }
    return nav.addListener("state", () => {
      const shownId = shownPayeeIdRef.current;
      if (shownId === null) {
        return;
      }
      const hasPayeeRoute = (nav.getState()?.routes ?? []).some(
        (route) => route.name === "Payee",
      );
      if (!hasPayeeRoute) {
        shownPayeeIdRef.current = null;
        const first = stackRef.current[0];
        if (first?.closing) {
          onDismissRef.current(first.id);
        } else {
          onDismissRef.current(shownId);
        }
      }
    });
  }, [navigation]);

  const handleBackPress = hasBack
    ? () => {
        dispatchBackPress();
      }
    : undefined;

  return (
    <ThemeProvider theme={theme}>
      <View layout={{ flex: 1 }} style={{ background: theme.colors.paper }}>
        <OverlayHost>
          <NavigationContainer ref={navigation} onReady={syncPayeeRoute}>
            <RootStack.Navigator
              screenOptions={{
                headerShown: false,
                androidBackTransition: reduced ? stillBackTransition : defaultBackTransition,
                onAndroidBackPress: handleBackPress,
              }}
            >
              <RootStack.Screen name="Main">
                {() => (
                  <Tabs.Navigator
                    initialRouteName="Saved"
                    renderDock={({ state, insets, onSelectTab }) =>
                      keyboardVisible ? null : (
                        <LibraryDock
                          index={state.index}
                          insets={insets}
                          onSelectTab={onSelectTab}
                        />
                      )
                    }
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
                name="Payee"
                options={{
                  headerShown: false,
                  androidBackTransition: reduced ? stillBackTransition : defaultBackTransition,
                  onAndroidBackPress: handleBackPress,
                }}
              >
                {() =>
                  activePayeeEntry ? (
                    <ExitBoundary entryId={activePayeeEntry.id}>
                      <PayeePage
                        key={
                          activePayeeEntry.id +
                          "-" +
                          sheetIdentity(activePayeeEntry.sheet)
                        }
                        entry={activePayeeEntry}
                        covered={payeeCovered}
                        message={message}
                      />
                    </ExitBoundary>
                  ) : null
                }
              </RootStack.Screen>
              <RootStack.Screen
                name="Settings"
                options={{
                  headerShown: true,
                  headerTintColor: theme.colors.ink,
                  title: messages.settings.title,
                  androidBackTransition: reduced ? stillBackTransition : defaultBackTransition,
                  onAndroidBackPress: handleBackPress,
                }}
              >
                {() => <SettingsScreen />}
              </RootStack.Screen>
            </RootStack.Navigator>
          </NavigationContainer>
          <ExitBoundary entryId={sheets.stack.at(-1)?.id}>
            <AppSheet
              message={message}
              sort={{ recent: saved.recent, setRecent: saved.setRecent }}
            />
          </ExitBoundary>
          <PickerHost
            request={pickerRequest}
            adapters={adapters}
            onSettle={onSettlePicker}
          />
          {!shouldShowPayee && sheets.sheet.kind === "closed" && (
            <StatusNotice text={message} />
          )}
          {library.ready && adapters.qrMedia.sharedPhotos && (
            <SharedPhotos
              source={adapters.qrMedia.sharedPhotos}
              cancelPicker={cancelPicker}
            />
          )}
        </OverlayHost>
      </View>
    </ThemeProvider>
  );
}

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
      <AppWorkspace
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
