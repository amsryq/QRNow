import { createContext } from "react";
import { lightTheme } from "../../theme/tokens";
import type { Theme } from "../../theme/tokens";

export const ThemeContext = createContext<Theme>(lightTheme);

export const row = {
  flexDirection: "row" as const,
  alignItems: "center" as const,
  gap: 10,
};
