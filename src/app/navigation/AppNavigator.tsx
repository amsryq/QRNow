import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { createNavigatorFactory, useNavigationBuilder } from "@react-navigation/core";
import type { DefaultNavigatorOptions, NavigatorScreenParams, ParamListBase, TypedNavigator, useNavigationContainerRef } from "@react-navigation/core";
import { TabActions, TabRouter } from "@react-navigation/routers";
import type { TabActionHelpers, TabNavigationState, TabRouterOptions } from "@react-navigation/routers";
import { NavigationContainer, createStackNavigator, defaultBackTransition } from "nitro-ui-navigation";
import type { TabNavigationProp } from "nitro-ui-navigation";
import { View, useColorScheme, useKeyboardInset, useSafeAreaInsets } from "nitro-ui-renderer";
import type { EdgeInsets } from "nitro-ui-renderer";
import { ExitBoundary, useApp } from "../AppProvider";
import type { DirectorySearchState } from "../../features/discover/useDirectorySearch";
import type { SavedSearchState } from "../../features/library/useSavedSearch";
import { isPayeePageSheet, sheetIdentity } from "./sheetState";
import type { SheetEntry } from "./sheetState";
import type { AppAdapters } from "../adapters";
import { dispatchBackPress, useHasBackHandler } from "../../native/bindings";
import { useMessages } from "../../i18n/Localization";
import { ThemeProvider } from "../../ui/theme/ThemeProvider";
import { darkTheme, lightTheme } from "../../ui/theme/tokens";
import { LibraryDock } from "../../features/library/LibraryDock";
import { ReducedMotion } from "../../ui/components/MotionPreference";
import { OverlayHost } from "../../ui/components/Overlay";
import { StatusNotice } from "../../ui/components/StatusNotice";
import { SettingsScreen } from "../../features/settings/SettingsScreen";
import type { LibraryScreenProps } from "../../features/library/LibraryScreen";
import { AppSheet } from "./AppSheet";
import { PayeePage } from "../../features/payees/PayeePage";
import { SharedPhotos } from "../../features/scan/SharedPhotos";
import { PickerHost } from "../../ui/pickers/PickerHost";
import type { ActivePickerRequest, PickerSettlement } from "../../ui/pickers/useInAppPickers";
import { SavedTabScreen } from "../../features/library/SavedTab";
import { DiscoverTabScreen } from "../../features/discover/DiscoverTab";

type TabRoutes = { Saved: undefined; Discover: undefined };
type RootRoutes = {
  Main: NavigatorScreenParams<TabRoutes> | undefined;
  Payee: undefined;
  Settings: undefined;
};

export type { RootRoutes };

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

function stillBackTransition() {
  return {};
}

export function AppNavigator({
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
