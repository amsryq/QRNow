import { useCallback, useEffect, useMemo, useState } from "react";
import { Keyboard, StatusBar, View, useColorScheme } from "react-native";
import {
  BottomTabBar,
  createBottomTabNavigator,
} from "@react-navigation/bottom-tabs";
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
import { AppProvider, useLibraryState } from "./app/AppProvider";
import { useDirectorySearch, useSavedSearch } from "./app/search";
import type { DirectorySearchState, SavedSearchState } from "./app/search";
import { useSheet } from "./app/sheetState";
import type { SheetController } from "./app/sheetState";
import type {
  DiscoverFilterGroup,
  SavedFilterGroup,
} from "./domain/library";
import type { AppAdapters } from "./domain/ports";
import { LocalizationProvider, useMessages } from "./theme/Localization";
import type { AppMessages } from "./theme/messages";
import { ThemeProvider, useColors } from "./theme/ThemeProvider";
import { darkTheme, lightTheme } from "./theme/tokens";
import {
  presentDirectoryListingRow,
  presentSavedLibrary,
} from "./ui/presenters/libraryView";
import { FloatingButton, Glyph } from "./ui/primitives/kit";
import type { IconName } from "./ui/primitives/kit";
import { StatusNotice, useNotice } from "./ui/primitives/StatusNotice";
import { LibraryScreen } from "./ui/screens/LibraryScreen";
import type { LibraryScreenProps } from "./ui/screens/LibraryScreen";
import { SettingsScreen } from "./ui/screens/SettingsScreen";
import { AppSheet } from "./ui/sheets/AppSheet";
import type { FilterSheetConfig } from "./ui/sheets/AppSheet";

type TabRoutes = { Saved: undefined; Discover: undefined };
type RootRoutes = {
  Main: NavigatorScreenParams<TabRoutes> | undefined;
  Settings: undefined;
};

const Tabs = createBottomTabNavigator<TabRoutes>();
const RootStack = createNativeStackNavigator<RootRoutes>();

function isSavedFilterGroup(value: string): value is SavedFilterGroup {
  return (
    value === "All" ||
    value === "Personal" ||
    value === "Business" ||
    value === "Bookmarks" ||
    value === "Favorites"
  );
}

function isDiscoverFilterGroup(value: string): value is DiscoverFilterGroup {
  return value === "All" || value === "Masjid" || value === "Surau";
}

function SavedTabScreen({
  messages,
  saved,
  sheets,
  sharedHeader,
}: {
  readonly messages: AppMessages;
  readonly saved: SavedSearchState;
  readonly sheets: SheetController;
  readonly sharedHeader: LibraryScreenProps["headerActions"];
}) {
  const library = useLibraryState();
  const { openSheet, resumeStashes } = sheets;
  const presented = useMemo(
    () =>
      presentSavedLibrary({
        items: library.items,
        payees: library.payees,
        query: saved.query,
        group: saved.group,
        recent: saved.recent,
        messages,
        onOpenQr: (qrId) => openSheet({ kind: "qr", qrId, view: "details" }),
        onOpenPayee: (payeeId) => openSheet({ kind: "payee", payeeId }),
        onOpenListing: (listing) => openSheet({ kind: "listing", listing }),
      }),
    [
      library.items,
      library.payees,
      saved.query,
      saved.group,
      saved.recent,
      messages,
      openSheet,
    ],
  );

  return (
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
        filtered: saved.filtered,
        activeFilterLabel: saved.group,
        onOpenFilters: () => openSheet({ kind: "filters", scope: "saved" }),
        onClearFilters: saved.clearFilters,
      }}
      favorites={{
        title: messages.library.favorites,
        items: presented.favorites,
      }}
      list={{
        heading:
          saved.query || saved.filtered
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
        presented.isEmpty
          ? {
              message: !presented.hasAnyItems
                ? messages.library.emptySaved
                : messages.library.noMatches,
              clearLabel:
                saved.query || saved.filtered
                  ? messages.library.clearSearch
                  : undefined,
              onClear:
                saved.query || saved.filtered ? saved.clearSearch : undefined,
            }
          : undefined
      }
    />
  );
}

