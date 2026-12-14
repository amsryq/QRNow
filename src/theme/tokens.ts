export const colors = {
  midnight: "#192E51",
  pine: "#1A4949",
  fill: "#2156D8",
  onFill: "#FFFFFF",
  danger: "#B31F45",
  paper: "#F6F7FE",
  surface: "#EAEDF7",
  selected: "#D8E4FF",
  ink: "#14213D",
  secondary: "#56657C",
  blue: "#2156D8",
  mist: "#F2F4F7",
  line: "#E5EBF2",
  scrim: "rgba(4,10,22,0.48)",
  toastBackground: "#14213D",
  toastInk: "#FFFFFF",
  tileBadge: "#FFFFFFAD",
} as const;

export type PaletteColors = Record<keyof typeof colors, string>;

export const darkColors: PaletteColors = {
  midnight: "#223B60",
  pine: "#204B4B",
  paper: "#121822",
  surface: "#202836",
  selected: "#263F65",
  ink: "#F1F6FF",
  secondary: "#B3C2D9",
  blue: "#93BAFF",
  fill: "#305FCC",
  onFill: "#FFFFFF",
  danger: "#C92A54",
  mist: "#212936",
  line: "#303A48",
  scrim: "rgba(4,10,22,0.48)",
  toastBackground: "#14213D",
  toastInk: "#FFFFFF",
  tileBadge: "#FFFFFF18",
};

export type Theme = {
  colors: PaletteColors;
  dark: boolean;
};

export const lightTheme: Theme = { colors, dark: false };
export const darkTheme: Theme = { colors: darkColors, dark: true };

export const space = {
  edge: 20,
  gap: 12,
  tap: 44,
  corner: 16,
  inner: 4,
  seam: 2,
} as const;

export const radii = {
  sheet: 28,
  pill: 26,
  tile: 19,
  card: 16,
  field: 14,
  toast: 14,
  icon: 11,
  row: 4,
  handle: 3,
} as const;

export const type = {
  brand: { fontSize: 24, lineHeight: 34, fontWeight: "bold" },
  heading: { fontSize: 18, lineHeight: 28, fontWeight: "bold" },
  name: { fontSize: 16, lineHeight: 23, fontWeight: "bold" },
  item: { fontSize: 16, lineHeight: 24, fontWeight: "medium" },
  copy: { fontSize: 14, lineHeight: 21, fontWeight: "medium" },
  meta: { fontSize: 13, lineHeight: 19, fontWeight: "medium" },
} as const;

export const favoriteTones = [
  { light: ["#ebe9ff", "#6546cc"], dark: ["#302c50", "#c3b6ff"] },
  { light: ["#ffebd9", "#b3531b"], dark: ["#462e24", "#ffbd91"] },
  { light: ["#ddf5eb", "#188462"], dark: ["#163c35", "#87dfc3"] },
  { light: ["#e1efff", "#306bb6"], dark: ["#223955", "#a3cdff"] },
  { light: ["#ffe6ed", "#b7406a"], dark: ["#482838", "#ffacc9"] },
] as const;
