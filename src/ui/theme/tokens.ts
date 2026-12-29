// Material 3 Expressive roles anchored to the QRNow brand blue. Keep the QR
// canvas white in both themes; use `qrCanvas` rather than a surface role.
const lightRoles = {
  primary: "#2156D8",
  onPrimary: "#FFFFFF",
  primaryContainer: "#DCE4FF",
  onPrimaryContainer: "#0A2A78",
  secondary: "#4E5D78",
  onSecondary: "#FFFFFF",
  secondaryContainer: "#D7E3FC",
  onSecondaryContainer: "#0D1C34",
  tertiaryContainer: "#EADDFF",
  onTertiaryContainer: "#240A5C",
  error: "#BA1A1A",
  onError: "#FFFFFF",
  errorContainer: "#FFDAD6",
  onErrorContainer: "#410002",
  warning: "#9A5200",
  warningContainer: "#FFF1DC",
  onWarningContainer: "#4D2600",
  warningOutline: "#F2CC99",
  surface: "#F7F8FC",
  surfaceContainerLowest: "#FFFFFF",
  surfaceContainerLow: "#F1F3F9",
  surfaceContainer: "#EBEFF6",
  surfaceContainerHigh: "#E5E9F2",
  surfaceContainerHighest: "#DFE4EE",
  // Rows and cards that sit on `surface` or `surfaceContainerLow`.
  card: "#FFFFFF",
  onSurface: "#161B26",
  onSurfaceVariant: "#464E5F",
  outline: "#757E91",
  outlineVariant: "#C5CBD8",
  inverseSurface: "#2B303C",
  inverseOnSurface: "#EEF0F7",
  inversePrimary: "#B2C5FF",
  scrim: "#000000",
  qrCanvas: "#FFFFFF",
  tileBadge: "#FFFFFFAD",
} as const;

export type RoleColors = Record<keyof typeof lightRoles, string>;

const darkRoles: RoleColors = {
  primary: "#B2C5FF",
  onPrimary: "#002B75",
  primaryContainer: "#1E47B8",
  onPrimaryContainer: "#DCE4FF",
  secondary: "#B8C7E5",
  onSecondary: "#202F48",
  secondaryContainer: "#364660",
  onSecondaryContainer: "#D7E3FC",
  tertiaryContainer: "#50378A",
  onTertiaryContainer: "#EADDFF",
  error: "#FFB4AB",
  onError: "#690005",
  errorContainer: "#93000A",
  onErrorContainer: "#FFDAD6",
  warning: "#FFB86B",
  warningContainer: "#3A2510",
  onWarningContainer: "#FFDDB8",
  warningOutline: "#6A4518",
  surface: "#111318",
  surfaceContainerLowest: "#0C0E13",
  surfaceContainerLow: "#191C22",
  surfaceContainer: "#1E2128",
  surfaceContainerHigh: "#282B33",
  surfaceContainerHighest: "#33363F",
  card: "#23262E",
  onSurface: "#E3E6EE",
  onSurfaceVariant: "#C3C7D5",
  outline: "#8D92A0",
  outlineVariant: "#434753",
  inverseSurface: "#E3E6EE",
  inverseOnSurface: "#2B303C",
  inversePrimary: "#2156D8",
  scrim: "#000000",
  qrCanvas: "#FFFFFF",
  tileBadge: "#FFFFFF18",
};

// Legacy aliases. New code uses the role names above. Remove an alias once
// nothing reads it.
function withAliases(r: RoleColors) {
  return {
    ...r,
    fill: r.primary,
    onFill: r.onPrimary,
    danger: r.error,
    paper: r.surface,
    selected: r.primaryContainer,
    ink: r.onSurface,
    blue: r.primary,
    mist: r.surfaceContainerHigh,
    line: r.outlineVariant,
    toastBackground: r.inverseSurface,
    toastInk: r.inverseOnSurface,
    warnBg: r.warningContainer,
    warnBorder: r.warningOutline,
    warnInk: r.onWarningContainer,
    warnIcon: r.warning,
  };
}

