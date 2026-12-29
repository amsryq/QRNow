import { Text } from "nitro-ui-renderer";
import type { FontWeight, SharedViewProps } from "nitro-ui-renderer";
import { useColors } from "../theme/ThemeProvider";
import { type } from "../theme/tokens";
import type { LayoutProps } from "../theme/layout";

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
