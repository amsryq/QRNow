import {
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
  LongPressGestureRecognizer,
  TapGestureRecognizer,
  Text,
  View,
} from "nitro-ui-renderer";
import type {
  FontWeight,
  SharedViewProps,
  StyleProps,
  ViewProps,
  ViewRef,
} from "nitro-ui-renderer";
import { libraryStore } from "../../host/store";
import { icons } from "../../theme/icons";
import { useColors, useTheme } from "../../theme/ThemeProvider";
import { space, type } from "../../theme/tokens";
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
  const tint = color ?? c.secondary;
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
      color={color ?? (muted ? c.secondary : c.ink)}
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

function useControl(label: string, id: string, on?: () => void) {
  const action = useRef(on);
  useLayoutEffect(() => {
    action.current = on;
  });
  const enabled = Boolean(on);
  return useCallback(
    (view: ViewRef | null) => {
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
    [label, id, enabled],
  );
}

export function Tap({
  on,
  onLongPress,
  feedback,
  label = "",
  testID = "",
  disabled,
  layout,
  style,
  children,
}: {
  on?: () => void;
  onLongPress?: () => void;
  feedback?: "row" | "tile" | "pill";
  label?: string;
  testID?: string;
  disabled?: boolean;
  layout?: LayoutProps;
  style?: StyleProps;
  children?: ReactNode;
}) {
  const reduced = useContext(ReducedMotion);
  const onRef = useRef(on);
  const longPressRef = useRef(onLongPress);
  useLayoutEffect(() => {
    onRef.current = on;
    longPressRef.current = onLongPress;
  });

  const interactive = !disabled && Boolean(on);
  const hasLongPress = !disabled && Boolean(onLongPress);
  const control = useControl(label, testID, disabled ? undefined : on);
  const gestures = useMemo(() => {
    type AnimatableView = Pick<
      ViewRef,
      "setScale" | "cornerRadius" | "animateSpring"
    >;
    const animateTap = (view: AnimatableView) => {
      if (reduced || !feedback) {
        return;
      }
      if (feedback === "tile") {
        view.setScale(0.94, 0.94, 1);
        view.cornerRadius = 14;
        view
          .animateSpring(0.34, 0.62, () => {
            view.setScale(1, 1, 1);
            view.cornerRadius = 22;
          })
          .startAnimation();
      } else if (feedback === "pill") {
        view.setScale(0.94, 0.94, 1);
        view
          .animateSpring(0.3, 0.66, () => {
            view.setScale(1, 1, 1);
          })
          .startAnimation();
      } else {
        view.setScale(0.975, 0.975, 1);
        view
          .animateSpring(0.28, 0.7, () => {
            view.setScale(1, 1, 1);
          })
          .startAnimation();
      }
    };
    const animateLongPress = (view: AnimatableView) => {
      if (reduced) {
        return;
      }
      view.setScale(0.96, 0.96, 1);
      view
        .animateSpring(0.32, 0.62, () => {
          view.setScale(1, 1, 1);
        })
        .startAnimation();
    };
    if (interactive && hasLongPress) {
      const tap = new TapGestureRecognizer();
      tap.onTap = (_recognizer, view) => {
        animateTap(view);
        onRef.current?.();
      };
      const longPress = new LongPressGestureRecognizer();
      longPress.onLongPress = (recognizer, view) => {
        if (recognizer.state === GestureRecognizerState.Began) {
          animateLongPress(view);
          longPressRef.current?.();
        }
      };
      return [tap, longPress];
    }
    if (interactive) {
      const tap = new TapGestureRecognizer();
      tap.onTap = (_recognizer, view) => {
        animateTap(view);
        onRef.current?.();
      };
      return [tap];
    }
    if (hasLongPress) {
      const longPress = new LongPressGestureRecognizer();
      longPress.onLongPress = (recognizer, view) => {
        if (recognizer.state === GestureRecognizerState.Began) {
          animateLongPress(view);
          longPressRef.current?.();
        }
      };
      return [longPress];
    }
    return [];
  }, [interactive, hasLongPress, feedback, reduced]);

  return (
    <View
      ref={control}
      layout={layout}
      style={style}
      gestureRecognizers={gestures}
    >
      {children}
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
    <View layout={{ alignItems: "center", justifyContent: "center", ...layout }}>
      <ProgressRing
        layout={{ width: dimension, height: dimension }}
        diameter={dimension}
        tint={color ?? c.blue}
        reduced={reduced}
      />
    </View>
  );
}

export function Avatar({
  icon,
  label,
  size = 44,
  radius = 22,
  iconSize = 21,
  background,
  color,
}: {
  icon?: IconName;
  label?: string;
  size?: number;
  radius?: number;
  iconSize?: number;
  background?: string;
  color?: string;
}) {
  const c = useColors();
  const fg = color ?? c.blue;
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
        background: background ?? c.selected,
      }}
    >
      {icon ? (
        <Glyph name={icon} size={iconSize} color={fg} />
      ) : (
        <Label font="name" color={fg}>
          {label ?? ""}
        </Label>
      )}
    </View>
  );
}

const Grouped = createContext(false);

