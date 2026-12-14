import { createContext, useContext, useMemo, useEffect, useState } from "react";
import type { ComponentProps, ReactNode } from "react";
import {
  View,
  Text,
  Image,
  TextInput,
  TapGestureRecognizer,
} from "nitro-ui-renderer";
import { lightTheme, radii, space, type } from "../../theme/tokens";
import type { PaletteColors, Theme } from "../../theme/tokens";
import { icons } from "../../theme/icons";

export const ThemeContext = createContext<Theme>(lightTheme);
export const useTheme = () => useContext(ThemeContext);
export const useColors = () => useContext(ThemeContext).colors;

export const row = {
  flexDirection: "row",
  alignItems: "center",
  gap: 10,
} as const;

export const fill = {
  position: "absolute",
  left: 0,
  right: 0,
  top: 0,
  bottom: 0,
} as const;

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
  const loader = icons[name];
  // Android's visibility-based loader can drop icons during a sheet transform.
  // Keep these small local vectors decoded while their glyphs are mounted.
  const [icon, setIcon] = useState<{
    source: typeof loader;
    image: Awaited<ReturnType<typeof loader.loadImage>>;
  }>();

  useEffect(() => {
    let active = true;
    loader
      .loadImage()
      .then((image) => {
        if (active) {
          setIcon({ source: loader, image });
        }
      })
      .catch(() => {
        // Leave the normal view loader in place if eager decoding fails.
      });
    return () => {
      active = false;
    };
  }, [loader]);

  return (
    <Image
      decodeSize="original"
      image={icon?.source === loader ? icon.image : loader}
      style={{ tintColor: color ?? c.secondary }}
      layout={{ width: size, height: size }}
    />
  );
}

export function Label({
  children,
  font = "copy",
  muted,
  color,
  grow,
  lines,
}: {
  children: string;
  font?: keyof typeof type;
  muted?: boolean;
  color?: string;
  grow?: boolean;
  lines?: number;
}) {
  const c = useColors();
  return (
    <Text
      {...type[font]}
      numberOfLines={lines}
      ellipsizeMode="tail"
      layout={grow ? { flex: 1 } : { flexShrink: 1 }}
      color={color ?? (muted ? c.secondary : c.ink)}
    >
      {children}
    </Text>
  );
}

export function Tap({
  on,
  ...props
}: ComponentProps<typeof View> & { on: () => void }) {
  const gestures = useMemo(() => {
    const g = new TapGestureRecognizer();
    g.onTap = on;
    return [g];
  }, [on]);
  return <View {...props} gestureRecognizers={gestures} />;
}

export function TextField({
  defaultValue,
  placeholder,
  onChangeText,
  sanitize,
  leading,
  trailing,
  marginBottom,
}: {
  defaultValue?: string;
  placeholder?: string;
  onChangeText: (text: string) => void;
  sanitize?: (proposedText: string) => string;
  leading?: ReactNode;
  trailing?: ReactNode;
  marginBottom?: number;
}) {
  const c = useColors();
  return (
    <View
      style={{ background: c.mist, cornerRadius: radii.field }}
      layout={{
        ...row,
        height: 50,
        paddingLeft: leading ? 14 : 12,
        paddingRight: trailing ? 0 : 12,
        marginBottom,
      }}
    >
      {leading}
      <TextInput
        layout={{ flex: 1, height: 50 }}
        defaultValue={defaultValue}
        placeholder={placeholder}
        onBeforeTextChange={
          sanitize ? (e) => sanitize(e.proposedText) : undefined
        }
        onTextChanged={(e) => onChangeText(e.text)}
      />
      {trailing}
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
      style={{ cornerRadius: radius, background: background ?? c.selected }}
      layout={{
        width: size,
        height: size,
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
    <View
      layout={{ overflow: "hidden", gap: space.seam, marginVertical: 8 }}
      style={{ cornerRadius: space.corner }}
    >
      <Grouped.Provider value={true}>{children}</Grouped.Provider>
    </View>
  );
}

export type ActionVariant = "row" | "primary" | "danger";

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
      background: variant === "danger" ? c.danger : c.fill,
      cornerRadius: radii.pill,
      font: "name" as const,
      grow: false,
      labelColor: c.onFill,
    };
  }
  return {
    minHeight: 56,
    justifyContent: "flex-start" as const,
    background: selected ? c.selected : c.surface,
    cornerRadius: grouped ? space.inner : space.corner,
    font: "item" as const,
    grow: true,
    labelColor: selected ? c.blue : c.ink,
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
  const style = resolveActionAppearance(variant, selected, grouped, c);

  return (
    <Tap
      on={on}
      layout={{
        ...row,
        minHeight: style.minHeight,
        justifyContent: style.justifyContent,
        paddingHorizontal: 16,
        paddingVertical: 10,
        marginVertical: grouped ? 0 : 6,
      }}
      style={{
        background: style.background,
        cornerRadius: style.cornerRadius,
      }}
    >
      {icon && <Glyph name={icon} />}
      <Label font={style.font} grow={style.grow} color={style.labelColor}>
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
}: {
  icon: IconName;
  on: () => void;
  right: number;
  bottom: number;
  size?: number;
}) {
  const c = useColors();
  return (
    <Tap
      on={on}
      layout={{
        position: "absolute",
        right,
        bottom,
        width: size,
        height: size,
        alignItems: "center",
        justifyContent: "center",
        gap: 2,
      }}
      style={{
        background: c.fill,
        cornerRadius: size / 2,
      }}
    >
      <Glyph name={icon} color={c.onFill} size={26} />
    </Tap>
  );
}
