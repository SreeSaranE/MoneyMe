import type { TextStyle } from "react-native";

export interface ThemeColors {
  bg: string;
  surface: string;
  card: string;
  text: string;
  textSecondary: string;
  textTertiary: string;
  separator: string;
  accent: string;
  onAccent: string;
  danger: string;
  onDanger: string;
  success: string;
  warning: string;
  pill: string;
  backdrop: string;
  gpayBg: string;
  gpayText: string;
}

export const LIGHT_COLORS: ThemeColors = {
  bg: "#FFFFFF",
  surface: "#F4F4F5",
  card: "#FFFFFF",
  text: "#111113",
  textSecondary: "#6B6B73",
  textTertiary: "#9A9AA2",
  separator: "#E4E4E7",
  accent: "#2563EB",
  onAccent: "#FFFFFF",
  danger: "#DC2626",
  onDanger: "#FFFFFF",
  success: "#059669",
  warning: "#D97706",
  pill: "#EFEFF1",
  backdrop: "rgba(17, 17, 19, 0.36)",
  gpayBg: "#E8F0FE",
  gpayText: "#1A73E8",
};

export const DARK_COLORS: ThemeColors = {
  bg: "#0B0C10",
  surface: "#18181B",
  card: "#18181B",
  text: "#F4F4F5",
  textSecondary: "#A1A1AA",
  textTertiary: "#71717A",
  separator: "#27272A",
  accent: "#60A5FA",
  onAccent: "#0B0C10",
  danger: "#F87171",
  onDanger: "#0B0C10",
  success: "#34D399",
  warning: "#FBBF24",
  pill: "#222227",
  backdrop: "rgba(0, 0, 0, 0.56)",
  gpayBg: "rgba(96, 165, 250, 0.18)",
  gpayText: "#60A5FA",
};

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  screenX: 20,
  xl: 24,
  screenBottom: 64,
} as const;

export const RADII = {
  xs: 6,
  sm: 8,
  md: 10,
  lg: 12,
  xl: 14,
  card: 18,
  sheet: 24,
  sheetLg: 28,
  pill: 9999,
} as const;

export const TYPOGRAPHY: Record<
  | "heroKpi"
  | "heroKpiDecimals"
  | "heroTitle"
  | "heroGreeting"
  | "bentoValue"
  | "bentoTitle"
  | "bentoCaption"
  | "blockLabel"
  | "rowTitle"
  | "rowSub"
  | "rowAmount"
  | "body"
  | "caption",
  TextStyle
> = {
  heroKpi: {
    fontSize: 52,
    fontWeight: "300",
    lineHeight: 58,
    letterSpacing: -2,
    fontVariant: ["tabular-nums"],
  },
  heroKpiDecimals: {
    fontSize: 28,
    fontWeight: "300",
    fontVariant: ["tabular-nums"],
  },
  heroTitle: {
    fontSize: 30,
    fontWeight: "600",
    lineHeight: 36,
    letterSpacing: -0.75,
  },
  heroGreeting: {
    fontSize: 26,
    fontWeight: "600",
    lineHeight: 32,
    letterSpacing: -0.6,
  },
  bentoValue: {
    fontSize: 26,
    fontWeight: "400",
    letterSpacing: -0.8,
    fontVariant: ["tabular-nums"],
  },
  bentoTitle: {
    fontSize: 14,
    fontWeight: "500",
  },
  bentoCaption: {
    fontSize: 12,
    fontWeight: "400",
  },
  blockLabel: {
    fontSize: 12,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: "600",
  },
  rowSub: {
    fontSize: 12,
    fontWeight: "400",
  },
  rowAmount: {
    fontSize: 15,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  body: {
    fontSize: 14,
    fontWeight: "400",
    lineHeight: 20,
  },
  caption: {
    fontSize: 12,
    fontWeight: "500",
  },
};
