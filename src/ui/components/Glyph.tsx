import { icons } from "../icons";
import { useColors } from "../theme/ThemeProvider";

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
  const tint = color ?? c.onSurfaceVariant;
  return <Icon width={size} height={size} color={tint} stroke={tint} />;
}
