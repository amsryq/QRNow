import { expect, test } from "bun:test";
import { colors, darkColors } from "../../src/ui/theme/tokens";

function luminance(hex: string) {
  const linear = (offset: number) => {
    const channel = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(1) + 0.7152 * linear(3) + 0.0722 * linear(5);
}

for (const [name, c] of Object.entries({ light: colors, dark: darkColors })) {
  test(`${name} text roles have at least 4.5 to 1 contrast`, () => {
    for (const [ink, background] of [
      [c.onSurface, c.surface],
      [c.onSurfaceVariant, c.surfaceContainerHighest],
      [c.secondary, c.card],
      [c.primary, c.surface],
      [c.onPrimary, c.primary],
      [c.onPrimaryContainer, c.primaryContainer],
      [c.onSecondaryContainer, c.secondaryContainer],
      [c.onWarningContainer, c.warningContainer],
      [c.onError, c.error],
      [c.error, c.card],
      [c.inverseOnSurface, c.inverseSurface],
    ] as const) {
      const a = luminance(ink);
      const b = luminance(background);
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      expect(ratio, `${ink} on ${background}`).toBeGreaterThanOrEqual(4.5);
    }
  });
}
