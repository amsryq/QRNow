import { createContext, useContext } from "react";
import type { ReactNode } from "react";
import { lightTheme } from "./tokens";
import type { PaletteColors, Theme } from "./tokens";

const ThemeContext = createContext<Theme>(lightTheme);

export function ThemeProvider({
  theme,
  children,
}: {
  theme: Theme;
  children: ReactNode;
}) {
  return (
    <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): Theme {
  return useContext(ThemeContext);
}

export function useColors(): PaletteColors {
  return useContext(ThemeContext).colors;
}
