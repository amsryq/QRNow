import { useMemo } from "react";
import { Image, View } from "nitro-ui-renderer";
import { avatarFor } from "../avatars";
import { useColors } from "../theme/ThemeProvider";
import { Glyph } from "./Glyph";
import type { IconName } from "./Glyph";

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
