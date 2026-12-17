import { createContext, useContext } from "react";
import type { ComponentProps, ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { icons } from "../../theme/icons";
import { useColors, useTheme } from "../../theme/ThemeProvider";
import { MaterialControl } from "./MaterialControl";
import { space, type } from "../../theme/tokens";
import type { PaletteColors } from "../../theme/tokens";

export { useColors, useTheme };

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

export type ActionVariant =
  | "row"
  | "primary"
  | "danger"
  | "destructive"
  | "accent";

function ToggleSwitch({ value }: { value: boolean }) {
  const { dark, colors: c } = useTheme();
  return (
    <View
      style={{
        width: 40,
        height: 22,
        borderRadius: 11,
        padding: 2,
        backgroundColor: value ? c.fill : dark ? c.line : "#D5D8E1",
        justifyContent: "center",
        alignItems: value ? "flex-end" : "flex-start",
      }}
    >
      <View
        style={{
          width: 18,
          height: 18,
          borderRadius: 9,
          backgroundColor: c.onFill,
        }}
      />
    </View>
  );
}

function resolveActionAppearance(
  variant: ActionVariant,
  selected: boolean,
  grouped: boolean,
  c: PaletteColors,
) {
  return {
    minHeight: 52,
    justifyContent: "flex-start" as const,
    backgroundColor: selected ? c.selected : c.surface,
    borderRadius: grouped ? space.inner : space.corner,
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

export function Action({
  icon,
  label,
  on,
  variant = "row",
  selected = false,
  chevron = false,
  checked,
  testID,
}: {
  icon?: IconName;
  label: string;
  on: () => void;
  variant?: ActionVariant;
  selected?: boolean;
  chevron?: boolean;
  checked?: boolean;
  testID?: string;
}) {
  const c = useColors();
  const grouped = useContext(Grouped);
  if (variant === "primary" || variant === "danger") {
    return (
      <MaterialControl
        model={{ kind: "button", label, icon, danger: variant === "danger" }}
        onAction={on}
        style={{ height: 56, marginVertical: grouped ? 0 : 4 }}
      />
    );
  }
  const appearance = resolveActionAppearance(variant, selected, grouped, c);
  const isSwitch = checked !== undefined;
  return (
    <Tap
      testID={testID}
      on={on}
      accessibilityRole={isSwitch ? "switch" : "button"}
      accessibilityState={
        isSwitch ? { checked } : selected ? { selected: true } : undefined
      }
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
        style={variant === "accent" ? { fontWeight: "600" } : undefined}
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