function DiscoverTabScreen({
  messages,
  discover,
  sheets,
  sharedHeader,
}: {
  readonly messages: AppMessages;
  readonly discover: DirectorySearchState;
  readonly sheets: SheetController;
  readonly sharedHeader: LibraryScreenProps["headerActions"];
}) {
  const discoverEmpty = !discover.items.length && discover.searched;
  const rows = useMemo(
    () =>
      discover.items.map((listing) =>
        presentDirectoryListingRow(listing, (selected) =>
          sheets.openSheet({ kind: "listing", listing: selected }),
        ),
      ),
    [discover.items, sheets],
  );

  return (
    <LibraryScreen
      brandTitle={messages.app.brand}
      scrollKey={discover.revision}
      bottomPadding={104}
      headerActions={sharedHeader}
      banner={{
        title: messages.library.discoverTitle,
        subtitle: messages.library.discoverNotice,
      }}
      search={{
        placeholder: messages.library.searchDiscoverPlaceholder,
        filtersLabel: messages.sheets.titles.filters,
        onQueryChange: discover.setQuery,
        filtered: discover.filtered,
        activeFilterLabel: [discover.group, discover.stateFilter]
          .filter(Boolean)
          .join(", "),
        onOpenFilters: () =>
          sheets.openSheet({ kind: "filters", scope: "discover" }),
        onClearFilters: discover.clearFilters,
        submitLabel: messages.library.searchButton,
        onSubmit: () => {
          void discover.lookup();
        },
      }}
      list={{
        heading:
          discover.query || discover.filtered
            ? messages.library.resultsHeading
            : messages.library.discoverHeading,
        items: rows,
        showHeadingWhenEmpty: discover.searched,
      }}
      emptyState={
        discoverEmpty
          ? {
              message: messages.library.noMatches,
              clearLabel:
                discover.query || discover.filtered
                  ? messages.library.clearSearch
                  : undefined,
              onClear:
                discover.query || discover.filtered
                  ? discover.clearSearch
                  : undefined,
            }
          : undefined
      }
    />
  );
}

function TabPill({
  name,
  color,
  focused,
}: {
  readonly name: IconName;
  readonly color: string;
  readonly focused: boolean;
}) {
  const c = useColors();
  return (
    <View
      style={{
        width: 60,
        height: 32,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 16,
        backgroundColor: focused ? c.selected : "transparent",
      }}
    >
      <Glyph name={name} color={color} size={22} />
    </View>
  );
}

