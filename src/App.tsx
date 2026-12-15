import { useMemo, useEffect, useState } from "react";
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
import { Keyboard, StatusBar, View, useColorScheme } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { CopyProvider } from "./theme/copy";
import { createCopy } from "./theme/copyData";
import { darkTheme, lightTheme } from "./theme/tokens";
import { sedekahDirectory } from "./platform/directory";
import { PlatformProvider } from "./platform/qrPlatform";
import { createNativePlatform } from "./platform/nativePlatform";
import { tools } from "./platform/tools";
import { useLibrary, useStorage } from "./state/useLibrary";
import type { LibraryController } from "./state/useLibrary";
import { useDirectorySearch, useSavedSearch } from "./state/useSearch";
import { useSheet } from "./state/useSheet";
import { toEntityRow, toFavoriteTile } from "./ui/presenters/entry";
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
import { AppSheet } from "./ui/sheets/AppSheet";
import type { FilterSheetConfig } from "./ui/sheets/AppSheet";

type Routes = { Saved: undefined; Discover: undefined };
const Tabs = createBottomTabNavigator<Routes>();

type LibraryTabProps = {
  copy: ReturnType<typeof createCopy>;
  library: LibraryController;
  sheets: ReturnType<typeof useSheet>;
  sharedHeader: LibraryScreenProps["headerActions"];
};

function SavedTabScreen({
  copy,
  library,
  saved,
  sheets,
  sharedHeader,
}: LibraryTabProps & { saved: ReturnType<typeof useSavedSearch> }) {
  const savedEmpty = !saved.fav.length && !saved.others.length;
  return (
    <LibraryScreen
      brandTitle={copy.app.brand}
      scrollKey={saved.revision}
      bottomPadding={104}
      headerActions={sharedHeader}
      search={{
        placeholder: copy.library.searchSavedPlaceholder,
        onQueryChange: saved.setQuery,
        filtered: saved.filtered,
        activeFilterLabel: [saved.group, saved.tag].filter(Boolean).join(", "),
        onOpenFilters: () => sheets.openSheet({ kind: "filters", scope: "saved" }),
        onClearFilters: saved.clearFilters,
      }}
      favorites={{
        title: copy.library.favorites,
        items: saved.fav.map((entry) =>
          toFavoriteTile(entry, copy, (selected) => library.open(selected)),
        ),
      }}
      list={{
        heading:
          saved.query || saved.filtered
            ? copy.library.resultsHeading
            : copy.library.savedHeading,
        items: saved.others.map((entry) =>
          toEntityRow(entry, (selected) => library.open(selected)),
        ),
        showHeadingWhenEmpty: true,
        sort: {
          label: saved.recent
            ? copy.library.sortRecentlyUsed
            : copy.library.sortNewest,
          onPress: () => sheets.openSheet({ kind: "sort" }),
        },
      }}
      emptyState={
        savedEmpty
          ? {
              message: !library.saved.length
                ? copy.library.emptySaved
                : copy.library.noMatches,
              clearLabel:
                saved.query || saved.filtered ? copy.library.clearSearch : undefined,
              onClear:
                saved.query || saved.filtered ? saved.clearSearch : undefined,
            }
          : undefined
      }
    />
  );
}

