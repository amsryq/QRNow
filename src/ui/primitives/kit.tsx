import {
  Children,
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";
import type { ReactNode } from "react";
import {
  GestureRecognizerState,
  Image,
  LongPressGestureRecognizer,
  TapGestureRecognizer,
  Text,
  View,
  processColor,
} from "nitro-ui-renderer";
import type {
  Animator,
  FontWeight,
  SharedViewProps,
  StyleProps,
  ViewProps,
  ViewRef,
} from "nitro-ui-renderer";
import { libraryStore } from "../../host/store";
import { avatarFor } from "../../theme/avatars";
import { icons } from "../../theme/icons";
import { spring, springs, timed, tween } from "../../theme/motion";
import { useColors, useTheme } from "../../theme/ThemeProvider";
import { shape, space, spacing, stateLayer, type } from "../../theme/tokens";
import type { PaletteColors } from "../../theme/tokens";
import { ProgressRing } from "./ProgressRing";
import { ReducedMotion } from "./MotionPreference";

export { useColors, useTheme };

export type LayoutProps = NonNullable<ViewProps["layout"]>;

export const HAIRLINE = 0.5;

export const fillLayout: LayoutProps = {
  position: "absolute",
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
};

export const row: LayoutProps = {
  flexDirection: "row",
  alignItems: "center",
  gap: 10,
};

export type IconName = keyof typeof icons;

export type PressAnchor = {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly touchX?: number;
  readonly touchY?: number;
};

export function Glyph({
  name,
  size = 21,
  color,
}: {
  name: IconName;
  size?: number;
  color?: string;
}) {
  const c = useColors();
  const Icon = icons[name];
  const tint = color ?? c.onSurfaceVariant;
  return <Icon width={size} height={size} color={tint} stroke={tint} />;
}

export function Label({
  children,
  font = "copy",
  muted,
  color,
  grow,
  lines,
  weight,
  size,
  lineHeight,
  align,
  layout,
  style,
}: {
  children: string;
  font?: keyof typeof type;
  muted?: boolean;
  color?: string;
  grow?: boolean;
  lines?: number;
  weight?: FontWeight;
  size?: number;
  lineHeight?: number;
  align?: "start" | "center" | "end" | "justify";
  layout?: LayoutProps;
  style?: SharedViewProps["style"];
}) {
  const c = useColors();
  const preset = type[font];
  return (
    <Text
      numberOfLines={lines}
      ellipsizeMode="tail"
      fontSize={size ?? preset.fontSize}
      lineHeight={lineHeight ?? preset.lineHeight}
      fontWeight={weight ?? preset.fontWeight}
      color={color ?? (muted ? c.onSurfaceVariant : c.onSurface)}
      textAlign={align}
      layout={{
        flexShrink: 1,
        ...(grow ? { flex: 1 } : undefined),
        ...layout,
      }}
      style={style}
    >
      {children}
    </Text>
  );
}

function useControl(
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

export function Spinner({
  color,
  size = "small",
  layout,
}: {
  color?: string;
  size?: "small" | "large";
  layout?: LayoutProps;
}) {
  const c = useColors();
  const dimension = size === "large" ? 36 : 20;
  const reduced = useContext(ReducedMotion);
  return (
    <View
      layout={{ alignItems: "center", justifyContent: "center", ...layout }}
    >
      <ProgressRing
        layout={{ width: dimension, height: dimension }}
        diameter={dimension}
        tint={color ?? c.primary}
        reduced={reduced}
      />
    </View>
  );
}

function NameAvatar({ name, size }: { name: string; size: number }) {
  const avatar = useMemo(() => avatarFor(name), [name]);
  const inset = Math.round(size * 0.12);
  const imageSize = size - 2 * inset;
  const layer = {
    position: "absolute" as const,
    top: inset,
    left: inset,
    width: imageSize,
    height: imageSize,
  };
  return (
    <View
      layout={{ width: size, height: size }}
      style={{ rotate: avatar.rotate }}
    >
      <Image
        image={avatar.body.load()}
        resizeMode="contain"
        layout={layer}
        style={{ tintColor: avatar.color }}
      />
      <Image image={avatar.eyes.load()} resizeMode="contain" layout={layer} />
    </View>
  );
}

export function Avatar({
  icon,
  name,
  size = 44,
  radius = 22,
  iconSize = 21,
  background,
  color,
}: {
  icon?: IconName;
  name?: string;
  size?: number;
  radius?: number;
  iconSize?: number;
  background?: string;
  color?: string;
}) {
  const c = useColors();
  if (!icon && name !== undefined) {
    return <NameAvatar name={name} size={size} />;
  }
  return (
    <View
      layout={{
        width: size,
        height: size,
        alignItems: "center",
        justifyContent: "center",
      }}
      style={{
        cornerRadius: radius,
        background: background ?? c.primaryContainer,
      }}
    >
      {icon && (
        <Glyph
          name={icon}
          size={iconSize}
          color={color ?? c.onPrimaryContainer}
        />
      )}
    </View>
  );
}

const Grouped = createContext<{ grouped: boolean; single: boolean }>({
  grouped: false,
  single: false,
});

export function ListGroup({ children }: { children: ReactNode }) {
  const count = Children.toArray(children).length;
  const value = useMemo(() => ({ grouped: true, single: count <= 1 }), [count]);
  return (
    <Grouped.Provider value={value}>
      <View
        layout={{
          overflow: "hidden",
          marginVertical: 2,
          gap: space.seam,
        }}
        style={{
          cornerRadius: space.corner,
        }}
      >
        {children}
      </View>
    </Grouped.Provider>
  );
}

export type ButtonVariant =
  "primary" | "secondary" | "tonal" | "danger" | "ghost";

export type ButtonProps = {
  label: string;
  eyebrow?: string;
  accessibilityLabel?: string;
  testID?: string;
  icon?: IconName;
  variant?: ButtonVariant;
  on: () => void;
  segment?: "start" | "middle" | "end";
  iconOnly?: boolean;
  innerRadius?: number;
  lines?: number;
  grow?: boolean;
  minHeight?: number;
  disabled?: boolean;
};

export function Button({
  label,
  eyebrow,
  accessibilityLabel,
  testID = "",
  icon,
  variant = "primary",
  on,
  segment,
  iconOnly,
  innerRadius,
  lines,
  grow,
  minHeight: customMinHeight,
  disabled,
}: ButtonProps) {
  const viewRef = useRef<ViewRef | null>(null);
  const controlLabel =
    accessibilityLabel ?? (eyebrow ? `${eyebrow} ${label}` : label);
  const control = useControl(
    controlLabel,
    testID,
    disabled ? undefined : on,
    viewRef,
  );
  const c = useColors();
  const reduced = useContext(ReducedMotion);
  const onRef = useRef(on);
  const layerRef = useRef<ViewRef>(null);
  useLayoutEffect(() => {
    onRef.current = on;
  });

  const height = customMinHeight ?? (segment || iconOnly ? 48 : 52);
  const pillRadius = Math.round(height / 2);
  const restRadius = segment
    ? (innerRadius ?? (iconOnly ? shape.small : shape.extraSmall))
    : pillRadius;
  const holdingRef = useRef(false);
  const animRef = useRef<Animator | undefined>(undefined);
  const layerAnimRef = useRef<Animator | undefined>(undefined);

  const gestures = useMemo(() => {
    if (disabled) {
      return [];
    }
    const pressScale = iconOnly ? 0.94 : 0.97;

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
        animRef.current?.stopAnimation(true);
        animRef.current = spring(view, springs.fastSpatial, false, () => {
          view.setScale(pressScale, pressScale, 1);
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
        animRef.current?.stopAnimation(true);
        animRef.current = spring(view, springs.fastSpatial, false, () => {
          view.setScale(1, 1, 1);
        });
      }
    };

    const tap = new TapGestureRecognizer();
    tap.onTap = () => {
      const wasHolding = holdingRef.current;
      endHold();
      const view = viewRef.current;
      if (!reduced && view && !wasHolding) {
        const layer = layerRef.current;
        if (layer) {
          layerAnimRef.current?.stopAnimation(true);
          layer.opacity = stateLayer.pressed;
          layerAnimRef.current = tween(layer, timed.stateFade, false, () => {
            layer.opacity = 0;
          });
        }
        animRef.current?.stopAnimation(true);
        view.setScale(pressScale, pressScale, 1);
        animRef.current = spring(view, springs.fastSpatial, false, () => {
          view.setScale(1, 1, 1);
        });
      }
      onRef.current();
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
  }, [disabled, iconOnly, reduced]);

  const background = {
    primary: c.primary,
    secondary: c.secondaryContainer,
    tonal: c.surfaceContainerHigh,
    danger: c.error,
    ghost: undefined,
  }[variant];
  const color = {
    primary: c.onPrimary,
    secondary: c.onSecondaryContainer,
    tonal: c.onSurfaceVariant,
    danger: c.onError,
    ghost: iconOnly ? c.onSurfaceVariant : c.primary,
  }[variant];

  const outerCorners =
    segment === "start"
      ? (["topLeft", "bottomLeft"] as const)
      : segment === "end"
        ? (["topRight", "bottomRight"] as const)
        : ([] as const);

  const iconOffset =
    iconOnly && segment === "start"
      ? { paddingLeft: 2 }
      : iconOnly && segment === "end"
        ? { paddingRight: 2 }
        : undefined;

  return (
    <View
      ref={control}
      gestureRecognizers={gestures}
      layout={{
        ...row,
        justifyContent: eyebrow ? "flex-start" : "center",
        gap: spacing.sm,
        minHeight: height,
        overflow: "hidden",
        ...(grow ? { flex: 1, minWidth: 0 } : undefined),
        width: iconOnly ? (segment ? 52 : 48) : undefined,
        minWidth: segment && !iconOnly && !grow ? 108 : undefined,
        paddingHorizontal: iconOnly ? 0 : segment ? spacing.lg : spacing.xl,
        paddingVertical: iconOnly ? 0 : eyebrow ? 6 : segment ? spacing.sm : spacing.md,
        ...iconOffset,
        ...(segment === "start" && !iconOnly
          ? { paddingLeft: eyebrow ? 18 : 20, paddingRight: eyebrow ? 12 : 14 }
          : undefined),
        ...(segment === "end" && !iconOnly
          ? { paddingLeft: 14, paddingRight: 20 }
          : undefined),
      }}
      style={{
        cornerRadius: restRadius,
        background: segment ? undefined : background,
        opacity: disabled ? 0.65 : 1,
      }}
    >
      {segment && (
        <View
          isUserInteractionEnabled={false}
          layout={fillLayout}
          style={{
            background,
            cornerRadius: pillRadius,
            maskedCorners: [...outerCorners],
          }}
        />
      )}
      <View
        ref={layerRef}
        isUserInteractionEnabled={false}
        layout={fillLayout}
        style={{
          background: color,
          opacity: 0,
          cornerRadius: segment ? pillRadius : undefined,
          maskedCorners: segment ? [...outerCorners] : undefined,
        }}
      />
      {icon && <Glyph name={icon} size={20} color={color} />}
      {!iconOnly &&
        (eyebrow ? (
          <View
            layout={{
              flex: 1,
              minWidth: 0,
              justifyContent: "center",
            }}
          >
            <Label
              font="labelSmall"
              size={11}
              lineHeight={13}
              color={color}
              lines={1}
              style={{ opacity: 0.84 }}
            >
              {eyebrow}
            </Label>
            <Label
              font="labelLargeEmphasized"
              size={13.5}
              lineHeight={17}
              color={color}
              lines={1}
            >
              {label}
            </Label>
          </View>
        ) : (
          <Label
            font="labelLargeEmphasized"
            size={segment ? 14 : 15}
            color={color}
            align="center"
            lines={lines}
            layout={
              segment && !grow
                ? { flexShrink: 0, paddingHorizontal: 2 }
                : undefined
            }
          >
            {label}
          </Label>
        ))}
    </View>
  );
}

export function IconButton(
  props: Omit<ButtonProps, "iconOnly"> & { icon: IconName },
) {
  return <Button variant="ghost" {...props} iconOnly />;
}

export type ConnectedIconAction = {
  readonly icon: IconName;
  readonly label: string;
  readonly testID?: string;
  readonly on: () => void;
};

/** M3 Expressive connected icon button group (pill outer corners, 8dp inner corners, 2dp seam). */
export function IconButtonGroup({
  items,
  variant = "tonal",
}: {
  readonly items: ReadonlyArray<ConnectedIconAction>;
  readonly variant?: "tonal" | "secondary" | "primary";
}) {
  return (
    <View
      layout={{
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.xxs,
      }}
    >
      {items.map((item, index) => {
        const segment =
          items.length <= 1
            ? undefined
            : index === 0
              ? "start"
              : index === items.length - 1
                ? "end"
                : "middle";
        return (
          <IconButton
            key={item.testID ?? item.label}
            variant={variant}
            segment={segment}
            innerRadius={shape.small}
            icon={item.icon}
            label={item.label}
            testID={item.testID}
            on={item.on}
          />
        );
      })}
    </View>
  );
}

export type ListRowVariant = "row" | "destructive" | "accent";

function ToggleSwitch({ value }: { value: boolean }) {
  const c = useColors();
  const reduced = useContext(ReducedMotion);
  const trackRef = useRef<ViewRef>(null);
  const thumbRef = useRef<ViewRef>(null);
  const mountedRef = useRef<boolean | null>(null);

  useLayoutEffect(() => {
    const track = trackRef.current;
    const thumb = thumbRef.current;
    const previous = mountedRef.current;
    mountedRef.current = value;
    const immediate = previous === null || previous === value || reduced;
    const targetX = value ? 20 : 0;
    const targetScale = value ? 1 : 0.72;
    const trackBg = processColor(value ? c.primary : c.surfaceContainerHighest);
    const borderCol = processColor(value ? c.primary : c.outline);
    const thumbBg = processColor(value ? c.onPrimary : c.outline);

    const setBorder = (target: ViewRef) => {
      if (typeof target.setBorderColor === "function") {
        target.setBorderColor(borderCol);
      }
    };

    if (track) {
      if (immediate) {
        track.setBackgroundColor(trackBg);
        setBorder(track);
      } else {
        spring(track, springs.fastEffects, false, () => {
          track.setBackgroundColor(trackBg);
          setBorder(track);
        });
      }
    }
    if (thumb) {
      if (immediate) {
        thumb.setTranslation(targetX, 0, 0);
        thumb.setScale(targetScale, targetScale, 1);
        thumb.setBackgroundColor(thumbBg);
      } else {
        spring(thumb, springs.fastSpatial, false, () => {
          thumb.setTranslation(targetX, 0, 0);
          thumb.setScale(targetScale, targetScale, 1);
          thumb.setBackgroundColor(thumbBg);
        });
      }
    }
  }, [
    value,
    reduced,
    c.primary,
    c.surfaceContainerHighest,
    c.outline,
    c.onPrimary,
  ]);

  return (
    <View
      ref={trackRef}
      isUserInteractionEnabled={false}
      layout={{
        width: 52,
        height: 32,
        padding: 4,
        justifyContent: "center",
        alignItems: "flex-start",
        borderWidth: 2,
      }}
      style={{
        cornerRadius: 16,
        background: value ? c.primary : c.surfaceContainerHighest,
        borderColor: value ? c.primary : c.outline,
      }}
    >
      <View
        ref={thumbRef}
        layout={{
          width: 24,
          height: 24,
        }}
        style={{
          cornerRadius: 12,
          background: value ? c.onPrimary : c.outline,
        }}
      />
    </View>
  );
}

function resolveRowAppearance(
  variant: ListRowVariant,
  selected: boolean,
  grouped: boolean,
  single: boolean,
  c: PaletteColors,
) {
  return {
    minHeight: 52,
    justifyContent: "flex-start" as const,
    background: selected ? c.primaryContainer : c.card,
    cornerRadius: grouped && !single ? space.inner : space.corner,
    font: "bodyLarge" as const,
    grow: true,
    labelColor:
      variant === "destructive"
        ? c.error
        : selected
          ? c.onPrimaryContainer
          : variant === "accent"
            ? c.primary
            : c.onSurface,
  };
}

export function ListRow({
  children,
  icon,
  label,
  testID,
  on,
  onLongPress,
  active = false,
  variant = "row",
  selected = false,
  chevron = false,
  checked,
}: {
  children?: ReactNode;
  icon?: IconName;
  label: string;
  testID?: string;
  on: () => void;
  onLongPress?: (anchor: PressAnchor) => void;
  active?: boolean;
  variant?: ListRowVariant;
  selected?: boolean;
  chevron?: boolean;
  checked?: boolean;
}) {
  const c = useColors();
  const { grouped, single } = useContext(Grouped);
  const reduced = useContext(ReducedMotion);
  const checkRef = useRef<ViewRef>(null);
  const wasSelectedRef = useRef(selected);
  const appearance = resolveRowAppearance(
    variant,
    selected,
    grouped,
    single,
    c,
  );
  const isSwitch = checked !== undefined;

  useLayoutEffect(() => {
    const wasSelected = wasSelectedRef.current;
    wasSelectedRef.current = selected;
    const node = checkRef.current;
    if (!node || !selected || wasSelected || reduced) {
      return;
    }
    node.opacity = 0;
    node.setScale(0.5, 0.5, 1);
    spring(node, springs.fastSpatial, false, () => {
      node.opacity = 1;
      node.setScale(1, 1, 1);
    });
  }, [selected, reduced]);

  return (
    <Tap
      on={on}
      onLongPress={onLongPress}
      active={active}
      feedback="row"
      stateLayerColor={appearance.labelColor}
      label={label}
      testID={testID}
      layout={{
        ...row,
        minHeight: children ? 68 : appearance.minHeight,
        gap: children ? spacing.md : row.gap,
        justifyContent: appearance.justifyContent,
        paddingHorizontal: spacing.lg,
        paddingVertical: children ? 14 : 10,
        marginVertical: grouped ? 0 : 6,
      }}
      style={{
        background: appearance.background,
        cornerRadius: appearance.cornerRadius,
      }}
    >
      {children ?? (
        <>
          {icon && <Glyph name={icon} color={appearance.labelColor} />}
          <Label
            font={appearance.font}
            grow={appearance.grow}
            color={appearance.labelColor}
            weight={variant === "accent" || selected ? "semibold" : undefined}
          >
            {label}
          </Label>
          {isSwitch ? (
            <ToggleSwitch value={checked} />
          ) : selected ? (
            <View ref={checkRef}>
              <Glyph name="Check" color={c.onPrimaryContainer} />
            </View>
          ) : chevron ? (
            <Glyph name="ChevronRight" size={18} color={c.onSurfaceVariant} />
          ) : null}
        </>
      )}
    </Tap>
  );
}
