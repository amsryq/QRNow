import {
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";
import {
  GestureRecognizerState,
  LongPressGestureRecognizer,
  TapGestureRecognizer,
  View,
  processColor,
} from "nitro-ui-renderer";
import type { Animator, Corner, ViewRef } from "nitro-ui-renderer";
import { haptic, libraryStore } from "../../native/store";
import { spring, springs, timed, tween } from "../theme/motion";
import { shape, spacing, stateLayer } from "../theme/tokens";
import { ReducedMotion } from "./MotionPreference";
import { Label } from "./Label";
import { fillLayout } from "../theme/layout";
import { useColors } from "../theme/ThemeProvider";

type Tab = {
  readonly testID: string;
  readonly label: string;
  readonly onSelect: () => void;
};

export function ConnectedTabs({
  first,
  second,
  secondSelected,
  disabled = false,
}: {
  readonly first: Tab;
  readonly second?: Tab;
  readonly secondSelected: boolean;
  readonly disabled?: boolean;
}) {
  return (
    <View layout={{ flexDirection: "row", gap: spacing.xxs }}>
      <ConnectedTab
        {...first}
        disabled={disabled}
        selected={!secondSelected}
        outer={
          second
            ? ["topLeft", "bottomLeft"]
            : ["topLeft", "bottomLeft", "topRight", "bottomRight"]
        }
      />
      {second && (
        <ConnectedTab
          {...second}
          disabled={disabled}
          selected={secondSelected}
          outer={["topRight", "bottomRight"]}
        />
      )}
    </View>
  );
}

function ConnectedTab({
  testID,
  label,
  selected,
  disabled,
  outer,
  onSelect,
}: {
  readonly disabled: boolean;
  readonly selected: boolean;
  readonly outer: ReadonlyArray<Corner>;
} & Tab) {
  const colors = useColors();
  const reduced = useContext(ReducedMotion);
  const viewRef = useRef<ViewRef | null>(null);
  const fillRef = useRef<ViewRef>(null);
  const layerRef = useRef<ViewRef>(null);
  const radiusAnimRef = useRef<Animator | undefined>(undefined);
  const bgAnimRef = useRef<Animator | undefined>(undefined);
  const layerAnimRef = useRef<Animator | undefined>(undefined);
  const onSelectRef = useRef(onSelect);
  const selectedRef = useRef(selected);
  const holdingRef = useRef(false);
  const mountedRef = useRef(false);

  const bg = selected ? colors.primaryContainer : colors.surfaceContainerHigh;
  const fg = selected ? colors.onPrimaryContainer : colors.onSurfaceVariant;
  const targetRadius = selected ? 22 : shape.small;

  useLayoutEffect(() => {
    onSelectRef.current = () => {
      if (!disabled && !selected) {
        haptic("selection");
      }
      onSelect();
    };
    selectedRef.current = selected;
  });

  const attachRef = useCallback(
    (view: ViewRef | null) => {
      viewRef.current = view;
      if (view && typeof libraryStore.describeControl === "function") {
        libraryStore.describeControl(view, label, testID, !disabled, () =>
          onSelectRef.current(),
        );
      }
    },
    [disabled, label, testID],
  );

  // Drive cornerRadius and background color imperatively (like LibraryDock's
  // FAB) so React prop commits never snap the value before the spring starts.
  useLayoutEffect(() => {
    const view = viewRef.current;
    const fill = fillRef.current;
    const targetBg = processColor(bg);
    const initial = !mountedRef.current;
    mountedRef.current = true;
    radiusAnimRef.current?.stopAnimation(true);
    bgAnimRef.current?.stopAnimation(true);
    if (initial || reduced) {
      if (view) {
        view.cornerRadius = targetRadius;
        view.setScale(1, 1, 1);
      }
      if (fill) {
        fill.setBackgroundColor(targetBg);
      }
      return;
    }
    if (view) {
      radiusAnimRef.current = spring(view, springs.fastSpatial, false, () => {
        view.cornerRadius = targetRadius;
        view.setScale(1, 1, 1);
      });
    }
    if (fill) {
      bgAnimRef.current = spring(fill, springs.fastEffects, false, () => {
        fill.setBackgroundColor(targetBg);
      });
    }
  }, [bg, reduced, targetRadius]);

  const gestures = useMemo(() => {
    if (disabled) {
      return [];
    }
    const beginHold = () => {
      holdingRef.current = true;
      const view = viewRef.current;
      const layer = layerRef.current;
      layerAnimRef.current?.stopAnimation(true);
      if (reduced) {
        if (layer) {
          layer.opacity = stateLayer.pressed;
        }
        return;
      }
      if (layer) {
        layerAnimRef.current = spring(layer, springs.fastEffects, false, () => {
          layer.opacity = stateLayer.pressed;
        });
      }
      if (view) {
        const pressedRadius = selectedRef.current
          ? shape.medium
          : shape.extraSmall;
        radiusAnimRef.current?.stopAnimation(true);
        radiusAnimRef.current = spring(view, springs.fastSpatial, false, () => {
          view.setScale(0.97, 0.97, 1);
          view.cornerRadius = pressedRadius;
        });
      }
    };

    const endHold = () => {
      if (!holdingRef.current) {
        return;
      }
      holdingRef.current = false;
      const view = viewRef.current;
      const layer = layerRef.current;
      const restRadius = selectedRef.current ? 22 : shape.small;
      layerAnimRef.current?.stopAnimation(true);
      if (reduced) {
        if (layer) {
          layer.opacity = 0;
        }
        return;
      }
      if (layer) {
        layerAnimRef.current = tween(layer, timed.stateFade, false, () => {
          layer.opacity = 0;
        });
      }
      if (view) {
        radiusAnimRef.current?.stopAnimation(true);
        radiusAnimRef.current = spring(view, springs.fastSpatial, false, () => {
          view.setScale(1, 1, 1);
          view.cornerRadius = restRadius;
        });
      }
    };

    const tap = new TapGestureRecognizer();
    tap.onTap = () => {
      const wasHolding = holdingRef.current;
      holdingRef.current = false;
      const layer = layerRef.current;
      if (layer && !reduced) {
        layerAnimRef.current?.stopAnimation(true);
        layer.opacity = stateLayer.pressed;
        layerAnimRef.current = tween(layer, timed.stateFade, false, () => {
          layer.opacity = 0;
        });
      }
      const view = viewRef.current;
      if (view && !reduced && !wasHolding) {
        const pressedRadius = selectedRef.current
          ? shape.medium
          : shape.extraSmall;
        radiusAnimRef.current?.stopAnimation(true);
        view.setScale(0.97, 0.97, 1);
        view.cornerRadius = pressedRadius;
        if (selectedRef.current) {
          radiusAnimRef.current = spring(
            view,
            springs.fastSpatial,
            false,
            () => {
              view.setScale(1, 1, 1);
              view.cornerRadius = 22;
            },
          );
        }
      }
      onSelectRef.current();
    };

    const press = new LongPressGestureRecognizer();
    press.minimumPressDuration = 0.04;
    press.allowableMovement = 10;
    press.shouldRecognizeSimultaneouslyWith = () => true;
    press.onLongPress = (recognizer) => {
      if (recognizer.state === GestureRecognizerState.Began) {
        beginHold();
      } else if (
        recognizer.state === GestureRecognizerState.Ended ||
        recognizer.state === GestureRecognizerState.Cancelled
      ) {
        endHold();
      }
    };
    return [tap, press];
  }, [disabled, reduced]);

  return (
    <View
      ref={attachRef}
      gestureRecognizers={gestures}
      style={{ opacity: disabled ? 0.65 : 1 }}
      layout={{
        flex: 1,
        minHeight: 44,
        justifyContent: "center",
        alignItems: "center",
        paddingHorizontal: spacing.md,
        overflow: "hidden",
      }}
    >
      <View
        ref={fillRef}
        isUserInteractionEnabled={false}
        layout={fillLayout}
        style={{
          cornerRadius: 22,
          maskedCorners: [...outer],
        }}
      />
      <Label
        font={selected ? "labelLargeEmphasized" : "labelLarge"}
        color={fg}
        lines={1}
        align="center"
      >
        {label}
      </Label>
      <View
        ref={layerRef}
        isUserInteractionEnabled={false}
        layout={fillLayout}
        style={{
          background: fg,
          opacity: 0,
        }}
      />
    </View>
  );
}
