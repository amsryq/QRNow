import { useMemo, useRef } from "react";
import type { ComponentRef } from "react";
import {
  createBottomTabNavigator,
  NavigationContainer,
} from "nitro-ui-navigation";
import { View, useColorScheme } from "nitro-ui-renderer";
import { createCopy, CopyProvider } from "./theme/copy";
import { darkTheme, lightTheme } from "./theme/tokens";
import { icons } from "./theme/icons";
import { sedekahDirectory } from "./platform/directory";
import { createNativePlatform, PlatformProvider } from "./platform/qrPlatform";
import { tools } from "./platform/tools";
import { useLibrary, useStorage } from "./state/useLibrary";
import { useDirectorySearch, useSavedSearch } from "./state/useSearch";
import { useSheet } from "./state/useSheet";
import { toEntityRow, toFavoriteTile } from "./ui/presenters/entry";
import { ThemeContext } from "./ui/primitives/kit";
import { StatusNotice, useNotice } from "./ui/primitives/StatusNotice";
import { LibraryScreen } from "./ui/screens/LibraryScreen";
import { AppSheet } from "./ui/sheets/AppSheet";
import type { FilterSheetConfig } from "./ui/sheets/AppSheet";

type Routes = { Saved: undefined; Discover: undefined };
const Tabs = createBottomTabNavigator<Routes>();

export function App() {
  const tabs = useRef<ComponentRef<typeof NavigationContainer>>(null);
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
  const ios = platform.os === "ios";
  const android = platform.os === "android";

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

  const floatingAdd = android
    ? { onPress: () => sheets.openSheet({ kind: "add" }) }
    : undefined;

  const savedEmpty = !saved.fav.length && !saved.others.length;
  const discoverEmpty = !discover.items.length && discover.searched;

  return (
    <PlatformProvider value={platform}>
      <CopyProvider value={copy}>
        <ThemeContext.Provider value={theme}>
          <View style={{ background: theme.colors.paper }} layout={{ flex: 1 }}>
            <NavigationContainer ref={tabs}>
              <Tabs.Navigator initialRouteName="Saved">
                <Tabs.Screen
                  name="Saved"
                  options={{
                    tabBarIcon: ios ? { sfSymbol: "bookmark" } : icons.Bookmark,
                  }}
                >
                  {() => (
                    <LibraryScreen
                      brandTitle={copy.app.brand}
                      scrollKey={saved.revision}
                      bottomPadding={android ? 116 : 26}
                      headerActions={sharedHeader}
                      floatingAdd={floatingAdd}
                      search={{
                        placeholder: copy.library.searchSavedPlaceholder,
                        onQueryChange: saved.setQuery,
                        filtered: saved.filtered,
                        activeFilterLabel: [saved.group, saved.tag]
                          .filter(Boolean)
                          .join(", "),
                        onOpenFilters: () =>
                          sheets.openSheet({ kind: "filters", scope: "saved" }),
                        onClearFilters: saved.clearFilters,
                      }}
                      favorites={{
                        title: copy.library.favorites,
                        items: saved.fav.map((entry) =>
                          toFavoriteTile(entry, copy, (selected) =>
                            library.open(selected),
                          ),
                        ),
                      }}
                      list={{
                        heading:
                          saved.query || saved.filtered
                            ? copy.library.resultsHeading
                            : copy.library.savedHeading,
                        items: saved.others.map((entry) =>
                          toEntityRow(entry, (selected) =>
                            library.open(selected),
                          ),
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
                                saved.query || saved.filtered
                                  ? copy.library.clearSearch
                                  : undefined,
                              onClear:
                                saved.query || saved.filtered
                                  ? saved.clearSearch
                                  : undefined,
                            }
                          : undefined
                      }
                    />
                  )}
                </Tabs.Screen>
                <Tabs.Screen
                  name="Discover"
                  options={{
                    tabBarIcon: ios ? { sfSymbol: "safari" } : icons.Compass,
                  }}
                >
                  {() => (
                    <LibraryScreen
                      brandTitle={copy.app.brand}
                      scrollKey={discover.revision}
                      bottomPadding={android ? 116 : 26}
                      headerActions={sharedHeader}
                      floatingAdd={floatingAdd}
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
                          sheets.openSheet({
                            kind: "filters",
                            scope: "discover",
                          }),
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
                          toEntityRow(entry, (selected) =>
                            library.open(selected),
                          ),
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
                  )}
                </Tabs.Screen>
              </Tabs.Navigator>
            </NavigationContainer>
            <AppSheet
              sheet={sheets.sheet}
              closing={sheets.closing}
              openSheet={sheets.openSheet}
              close={sheets.close}
              library={library}
              sort={{ recent: saved.recent, setRecent: saved.setRecent }}
              filters={filterConfig}
              tell={tell}
            />
            <StatusNotice text={library.busy ? copy.app.working : message} />
          </View>
        </ThemeContext.Provider>
      </CopyProvider>
    </PlatformProvider>
  );
}
