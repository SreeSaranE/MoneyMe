import type { TextStyle } from "react-native";

export interface ThemeColors {
  bg: string;
  surface: string;
  card: string;
  text: string;
  textSecondary: string;
  textTertiary: string;
  separator: string;
  borderStrong: string;
  accent: string;
  accentSoft: string;
  onAccent: string;
  danger: string;
  dangerSoft: string;
  onDanger: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  warningBorder: string;
  pill: string;
  backdrop: string;
  navGlass: string;
  gpayBg: string;
  gpayText: string;
}

export const LIGHT_COLORS: ThemeColors = {
  bg: "#FAFAFA",
  surface: "#F2F2F4",
  card: "#FFFFFF",
  text: "#111113",
  textSecondary: "#63636B",
  textTertiary: "#9696A0",
  separator: "rgba(17, 17, 19, 0.08)",
  borderStrong: "rgba(17, 17, 19, 0.14)",
  accent: "#2563EB",
  accentSoft: "rgba(37, 99, 235, 0.10)",
  onAccent: "#FFFFFF",
  danger: "#DC2626",
  dangerSoft: "rgba(220, 38, 38, 0.10)",
  onDanger: "#FFFFFF",
  success: "#059669",
  successSoft: "rgba(5, 150, 105, 0.11)",
  warning: "#D97706",
  warningSoft: "rgba(217, 119, 6, 0.12)",
  warningBorder: "rgba(217, 119, 6, 0.35)",
  pill: "#F2F2F4",
  backdrop: "rgba(17, 17, 19, 0.28)",
  navGlass: "rgba(250, 250, 250, 0.92)",
  gpayBg: "rgba(37, 99, 235, 0.10)",
  gpayText: "#2563EB",
};

export const DARK_COLORS: ThemeColors = {
  bg: "#0A0A0D",
  surface: "#16161A",
  card: "#1C1C21",
  text: "#F5F5F7",
  textSecondary: "#9E9EA8",
  textTertiary: "#686873",
  separator: "rgba(255, 255, 255, 0.08)",
  borderStrong: "rgba(255, 255, 255, 0.16)",
  accent: "#60A5FA",
  accentSoft: "rgba(96, 165, 250, 0.14)",
  onAccent: "#0A0A0D",
  danger: "#F87171",
  dangerSoft: "rgba(248, 113, 113, 0.14)",
  onDanger: "#0A0A0D",
  success: "#34D399",
  successSoft: "rgba(52, 211, 153, 0.14)",
  warning: "#FBBF24",
  warningSoft: "rgba(251, 191, 36, 0.14)",
  warningBorder: "rgba(251, 191, 36, 0.35)",
  pill: "#16161A",
  backdrop: "rgba(0, 0, 0, 0.62)",
  navGlass: "rgba(10, 10, 13, 0.92)",
  gpayBg: "rgba(96, 165, 250, 0.14)",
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
  sm: 10,
  md: 14,
  lg: 14,
  xl: 16,
  card: 20,
  sheet: 28,
  sheetLg: 28,
  pill: 9999,
} as const;

export const INTER_FONT_FAMILY = {
  light: "Inter_300Light",
  regular: "Inter_400Regular",
  medium: "Inter_500Medium",
  semiBold: "Inter_600SemiBold",
  bold: "Inter_700Bold",
} as const;

export const POPPINS_FONT_FAMILY = {
  light: "Poppins_300Light",
  regular: "Poppins_400Regular",
  medium: "Poppins_500Medium",
  semiBold: "Poppins_600SemiBold",
  bold: "Poppins_700Bold",
} as const;

export const FONT_FAMILY = POPPINS_FONT_FAMILY;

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
    fontFamily: FONT_FAMILY.light,
    fontSize: 48,
    lineHeight: 54,
    letterSpacing: -2,
    fontVariant: ["tabular-nums"],
  },
  heroKpiDecimals: {
    fontFamily: FONT_FAMILY.light,
    fontSize: 26,
    fontVariant: ["tabular-nums"],
  },
  heroTitle: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.7,
  },
  heroGreeting: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 24,
    lineHeight: 30,
    letterSpacing: -0.55,
  },
  bentoValue: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 24,
    letterSpacing: -0.7,
    fontVariant: ["tabular-nums"],
  },
  bentoTitle: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 12.5,
  },
  bentoCaption: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 11.5,
  },
  blockLabel: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 11,
    textTransform: "uppercase",
    letterSpacing: 0.65,
  },
  rowTitle: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 14.5,
  },
  rowSub: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12,
  },
  rowAmount: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 14.5,
    fontVariant: ["tabular-nums"],
  },
  body: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 14,
    lineHeight: 20,
  },
  caption: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 12,
  },
};
