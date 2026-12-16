import { details } from "./domain/library";
import { useEffect, useMemo, useState } from "react";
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
import { Keyboard, StatusBar, View, useColorScheme } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { LocalizationProvider, useMessages } from "./theme/Localization";
import type { AppMessages } from "./theme/messages";
import i18n from "./theme/i18n";
import { darkTheme, lightTheme } from "./theme/tokens";
import { sedekahDirectory } from "./platform/directory";
import { PlatformProvider } from "./platform/qrPlatform";
import { createNativePlatform } from "./platform/nativePlatform";
import { tools } from "./platform/tools";
import { useLibrary, useStorage } from "./state/useLibrary";
import type { LibraryController } from "./state/useLibrary";
import { useDirectorySearch, useSavedSearch } from "./state/useSearch";
import { useSheet } from "./state/useSheet";
import {
  entryInitials,
  toEntityRow,
  toFavoriteTile,
} from "./ui/presenters/entry";
import {
  FloatingButton,
  Glyph,
  useColors,
} from "./ui/primitives/kit";
import { ThemeContext } from "./ui/primitives/kitSupport";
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

type LibraryTabProps = {
  messages: AppMessages;
  library: LibraryController;
  sheets: ReturnType<typeof useSheet>;
  sharedHeader: LibraryScreenProps["headerActions"];
};