export const colors = withAliases(lightRoles);

export type PaletteColors = ReturnType<typeof withAliases>;

export const darkColors: PaletteColors = withAliases(darkRoles);

export type Theme = {
  colors: PaletteColors;
  dark: boolean;
};

export const lightTheme: Theme = { colors, dark: false };
export const darkTheme: Theme = { colors: darkColors, dark: true };

/** State layer opacities from the M3 baseline. */
export const stateLayer = {
  pressed: 0.1,
  dragged: 0.16,
  disabledContainer: 0.12,
  disabledContent: 0.38,
} as const;

/** Spacing in dp. Screen and sheet content uses a 16dp margin. */
export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

/** M3 Expressive shape scale in dp. Use `shape.full` for pills. */
export const shape = {
  none: 0,
  extraSmall: 4,
  small: 8,
  medium: 12,
  large: 16,
  largeIncreased: 20,
  extraLarge: 28,
  full: 999,
} as const;

export const space = {
  corner: shape.large,
  inner: shape.extraSmall,
  seam: spacing.xxs,
  screen: spacing.lg,
  dockClearance: 104,
} as const;

export const radii = {
  sheet: shape.extraLarge,
  pill: 14,
  tile: shape.largeIncreased,
  field: shape.large,
  toast: shape.medium,
  icon: 11,
} as const;

/** M3 type scale. `Emphasized` variants use the Expressive heavier weight. */
export const type = {
  displaySmall: { fontSize: 36, lineHeight: 44, fontWeight: "regular" },
  headlineSmall: { fontSize: 24, lineHeight: 32, fontWeight: "regular" },
  headlineSmallEmphasized: {
    fontSize: 24,
    lineHeight: 32,
    fontWeight: "semibold",
  },
  titleLarge: { fontSize: 22, lineHeight: 28, fontWeight: "regular" },
  titleLargeEmphasized: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: "semibold",
  },
  titleMedium: { fontSize: 16, lineHeight: 24, fontWeight: "medium" },
  titleMediumEmphasized: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: "semibold",
  },
  titleSmall: { fontSize: 14, lineHeight: 20, fontWeight: "medium" },
  bodyLarge: { fontSize: 16, lineHeight: 24, fontWeight: "regular" },
  bodyMedium: { fontSize: 14, lineHeight: 20, fontWeight: "regular" },
  bodySmall: { fontSize: 12, lineHeight: 16, fontWeight: "regular" },
  labelLarge: { fontSize: 14, lineHeight: 20, fontWeight: "medium" },
  labelLargeEmphasized: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "semibold",
  },
  labelMedium: { fontSize: 12, lineHeight: 16, fontWeight: "medium" },
  labelSmall: { fontSize: 11, lineHeight: 16, fontWeight: "medium" },
  // Legacy presets. Migrate to the roles above, then delete.
  brand: { fontSize: 24, lineHeight: 32, fontWeight: "semibold" },
  heading: { fontSize: 16, lineHeight: 24, fontWeight: "semibold" },
  name: { fontSize: 16, lineHeight: 24, fontWeight: "semibold" },
  item: { fontSize: 16, lineHeight: 24, fontWeight: "regular" },
  copy: { fontSize: 14, lineHeight: 20, fontWeight: "regular" },
  meta: { fontSize: 12, lineHeight: 16, fontWeight: "regular" },
} as const;

export const favoriteTones = [
  { light: ["#ebe9ff", "#6546cc"], dark: ["#302c50", "#c3b6ff"] },
  { light: ["#ffebd9", "#b3531b"], dark: ["#462e24", "#ffbd91"] },
  { light: ["#ddf5eb", "#188462"], dark: ["#163c35", "#87dfc3"] },
  { light: ["#e1efff", "#306bb6"], dark: ["#223955", "#a3cdff"] },
  { light: ["#ffe6ed", "#b7406a"], dark: ["#482838", "#ffacc9"] },
] as const;
