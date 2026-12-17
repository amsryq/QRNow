import { createContext, useContext } from "react";
import type { ComponentProps, ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { icons } from "../../theme/icons";
import { useColors } from "../../theme/ThemeProvider";
import { radii, space, type } from "../../theme/tokens";
import type { PaletteColors } from "../../theme/tokens";

export { useColors, useTheme } from "../../theme/ThemeProvider";

export const row = {
  flexDirection: "row" as const,
  alignItems: "center" as const,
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
  style,
}: {
  children: string;
  font?: keyof typeof type;
  muted?: boolean;
  color?: string;
  grow?: boolean;
  lines?: number;
  style?: ComponentProps<typeof Text>["style"];
}) {
  const c = useColors();
  return (
    <Text
      numberOfLines={lines}
      ellipsizeMode="tail"
      style={[
        type[font],
        { color: color ?? (muted ? c.secondary : c.ink), flexShrink: 1 },
        grow && { flex: 1 },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

export function Tap({
  on,
  children,
  ...props
}: Omit<ComponentProps<typeof Pressable>, "onPress"> & {
  on: () => void;
}) {
  return (
    <Pressable
      {...props}
      style={(state) => [
        typeof props.style === "function" ? props.style(state) : props.style,
        state.pressed && { opacity: 0.65 },
      ]}
      onPress={on}
      accessibilityRole={props.accessibilityRole ?? "button"}
    >
      {children}
    </Pressable>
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
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        backgroundColor: background ?? c.selected,
        alignItems: "center",
        justifyContent: "center",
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
        style={{
          overflow: "hidden",
          marginVertical: 2,
          borderRadius: space.corner,
          gap: space.seam,
        }}
      >
        {children}
      </View>
    </Grouped.Provider>
  );
}

export type ActionVariant = "row" | "primary" | "danger" | "destructive";

function resolveActionAppearance(
  variant: ActionVariant,
  selected: boolean,
  grouped: boolean,
  c: PaletteColors,
) {
  if (variant === "primary" || variant === "danger") {
    return {
      minHeight: 52,
      justifyContent: "center" as const,
      backgroundColor: variant === "danger" ? c.danger : c.fill,
      borderRadius: radii.pill,
      font: "name" as const,
      grow: false,
      labelColor: c.onFill,
    };
  }
  return {
    minHeight: 52,
    justifyContent: "flex-start" as const,
    backgroundColor: selected ? c.selected : c.surface,
    borderRadius: grouped ? space.inner : space.corner,
    font: "item" as const,
    grow: true,
    labelColor:
      variant === "destructive" ? c.error : selected ? c.blue : c.ink,
  };
}

export function Action({
  icon,
  label,
  on,
  variant = "row",
  selected = false,
}: {
  icon?: IconName;
  label: string;
  on: () => void;
  variant?: ActionVariant;
  selected?: boolean;
}) {
  const c = useColors();
  const grouped = useContext(Grouped);
  const appearance = resolveActionAppearance(variant, selected, grouped, c);
  return (
    <Tap
      on={on}
      accessibilityState={selected ? { selected: true } : undefined}
      style={{
        ...row,
        minHeight: appearance.minHeight,
        justifyContent: appearance.justifyContent,
        paddingHorizontal: 16,
        paddingVertical: 10,
        marginVertical: grouped ? 0 : 6,
        backgroundColor: appearance.backgroundColor,
        borderRadius: appearance.borderRadius,
      }}
    >
      {icon && <Glyph name={icon} color={appearance.labelColor} />}
      <Label
        font={appearance.font}
        grow={appearance.grow}
        color={appearance.labelColor}
      >
        {label}
      </Label>
      {selected && <Glyph name="Check" color={c.blue} />}
    </Tap>
  );
}

export function FloatingButton({
  icon,
  on,
  right,
  bottom,
  size = 76,
  accessibilityLabel,
  testID,
}: {
  icon: IconName;
  on: () => void;
  right: number;
  bottom: number;
  size?: number;
  accessibilityLabel?: string;
  testID?: string;
}) {
  const c = useColors();
  return (
    <Tap
      on={on}
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      style={{
        position: "absolute",
        right,
        bottom,
        width: 102,
        minHeight: size,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 5,
        paddingHorizontal: 8,
        backgroundColor: c.fill,
        borderRadius: 14,
      }}
    >
      <Glyph name={icon} color={c.onFill} size={20} />
      {accessibilityLabel && (
        <Label color={c.onFill} style={{ fontWeight: "600" }}>
          {accessibilityLabel}
        </Label>
      )}
    </Tap>
  );
}