function SavedTabScreen({
  messages,
  library,
  saved,
  sheets,
  sharedHeader,
}: LibraryTabProps & { saved: ReturnType<typeof useSavedSearch> }) {
  const savedEmpty = !saved.fav.length && !saved.others.length;
  const visibleIds = new Set(
    [...saved.fav, ...saved.others].map((entry) => entry.id),
  );
  const visibleEntries = library.saved.filter((entry) => visibleIds.has(entry.id));
  if (saved.recent) {
    visibleEntries.sort((left, right) => (right.used ?? 0) - (left.used ?? 0));
  }
  const entriesByPayee = new Map<string, typeof visibleEntries>();
  for (const entry of library.saved) {
    const payeeId = entry.payeeId ?? entry.id;
    const group = entriesByPayee.get(payeeId) ?? [];
    group.push(entry);
    entriesByPayee.set(payeeId, group);
  }
  const nameCounts = new Map<string, number>();
  for (const entry of library.saved) {
    nameCounts.set(entry.name, (nameCounts.get(entry.name) ?? 0) + 1);
  }
  const visiblePayees = new Set(visibleEntries.map((entry) => entry.payeeId ?? entry.id));
  const payeeRows = [...visiblePayees].map((payeeId) => {
    const entries = entriesByPayee.get(payeeId) ?? [];
    const payee = library.payees.find((item) => item.id === payeeId);
    const title =
      payee?.cachedName ??
      payee?.manualName ??
      entries[0]?.contact ??
      entries[0]?.name ??
      messages.library.payeesHeading;
    const single = entries.length === 1 ? entries[0] : undefined;
    if (single) {
      const row = toEntityRow(single, library.open);
      const { code, subtitle } = details(single);
      const duplicate = (nameCounts.get(single.name) ?? 0) > 1;
      return {
        ...row,
        title,
        subtitle: [
          single.name !== title && single.name,
          subtitle,
          duplicate && code && `QR #${code.raw.slice(-4)}`,
        ].filter(Boolean).join(" · "),
        avatarText: entryInitials(title),
        avatarIcon: row.avatarIcon,
      };
    }
    return {
      key: payeeId,
      testID: entries.length > 1 ? "multi-qr-payee" : undefined,
      title,
      subtitle: messages.library.qrCount(entries.length),
      avatarText: entryInitials(title),
      trailingIcon: "ChevronRight" as const,
      onPress: () => sheets.openSheet({ kind: "payee", payeeId }),
    };
  });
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
              onPress: () => sheets.openSheet({ kind: "stashes" }),
            }
          : undefined
      }
      search={{
        placeholder: messages.library.searchSavedPlaceholder,
        onQueryChange: saved.setQuery,
        filtered: saved.filtered,
        activeFilterLabel: [saved.group, saved.tag].filter(Boolean).join(", "),
        onOpenFilters: () => sheets.openSheet({ kind: "filters", scope: "saved" }),
        onClearFilters: saved.clearFilters,
      }}
      favorites={{
        title: messages.library.favorites,
        items: [...new Map(saved.fav.map((entry) => [entry.payeeId ?? entry.id, entry]))].map(
          ([payeeId, entry]) => {
            const count = entriesByPayee.get(payeeId)?.length ?? 1;
            const tile = toFavoriteTile(entry, messages, library.open);
            return count === 1 ? tile : {
              ...tile,
              key: payeeId,
              badge: messages.library.qrCount(count),
              onPress: () => sheets.openSheet({ kind: "payee", payeeId }),
            };
          },
        ),
      }}
      list={{
        heading:
          saved.query || saved.filtered
            ? messages.library.resultsHeading
            : messages.library.payeesHeading,
        items: payeeRows,
        sort: {
          label: saved.recent
            ? messages.library.sortRecentlyUsed
            : messages.library.sortNewest,
          onPress: () => sheets.openSheet({ kind: "sort" }),
        },
      }}
      emptyState={
        savedEmpty
          ? {
              message: !library.saved.length
                ? messages.library.emptySaved
                : messages.library.noMatches,
              clearLabel:
                saved.query || saved.filtered ? messages.library.clearSearch : undefined,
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
  library,
  sheets,
  sharedHeader,
}: LibraryTabProps & {
  discover: ReturnType<typeof useDirectorySearch>;
}) {
  const discoverEmpty = !discover.items.length && discover.searched;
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
        onQueryChange: discover.setQuery,
        filtered: discover.filtered,
        activeFilterLabel: [discover.group, discover.tag]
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
        items: discover.items.map((entry) =>
          toEntityRow(entry, (selected) => library.open(selected)),
        ),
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
  name: IconName;
  color: string;
  focused: boolean;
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

export function App() {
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
  const navigation = useNavigationContainerRef<RootRoutes>();
  const platform = useMemo(() => createNativePlatform(tools), []);
  const messages = useMessages();
  useEffect(() => {
    void i18n.changeLanguage(platform.isMalay() ? "ms" : "en");
  }, [platform]);
  const sheets = useSheet();
  const { message, tell } = useNotice();
  const storage = useStorage(platform, tell, messages);
  const saved = useSavedSearch(storage.db.saved);
  const discover = useDirectorySearch(
    sedekahDirectory,
    tell,
    messages.app.directoryUnavailable,
  );
  const library = useLibrary(platform, storage, sheets, tell, messages, () => {
    saved.clearSearch();
    navigation.current?.navigate("Main", { screen: "Saved" });
  });

  const theme = useColorScheme() === "dark" ? darkTheme : lightTheme;
  const navigationTheme = theme.dark ? DarkTheme : DefaultTheme;
  const status = library.busy ? messages.app.working : message;
  const ios = platform.os === "ios";

  const activeFilterScope =
    sheets.sheet.kind === "filters" ? sheets.sheet.scope : "saved";
  const filterConfig: FilterSheetConfig =
    activeFilterScope === "discover"
      ? {
          ...discover,
          groups: messages.sheets.filters.discoverGroups,
          categoryHeading: messages.sheets.filters.stateHeading,
        }
      : {
          ...saved,
          groups: messages.sheets.filters.savedGroups,

        };

  const sharedHeader = {
    addLabel: ios ? messages.library.addQr : undefined,
    onAdd: ios ? () => sheets.openSheet({ kind: "add" }) : undefined,
    onOpenRecent: () => sheets.openSheet({ kind: "recent" }),
    onOpenSettings: () => navigation.current?.navigate("Settings"),
  };

  return (
    <PlatformProvider value={platform}>
      <LocalizationProvider>
        <ThemeContext.Provider value={theme}>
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
                                <View style={{ marginRight: ios ? 0 : 112 }}>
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
                                {!ios && (
                                  <FloatingButton
                                    accessibilityLabel={messages.library.addQr}
                                    testID="add-qr"
                                    icon="Plus"
                                    on={() =>
                                      sheets.openSheet({ kind: "add" })
                                    }
                                    right={10}
                                    bottom={10}
                                    size={52}
                                  />
                                )}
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
                              library={library}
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
                              library={library}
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
                    {() => <SettingsScreen library={library} />}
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
                  close={sheets.close}
                  library={library}
                  sort={{ recent: saved.recent, setRecent: saved.setRecent }}
                  filters={filterConfig}
                  tell={tell}
                />
                {sheets.sheet.kind === "closed" && (
                  <StatusNotice text={status} />
                )}
              </BackGestureProvider>
            </View>
          </SafeAreaProvider>
        </ThemeContext.Provider>
      </LocalizationProvider>
    </PlatformProvider>
  );
}
