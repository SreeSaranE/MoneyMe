import {
  createContext,
  useContext,
  useMemo,
  type ReactNode,
} from "react";
import { useColorScheme } from "react-native";
import { StatusBar } from "expo-status-bar";

import { useTransactionStore } from "@/store/useTransactionStore";

import {
  DARK_COLORS,
  FONT_FAMILY,
  LIGHT_COLORS,
  RADII,
  SPACING,
  TYPOGRAPHY,
  type ThemeColors,
} from "./tokens";

export interface ThemeContextValue {
  colors: ThemeColors;
  isDark: boolean;
  spacing: typeof SPACING;
  radii: typeof RADII;
  typography: typeof TYPOGRAPHY;
  fonts: typeof FONT_FAMILY;
}

const DEFAULT_THEME_VALUE: ThemeContextValue = {
  colors: LIGHT_COLORS,
  isDark: false,
  spacing: SPACING,
  radii: RADII,
  typography: TYPOGRAPHY,
  fonts: FONT_FAMILY,
};

const ThemeContext = createContext<ThemeContextValue>(DEFAULT_THEME_VALUE);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const systemScheme = useColorScheme();
  const themePreference = useTransactionStore((s) => s.themePreference);
  const isDark =
    themePreference === "system"
      ? systemScheme === "dark"
      : themePreference === "dark";

  const value = useMemo<ThemeContextValue>(
    () => ({
      colors: isDark ? DARK_COLORS : LIGHT_COLORS,
      isDark,
      spacing: SPACING,
      radii: RADII,
      typography: TYPOGRAPHY,
      fonts: FONT_FAMILY,
    }),
    [isDark]
  );

  return (
    <ThemeContext.Provider value={value}>
      <StatusBar style={isDark ? "light" : "dark"} />
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