function DiscoverTabScreen({
  copy,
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
      brandTitle={copy.app.brand}
      scrollKey={discover.revision}
      bottomPadding={104}
      headerActions={sharedHeader}
      banner={{
        title: copy.library.discoverTitle,
        subtitle: copy.library.discoverNotice,
      }}
      search={{
        placeholder: copy.library.searchDiscoverPlaceholder,
        onQueryChange: discover.setQuery,
        filtered: discover.filtered,
        activeFilterLabel: [discover.group, discover.tag]
          .filter(Boolean)
          .join(", "),
        onOpenFilters: () =>
          sheets.openSheet({ kind: "filters", scope: "discover" }),
        onClearFilters: discover.clearFilters,
        submitLabel: copy.library.searchButton,
        onSubmit: () => {
          void discover.lookup();
        },
      }}
      list={{
        heading:
          discover.query || discover.filtered
            ? copy.library.resultsHeading
            : copy.library.discoverHeading,
        items: discover.items.map((entry) =>
          toEntityRow(entry, (selected) => library.open(selected)),
        ),
        showHeadingWhenEmpty: true,
      }}
      emptyState={
        discoverEmpty
          ? {
              message: copy.library.noMatches,
              clearLabel:
                discover.query || discover.filtered
                  ? copy.library.clearSearch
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
  const tabs = useNavigationContainerRef<Routes>();
  const platform = useMemo(() => createNativePlatform(tools), []);
  const copy = useMemo(() => createCopy(platform.isMalay()), [platform]);
  const sheets = useSheet();
  const { message, tell } = useNotice();
  const storage = useStorage(platform, tell, copy);
  const saved = useSavedSearch(storage.db.saved);
  const discover = useDirectorySearch(
    sedekahDirectory,
    tell,
    copy.app.directoryUnavailable,
  );
  const library = useLibrary(platform, storage, sheets, tell, copy, () => {
    saved.clearSearch();
    tabs.current?.navigate("Saved");
  });

  const theme = useColorScheme() === "dark" ? darkTheme : lightTheme;
  const navigationTheme = theme.dark ? DarkTheme : DefaultTheme;
  const status = library.busy ? copy.app.working : message;
  const ios = platform.os === "ios";

  const activeFilterScope =
    sheets.sheet.kind === "filters" ? sheets.sheet.scope : "saved";
  const filterConfig: FilterSheetConfig =
    activeFilterScope === "discover"
      ? {
          ...discover,
          groups: copy.sheets.filters.discoverGroups,
          categoryHeading: copy.sheets.filters.stateHeading,
        }
      : {
          ...saved,
          groups: copy.sheets.filters.savedGroups,
          categoryHeading: copy.sheets.filters.categoryHeading,
        };

  const sharedHeader = {
    recentCount: library.queue.length,
    addLabel: ios ? copy.library.addQr : undefined,
    onAdd: ios ? () => sheets.openSheet({ kind: "add" }) : undefined,
    onOpenRecent: () => sheets.openSheet({ kind: "recent" }),
    onOpenSettings: () => sheets.openSheet({ kind: "settings" }),
  };

  return (
    <PlatformProvider value={platform}>
      <CopyProvider value={copy}>
        <ThemeContext.Provider value={theme}>
          <SafeAreaProvider>
            <StatusBar
              barStyle={theme.dark ? "light-content" : "dark-content"}
            />
            <View style={{ backgroundColor: theme.colors.paper, flex: 1 }}>
              <NavigationContainer ref={tabs} theme={navigationTheme}>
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
                          style={{ width: "100%", maxWidth: 480, height: 72 }}
                        >
                          <View style={{ marginRight: ios ? 0 : 80 }}>
                            <BottomTabBar
                              {...props}
                              insets={{ top: 0, right: 0, bottom: 0, left: 0 }}
                            />
                          </View>
                          {!ios && (
                            <FloatingButton
                              accessibilityLabel={copy.library.addQr}
                              icon="Plus"
                              on={() => sheets.openSheet({ kind: "add" })}
                              right={0}
                              bottom={4}
                              size={64}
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
                      borderRadius: 36,
                      elevation: 6,
                    },
                    tabBarActiveTintColor: theme.colors.blue,
                    tabBarInactiveTintColor: theme.colors.secondary,
                  }}
                >
                  <Tabs.Screen
                    name="Saved"
                    options={{
                      title: copy.tabs.saved,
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
                        copy={copy}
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
                      title: copy.tabs.discover,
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
                        copy={copy}
                        discover={discover}
                        library={library}
                        sheets={sheets}
                        sharedHeader={sharedHeader}
                      />
                    )}
                  </Tabs.Screen>
                </Tabs.Navigator>
              </NavigationContainer>
              <AppSheet
                key={sheets.presentation}
                message={status}
                sheet={sheets.sheet}
                closing={sheets.closing}
                onDismiss={sheets.onDismiss}
                openSheet={sheets.openSheet}
                close={sheets.close}
                library={library}
                sort={{ recent: saved.recent, setRecent: saved.setRecent }}
                filters={filterConfig}
                tell={tell}
              />
              {sheets.sheet.kind === "closed" && <StatusNotice text={status} />}
            </View>
          </SafeAreaProvider>
        </ThemeContext.Provider>
      </CopyProvider>
    </PlatformProvider>
  );
}
