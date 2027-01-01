import { Image, View } from "nitro-ui-renderer";
import type { Provider } from "./catalog";
import {
  fitWordmarkSize,
  isLightHex,
  providerMonogram,
} from "./assets";
import {
  providerRasterIcons,
  providerSvgIcons,
  providerWordmarks,
} from "./icons";
import { Glyph } from "../../ui/components/Glyph";
import { HAIRLINE } from "../../ui/theme/layout";
import { Label } from "../../ui/components/Label";
import { useTheme } from "../../ui/theme/ThemeProvider";

export function ProviderIcon({
  provider,
  size = 40,
  radius = 12,
}: {
  readonly provider: Provider | null;
  readonly size?: number;
  readonly radius?: number;
}) {
  const { dark, colors: c } = useTheme();
  const borderColor = dark ? "rgba(255,255,255,0.14)" : "rgba(0,0,0,0.08)";

  if (!provider) {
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
          background: c.mist,
        }}
      >
        <Glyph
          name="ScanLine"
          size={Math.round(size * 0.48)}
          color={c.secondary}
        />
      </View>
    );
  }

  const SvgIcon = providerSvgIcons[provider.id];
  const raster = providerRasterIcons[provider.id];
  const containerLayout = {
    width: size,
    height: size,
    overflow: "hidden" as const,
    borderWidth: HAIRLINE,
    alignItems: "center" as const,
    justifyContent: "center" as const,
  };
  const containerStyle = {
    cornerRadius: radius,
    borderColor,
  };

  if (SvgIcon) {
    return (
      <View layout={containerLayout} style={containerStyle}>
        <SvgIcon width={size} height={size} />
      </View>
    );
  }

  if (raster) {
    return (
      <View layout={containerLayout} style={containerStyle}>
        <Image
          image={raster.load()}
          resizeMode="cover"
          layout={{ width: size, height: size }}
        />
      </View>
    );
  }

  const fg = isLightHex(provider.brandColor) ? "#14213D" : "#FFFFFF";
  return (
    <View
      layout={containerLayout}
      style={{
        ...containerStyle,
        background: provider.brandColor,
      }}
    >
      <Label
        color={fg}
        size={Math.max(10, Math.round(size * 0.36))}
        lineHeight={Math.max(12, Math.round(size * 0.44))}
        weight="bold"
      >
        {providerMonogram(provider.name)}
      </Label>
    </View>
  );
}

export function ProviderWordmark({
  provider,
  height = 24,
  maxWidth = 148,
  onLightSurface = false,
  fallbackLabel,
  textColor,
}: {
  readonly provider: Provider | null;
  readonly height?: number;
  readonly maxWidth?: number;
  readonly onLightSurface?: boolean;
  readonly fallbackLabel?: string;
  readonly textColor?: string;
}) {
  const { dark } = useTheme();

  if (!provider) {
    return fallbackLabel ? (
      <Label font="item" muted color={textColor} lines={1}>
        {fallbackLabel}
      </Label>
    ) : null;
  }

  const wordmark = providerWordmarks[provider.id];
  if (wordmark) {
    const { width, height: fittedHeight } = fitWordmarkSize(
      wordmark.aspectRatio,
      height,
      maxWidth,
    );
    const WordmarkSvg = wordmark.Component;
    const inkColor =
      onLightSurface || !dark ? wordmark.lightColor : wordmark.darkColor;

    return (
      <View layout={{ width, height: fittedHeight }}>
        <WordmarkSvg width={width} height={fittedHeight} color={inkColor} />
      </View>
    );
  }

  return (
    <Label font="item" color={textColor} weight="semibold" lines={1}>
      {provider.name}
    </Label>
  );
}
