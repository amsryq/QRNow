import type { Provider } from "../../src/features/banks/catalog";
import { LOGO_EXT, WORDMARK_META } from "./bankAssets";
import { Icon } from "./primitives";

function isLightHex(hex: string): boolean {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) {
    return false;
  }
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b > 165;
}

function providerMonogram(name: string): string {
  const words = name
    .trim()
    .split(/[\s.-]+/)
    .filter(Boolean);
  if (words.length >= 2) {
    return (Array.from(words[0])[0] + Array.from(words[1])[0]).toUpperCase();
  }
  return Array.from(words[0] ?? "")
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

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
    const width = Math.round(Math.min(height * meta.aspectRatio, maxWidth));
    const fittedHeight = Math.max(12, Math.round(width / meta.aspectRatio));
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