function AppWorkspace({
  navigation,
  messages,
  sheets,
  saved,
  discover,
  message,
  tell,
}: {
  readonly navigation: ReturnType<typeof useNavigationContainerRef<RootRoutes>>;
  readonly messages: AppMessages;
  readonly sheets: SheetController;
  readonly saved: SavedSearchState;
  readonly discover: DirectorySearchState;
  readonly message: string;
  readonly tell: (message: string) => void;
}) {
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

  const library = useLibraryState();
  const theme = useColorScheme() === "dark" ? darkTheme : lightTheme;
  const navigationTheme = theme.dark ? DarkTheme : DefaultTheme;
  const status = library.busy ? messages.app.working : message;

  const activeFilterScope =
    sheets.sheet.kind === "filters" ? sheets.sheet.scope : "saved";
  const filterConfig: FilterSheetConfig =
    activeFilterScope === "discover"
      ? {
          group: discover.group,
          groups: messages.sheets.filters.discoverGroups,
          setGroup: (next) => {
            if (isDiscoverFilterGroup(next)) {
              discover.setGroup(next);
            }
          },
          category: discover.stateFilter,
          categories: discover.states,
          setCategory: discover.setStateFilter,
          categoryHeading: messages.sheets.filters.stateHeading,
        }
      : {
          group: saved.group,
          groups: messages.sheets.filters.savedGroups,
          setGroup: (next) => {
            if (isSavedFilterGroup(next)) {
              saved.setGroup(next);
            }
          },
        };

  const sharedHeader: LibraryScreenProps["headerActions"] = {
    recentLabel: messages.sheets.titles.recent,
    settingsLabel: messages.settings.title,
    onOpenRecent: () => sheets.openSheet({ kind: "recent" }),
    onOpenSettings: () => navigation.current?.navigate("Settings"),
  };

  return (
    <ThemeProvider theme={theme}>
      <SafeAreaProvider>
        <StatusBar
          barStyle={theme.dark ? "light-content" : "dark-content"}
        />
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
                        keyboardVisible ? null : (
                          <View
                            pointerEvents="box-none"
                            style={{
                              position: "absolute",
                              bottom: props.insets.bottom + 12,
                              left: props.insets.left + 16,
                              right: props.insets.right + 16,
                              height: 72,
                              alignItems: "center",
                            }}
                          >
                            <View
                              pointerEvents="box-none"
                              style={{
                                width: "100%",
                                maxWidth: 480,
                                backgroundColor: theme.colors.surface,
                                borderRadius: 22,
                                elevation: 6,
                                height: 72,
                              }}
                            >
                              <View style={{ marginRight: 112 }}>
                                <BottomTabBar
                                  {...props}
                                  insets={{
                                    top: 0,
                                    right: 0,
                                    bottom: 0,
                                    left: 0,
                                  }}
                                />
                              </View>
                              <FloatingButton
                                accessibilityLabel={messages.library.addQr}
                                testID="add-qr"
                                icon="Plus"
                                on={() => sheets.openSheet({ kind: "add" })}
                                right={10}
                                bottom={10}
                                size={52}
                              />
                            </View>
                          </View>
                        )
                      }
                      screenOptions={{
                        headerShown: false,
                        tabBarLabelPosition: "below-icon",
                        tabBarIconStyle: { width: 60, height: 32 },
                        tabBarItemStyle: { paddingVertical: 4 },
                        tabBarLabelStyle: {
                          fontWeight: "600",
                          fontSize: 12,
                          marginTop: 2,
                        },
                        tabBarStyle: {
                          backgroundColor: theme.colors.surface,
                          height: 72,
                          paddingHorizontal: 8,
                          paddingVertical: 4,
                          borderTopWidth: 0,
                          borderRadius: 22,
                          elevation: 0,
                        },
                        tabBarActiveTintColor: theme.colors.blue,
                        tabBarInactiveTintColor: theme.colors.secondary,
                      }}
                    >
                      <Tabs.Screen
                        name="Saved"
                        options={{
                          title: messages.tabs.saved,
                          tabBarIcon: ({ color, focused }) => (
                            <TabPill
                              name="Bookmark"
                              color={color}
                              focused={focused}
                            />
                          ),
                        }}
                      >
                        {() => (
                          <SavedTabScreen
                            messages={messages}
                            saved={saved}
                            sheets={sheets}
                            sharedHeader={sharedHeader}
                          />
                        )}
                      </Tabs.Screen>
                      <Tabs.Screen
                        name="Discover"
                        options={{
                          title: messages.tabs.discover,
                          tabBarIcon: ({ color, focused }) => (
                            <TabPill
                              name="Compass"
                              color={color}
                              focused={focused}
                            />
                          ),
                        }}
                      >
                        {() => (
                          <DiscoverTabScreen
                            messages={messages}
                            discover={discover}
                            sheets={sheets}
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
              key={sheets.presentation}
              message={status}
              sheet={sheets.sheet}
              nested={sheets.nested}
              onBack={sheets.back}
              closing={sheets.closing}
              onDismiss={sheets.onDismiss}
              openSheet={sheets.openSheet}
              onReviewQr={sheets.reviewQr}
              close={sheets.close}
              sort={{ recent: saved.recent, setRecent: saved.setRecent }}
              filters={filterConfig}
              tell={tell}
            />
            {sheets.sheet.kind === "closed" && <StatusNotice text={status} />}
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
  );

  const { openSheet, resumeStashes } = sheets;
  const { clearSearch } = saved;
  const handleOpenPayee = useCallback(
    (payeeId: string) => openSheet({ kind: "payee", payeeId }),
    [openSheet],
  );
  const handleItemAdded = useCallback(() => {
    clearSearch();
    navigation.current?.navigate("Main", { screen: "Saved" });
  }, [clearSearch, navigation]);

  return (
    <AppProvider
      adapters={adapters}
      tell={tell}
      onOpenPayee={handleOpenPayee}
      onResumeStashes={resumeStashes}
      onItemAdded={handleItemAdded}
    >
      <AppWorkspace
        navigation={navigation}
        messages={messages}
        sheets={sheets}
        saved={saved}
        discover={discover}
        message={message}
        tell={tell}
      />
    </AppProvider>
  );
}

export function App({ adapters }: { readonly adapters: AppAdapters }) {
  return (
    <LocalizationProvider isMalay={adapters.system.isMalay()}>
      <AppWithEngine adapters={adapters} />
    </LocalizationProvider>
  );
}