export function ListGroup({ children }: { children: ReactNode }) {
  return (
    <Grouped.Provider value>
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

type ButtonProps = {
  label: string;
  testID?: string;
  icon?: IconName;
  variant?: "primary" | "secondary" | "danger" | "ghost";
  on: () => void;
  segment?: "start" | "end";
  iconOnly?: boolean;
};

export function Button({
  label,
  testID = "",
  icon,
  variant = "primary",
  on,
  segment,
  iconOnly,
}: ButtonProps) {
  const control = useControl(label, testID, on);
  const c = useColors();
  const reduced = useContext(ReducedMotion);
  const onRef = useRef(on);
  useLayoutEffect(() => {
    onRef.current = on;
  });

  const gestures = useMemo(() => {
    const tap = new TapGestureRecognizer();
    tap.onTap = (_recognizer, view) => {
      if (!reduced) {
        const scale = iconOnly ? 0.92 : 0.97;
        view.setScale(scale, scale, 1);
        if (segment) {
          view.cornerRadius = 16;
        }
        view
          .animateSpring(0.22, 0.78, () => {
            view.setScale(1, 1, 1);
            if (segment) {
              view.cornerRadius = 10;
            }
          })
          .startAnimation();
      }
      onRef.current();
    };
    return [tap];
  }, [iconOnly, reduced, segment]);

  const background = {
    primary: c.fill,
    secondary: c.surface,
    danger: c.danger,
    ghost: undefined,
  }[variant];
  const color =
    variant === "ghost"
      ? c.secondary
      : variant === "secondary"
        ? c.ink
        : c.onFill;

  return (
    <View
      ref={control}
      gestureRecognizers={gestures}
      layout={{
        ...row,
        justifyContent: "center",
        gap: 8,
        minHeight: segment || iconOnly ? 48 : 52,
        overflow: segment ? "hidden" : undefined,
        width: iconOnly ? (segment ? 40 : 48) : undefined,
        paddingHorizontal: iconOnly ? 0 : segment ? 16 : 12,
        paddingVertical: iconOnly ? 0 : segment ? 8 : 12,
        ...(segment === "end" ? { paddingRight: 4 } : undefined),
      }}
      style={{
        cornerRadius: segment ? 10 : iconOnly ? 24 : space.corner,
        background: segment ? undefined : background,
      }}
    >
      {segment && (
        <View
          layout={fillLayout}
          style={{
            background,
            cornerRadius: 24,
            maskedCorners: segment === "start"
              ? ["topLeft", "bottomLeft"]
              : ["topRight", "bottomRight"],
          }}
        />
      )}
      {icon && <Glyph name={icon} size={20} color={color} />}
      {!iconOnly && (
        <Label font="item" color={color} align="center">
          {label}
        </Label>
      )}
    </View>
  );
}

export function IconButton(
  props: Omit<ButtonProps, "iconOnly"> & { icon: IconName },
) {
  return <Button variant="ghost" {...props} iconOnly />;
}

type ListRowVariant = "row" | "destructive" | "accent";

function ToggleSwitch({ value }: { value: boolean }) {
  const { dark, colors: c } = useTheme();
  return (
    <View
      layout={{
        width: 40,
        height: 22,
        padding: 2,
        justifyContent: "center",
        alignItems: value ? "flex-end" : "flex-start",
      }}
      style={{
        cornerRadius: 11,
        background: value ? c.fill : dark ? c.line : "#D5D8E1",
      }}
    >
      <View
        layout={{
          width: 18,
          height: 18,
        }}
        style={{
          cornerRadius: 9,
          background: c.onFill,
        }}
      />
    </View>
  );
}

function resolveRowAppearance(
  variant: ListRowVariant,
  selected: boolean,
  grouped: boolean,
  c: PaletteColors,
) {
  return {
    minHeight: 52,
    justifyContent: "flex-start" as const,
    background: selected ? c.selected : c.surface,
    cornerRadius: grouped ? space.inner : space.corner,
    font: "item" as const,
    grow: true,
    labelColor:
      variant === "destructive"
        ? c.error
        : selected || variant === "accent"
          ? c.blue
          : c.ink,
  };
}

export function ListRow({
  icon,
  label,
  testID,
  on,
  variant = "row",
  selected = false,
  chevron = false,
  checked,
}: {
  icon?: IconName;
  label: string;
  testID?: string;
  on: () => void;
  variant?: ListRowVariant;
  selected?: boolean;
  chevron?: boolean;
  checked?: boolean;
}) {
  const c = useColors();
  const grouped = useContext(Grouped);
  const appearance = resolveRowAppearance(variant, selected, grouped, c);
  const isSwitch = checked !== undefined;
  return (
    <Tap
      on={on}
      label={label}
      testID={testID}
      layout={{
        ...row,
        minHeight: appearance.minHeight,
        justifyContent: appearance.justifyContent,
        paddingHorizontal: 16,
        paddingVertical: 10,
        marginVertical: grouped ? 0 : 6,
      }}
      style={{
        background: appearance.background,
        cornerRadius: appearance.cornerRadius,
      }}
    >
      {icon && <Glyph name={icon} color={appearance.labelColor} />}
      <Label
        font={appearance.font}
        grow={appearance.grow}
        color={appearance.labelColor}
        weight={variant === "accent" ? "semibold" : undefined}
      >
        {label}
      </Label>
      {isSwitch ? (
        <ToggleSwitch value={checked} />
      ) : selected ? (
        <Glyph name="Check" color={c.blue} />
      ) : chevron ? (
        <Glyph name="ChevronRight" size={18} color={c.secondary} />
      ) : null}
    </Tap>
  );
}
