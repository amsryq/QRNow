import {
  BaseNavigationContainer as NavigationContainer,
  createNavigatorFactory,
  useNavigation,
  useNavigationBuilder,
  useRoute,
} from "@react-navigation/core";
import type {
  DefaultNavigatorOptions,
  ParamListBase,
  StackActionHelpers,
  StackNavigationState,
  StackRouterOptions,
} from "@react-navigation/core";
import { StackRouter } from "@react-navigation/routers";
import type { StackNavigationOptions } from "nitro-ui-navigation";
import { View } from "./renderer";

export { NavigationContainer, useNavigation, useRoute };

export enum AndroidBackSwipeEdge {
  Left = 0,
  Right = 1,
}

export const defaultBackTransition = () => ({});
export const zoomBackTransition = () => ({});

type StackEventMap = Record<string, { data?: unknown; canPreventDefault?: boolean }>;

type StackNavigatorProps = DefaultNavigatorOptions<
  ParamListBase,
  string | undefined,
  StackNavigationState<ParamListBase>,
  StackNavigationOptions,
  StackEventMap,
  unknown
> &
  StackRouterOptions;

function StackNavigator(props: StackNavigatorProps) {
  const { state, descriptors, render } = useNavigationBuilder<
    StackNavigationState<ParamListBase>,
    StackRouterOptions,
    StackActionHelpers<ParamListBase>,
    StackNavigationOptions,
    StackEventMap
  >(StackRouter, props);

  const route = state.routes[state.index];
  if (!route) {
    return render(null);
  }
  const descriptor = descriptors[route.key];
  return render(
    <View layout={{ flex: 1 }}>
      {descriptor?.render()}
    </View>,
  );
}

export const createStackNavigator = createNavigatorFactory(StackNavigator);
