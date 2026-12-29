import { useCallback, useContext, useLayoutEffect, useMemo, useRef } from "react";
import type { ReactNode } from "react";
import { GestureRecognizerState, LongPressGestureRecognizer, TapGestureRecognizer, View } from "nitro-ui-renderer";
import type { Animator, StyleProps, ViewRef } from "nitro-ui-renderer";
import { libraryStore } from "../../native/store";
import { spring, springs, timed, tween } from "../theme/motion";
import { useColors } from "../theme/ThemeProvider";
import { shape, stateLayer } from "../theme/tokens";
import { fillLayout } from "../theme/layout";
import type { LayoutProps } from "../theme/layout";
import { ReducedMotion } from "./MotionPreference";

export type PressAnchor = {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly touchX?: number;
  readonly touchY?: number;
};
export function useControl(
  label: string,
  id: string,
  on: (() => void) | undefined,
  nodeRef: { current: ViewRef | null },
) {
  const action = useRef(on);
  useLayoutEffect(() => {
    action.current = on;
  });
  const enabled = Boolean(on);
  return useCallback(
    (view: ViewRef | null) => {
      nodeRef.current = view;
      if (
        view &&
        (label || id) &&
        typeof libraryStore.describeControl === "function"
      ) {
        libraryStore.describeControl(view, label, id, enabled, () =>
          action.current?.(),
        );
      }
    },
    [label, id, enabled, nodeRef],
  );
}

function resolvePressAnchor(
  recognizer: LongPressGestureRecognizer,
  view: ViewRef,
): PressAnchor {
  const frame = view.getFrameInWindow();
  const point =
    typeof recognizer.location === "function"
      ? recognizer.location(view)
      : undefined;
  const hasPoint =
    point !== undefined &&
    Number.isFinite(point.x) &&
    Number.isFinite(point.y) &&
    (point.x !== 0 || point.y !== 0 || frame.width === 0);
  const touchX = hasPoint
    ? Math.max(frame.x, Math.min(frame.x + frame.width, frame.x + point.x))
    : frame.x + frame.width / 2;
  const touchY = hasPoint
    ? Math.max(frame.y, Math.min(frame.y + frame.height, frame.y + point.y))
    : frame.y + frame.height / 2;
  return {
    x: frame.x,
    y: frame.y,
    width: frame.width,
    height: frame.height,
    touchX,
    touchY,
  };
}

