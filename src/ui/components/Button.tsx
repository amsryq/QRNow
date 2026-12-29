import { useContext, useLayoutEffect, useMemo, useRef } from "react";
import { GestureRecognizerState, LongPressGestureRecognizer, TapGestureRecognizer, View } from "nitro-ui-renderer";
import type { Animator, ViewRef } from "nitro-ui-renderer";
import { spring, springs, timed, tween } from "../theme/motion";
import { useColors } from "../theme/ThemeProvider";
import { shape, spacing, stateLayer } from "../theme/tokens";
import { fillLayout, row } from "../theme/layout";
import { Glyph } from "./Glyph";
import type { IconName } from "./Glyph";
import { Label } from "./Label";
import { ReducedMotion } from "./MotionPreference";
import { useControl } from "./Tap";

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
