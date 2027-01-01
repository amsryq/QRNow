import type { Provider } from "../../src/features/banks/catalog";
import {
  LOGO_EXT,
  WORDMARK_META,
  fitWordmarkSize,
  isLightHex,
  providerMonogram,
} from "../../src/features/banks/assets";
import { Icon } from "./primitives";

export function ProviderIcon({
  provider,
  size = 40,
  radius = 12,
}: {
  readonly provider: Provider | null;
  readonly size?: number;
  readonly radius?: number;
}) {
  if (!provider) {
    return (
      <span
        className="provider-icon provider-icon-empty"
        style={{ width: size, height: size, borderRadius: radius }}
      >
        <Icon name="ScanLine" size={Math.round(size * 0.48)} />
      </span>
    );
  }

  const ext = LOGO_EXT[provider.id];
  if (ext) {
    return (
      <span
        className="provider-icon"
        style={{ width: size, height: size, borderRadius: radius }}
      >
        <img
          src={`/banks/logos/${provider.id}.${ext}`}
          alt=""
          width={size}
          height={size}
        />
      </span>
    );
  }

  const fg = isLightHex(provider.brandColor) ? "#14213D" : "#FFFFFF";
  return (
    <span
      className="provider-icon provider-icon-mono"
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        backgroundColor: provider.brandColor,
        color: fg,
        fontSize: Math.max(10, Math.round(size * 0.36)),
      }}
    >
      {providerMonogram(provider.name)}
    </span>
  );
}

export function ProviderWordmark({
  provider,
  height = 24,
  maxWidth = 148,
  onLightSurface = false,
  dark = false,
  fallbackLabel,
  textColor,
}: {
  readonly provider: Provider | null;
  readonly height?: number;
  readonly maxWidth?: number;
  readonly onLightSurface?: boolean;
  readonly dark?: boolean;
  readonly fallbackLabel?: string;
  readonly textColor?: string;
}) {
  if (!provider) {
    return fallbackLabel ? (
      <span
        className="provider-wordmark-text muted"
        style={textColor ? { color: textColor } : undefined}
      >
        {fallbackLabel}
      </span>
    ) : null;
  }

  const meta = WORDMARK_META[provider.id];
  if (meta) {
    const { width, height: fittedHeight } = fitWordmarkSize(
      meta.aspectRatio,
      height,
      maxWidth,
    );
    const useDark = dark && !onLightSurface && Boolean(meta.darkColor);
    const src = `/banks/wordmarks/${provider.id}${useDark ? "-dark" : ""}.svg`;
    return (
      <img
        className="provider-wordmark"
        src={src}
        alt={provider.name}
        width={width}
        height={fittedHeight}
        style={{ width, height: fittedHeight }}
      />
    );
  }

  return (
    <span
      className="provider-wordmark-text"
      style={textColor ? { color: textColor } : undefined}
    >
      {provider.name}
    </span>
  );
}