export function Tap({
  on,
  onLongPress,
  feedback,
  stateLayerColor,
  active = false,
  label = "",
  testID = "",
  disabled,
  layout,
  style,
  children,
}: {
  on?: () => void;
  onLongPress?: (anchor: PressAnchor) => void;
  feedback?: "row" | "tile" | "pill" | "button";
  stateLayerColor?: string;
  active?: boolean;
  label?: string;
  testID?: string;
  disabled?: boolean;
  layout?: LayoutProps;
  style?: StyleProps;
  children?: ReactNode;
}) {
  const c = useColors();
  const reduced = useContext(ReducedMotion);
  const onRef = useRef(on);
  const longPressRef = useRef(onLongPress);
  const styleRef = useRef(style);
  const activeRef = useRef(active);
  const viewRef = useRef<ViewRef | null>(null);
  const layerRef = useRef<ViewRef>(null);
  const holdingRef = useRef(false);
  const animRef = useRef<Animator | undefined>(undefined);
  const layerAnimRef = useRef<Animator | undefined>(undefined);
  const pressOriginRef = useRef<{ x: number; y: number } | undefined>(
    undefined,
  );
  useLayoutEffect(() => {
    onRef.current = on;
    longPressRef.current = onLongPress;
    styleRef.current = style;
    activeRef.current = active;
  });

  const interactive = !disabled && Boolean(on);
  const hasLongPress = !disabled && Boolean(onLongPress);
  const showLayer = Boolean(feedback) && (interactive || hasLongPress);
  const control = useControl(label, testID, disabled ? undefined : on, viewRef);

  useLayoutEffect(() => {
    const layer = layerRef.current;
    if (!layer || !showLayer) {
      return;
    }
    const targetOpacity = active ? stateLayer.dragged : 0;
    layerAnimRef.current?.stopAnimation(true);
    if (reduced) {
      layer.opacity = targetOpacity;
      return;
    }
    layerAnimRef.current = tween(layer, timed.stateFade, false, () => {
      layer.opacity = targetOpacity;
    });
  }, [active, reduced, showLayer]);

  const gestures = useMemo(() => {
    const holdScaleFor = () => {
      if (hasLongPress) {
        return 0.975;
      }
      if (feedback === "tile") {
        return 0.96;
      }
      if (feedback === "pill" || feedback === "button") {
        return 0.95;
      }
      return 0.98;
    };

    const morphsRadius = feedback === "tile" || feedback === "row";

    const pressedRadiusFor = (rest: number | undefined) => {
      if (!morphsRadius || rest === undefined) {
        return undefined;
      }
      if (feedback === "tile") {
        return Math.max(shape.medium, rest - 6);
      }
      // Detach grouped inner rows (4dp) to full 16dp when scaled so corners
      // stay cleanly rounded inside ListGroup; keep 16dp single rows at 16dp.
      return Math.max(rest, shape.large);
    };

    const beginHold = (recognizer: LongPressGestureRecognizer) => {
      holdingRef.current = true;
      const view = viewRef.current;
      const layer = layerRef.current;
      if (view && typeof recognizer.location === "function") {
        pressOriginRef.current = recognizer.location(view);
      } else {
        pressOriginRef.current = undefined;
      }
      const targetOpacity = hasLongPress
        ? stateLayer.dragged
        : stateLayer.pressed;
      layerAnimRef.current?.stopAnimation(true);
      if (reduced) {
        if (layer) {
          layer.opacity = targetOpacity;
        }
        return;
      }
      if (layer) {
        layerAnimRef.current = spring(layer, springs.fastEffects, false, () => {
          layer.opacity = targetOpacity;
        });
      }
      if (!view || !feedback) {
        return;
      }
      const nextScale = holdScaleFor();
      const nextRadius = pressedRadiusFor(styleRef.current?.cornerRadius);
      animRef.current?.stopAnimation(true);
      animRef.current = spring(view, springs.fastSpatial, false, () => {
        view.setScale(nextScale, nextScale, 1);
        if (nextRadius !== undefined) {
          view.cornerRadius = nextRadius;
        }
      });
    };

    const endHold = (keepHighlight: boolean) => {
      if (!holdingRef.current) {
        return;
      }
      holdingRef.current = false;
      pressOriginRef.current = undefined;
      const view = viewRef.current;
      const layer = layerRef.current;
      const targetOpacity =
        keepHighlight || activeRef.current ? stateLayer.dragged : 0;
      const restRadius = styleRef.current?.cornerRadius;
      layerAnimRef.current?.stopAnimation(true);
      if (reduced) {
        if (layer) {
          layer.opacity = targetOpacity;
        }
        return;
      }
      if (layer) {
        layerAnimRef.current = tween(layer, timed.stateFade, false, () => {
          layer.opacity = targetOpacity;
        });
      }
      if (view && feedback) {
        animRef.current?.stopAnimation(true);
        animRef.current = spring(view, springs.fastSpatial, false, () => {
          view.setScale(1, 1, 1);
          if (morphsRadius && restRadius !== undefined) {
            view.cornerRadius = restRadius;
          }
        });
      }
    };

    const animateTap = () => {
      const wasHolding = holdingRef.current;
      endHold(false);
      const view = viewRef.current;
      if (reduced || !feedback || !view || wasHolding) {
        return;
      }
      const layer = layerRef.current;
      if (layer) {
        layerAnimRef.current?.stopAnimation(true);
        layer.opacity = stateLayer.pressed;
        layerAnimRef.current = tween(layer, timed.stateFade, false, () => {
          layer.opacity = 0;
        });
      }
      const nextScale = holdScaleFor();
      const restRadius = styleRef.current?.cornerRadius;
      const nextRadius = pressedRadiusFor(restRadius);
      animRef.current?.stopAnimation(true);
      view.setScale(nextScale, nextScale, 1);
      if (nextRadius !== undefined) {
        view.cornerRadius = nextRadius;
      }
      animRef.current = spring(view, springs.fastSpatial, false, () => {
        view.setScale(1, 1, 1);
        if (morphsRadius && restRadius !== undefined) {
          view.cornerRadius = restRadius;
        }
      });
    };

    const handleLongPress = (recognizer: LongPressGestureRecognizer) => {
      if (recognizer.state !== GestureRecognizerState.Began) {
        return;
      }
      endHold(true);
      const view = viewRef.current;
      if (view) {
        const layer = layerRef.current;
        if (layer) {
          layerAnimRef.current?.stopAnimation(true);
          layer.opacity = stateLayer.dragged;
        }
        longPressRef.current?.(resolvePressAnchor(recognizer, view));
      }
    };

    const makeTap = () => {
      const tap = new TapGestureRecognizer();
      tap.onTap = () => {
        animateTap();
        onRef.current?.();
      };
      return tap;
    };

    const makeLongPress = () => {
      const longPress = new LongPressGestureRecognizer();
      longPress.minimumPressDuration = 0.45;
      longPress.onLongPress = (recognizer) => {
        handleLongPress(recognizer);
      };
      return longPress;
    };

    const makeHold = () => {
      // 40ms threshold avoids accessibility onClick hijack (which triggers at 0)
      // and quick scroll-start flashes while giving immediate hold feedback.
      const press = new LongPressGestureRecognizer();
      press.minimumPressDuration = 0.04;
      press.allowableMovement = 10;
      press.shouldRecognizeSimultaneouslyWith = () => true;
      press.onLongPress = (recognizer) => {
        if (recognizer.state === GestureRecognizerState.Began) {
          beginHold(recognizer);
        } else if (
          recognizer.state === GestureRecognizerState.Changed &&
          holdingRef.current &&
          pressOriginRef.current &&
          viewRef.current &&
          typeof recognizer.location === "function"
        ) {
          const pt = recognizer.location(viewRef.current);
          const dx = pt.x - pressOriginRef.current.x;
          const dy = pt.y - pressOriginRef.current.y;
          if (dx * dx + dy * dy > 144) {
            endHold(false);
          }
        } else if (
          recognizer.state === GestureRecognizerState.Ended ||
          recognizer.state === GestureRecognizerState.Cancelled
        ) {
          endHold(false);
        }
      };
      return press;
    };

    if (interactive && hasLongPress) {
      const tap = makeTap();
      const longPress = makeLongPress();
      return showLayer ? [tap, longPress, makeHold()] : [tap, longPress];
    }
    if (interactive) {
      const tap = makeTap();
      return showLayer ? [tap, makeHold()] : [tap];
    }
    if (hasLongPress) {
      const longPress = makeLongPress();
      return showLayer ? [longPress, makeHold()] : [longPress];
    }
    return [];
  }, [interactive, hasLongPress, feedback, reduced, showLayer]);

  return (
    <View
      ref={control}
      layout={showLayer ? { overflow: "hidden", ...layout } : layout}
      style={style}
      gestureRecognizers={gestures}
    >
      {children}
      {showLayer && (
        <View
          ref={layerRef}
          isUserInteractionEnabled={false}
          layout={fillLayout}
          style={{
            background: stateLayerColor ?? c.onSurface,
            opacity: 0,
          }}
        />
      )}
    </View>
  );
}
