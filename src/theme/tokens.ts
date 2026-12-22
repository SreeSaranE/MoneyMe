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
  canvas: string;
  cardBorderSoft: string;
  inkIsland: string;
  inkIslandText: string;
  inkIslandMuted: string;
  inkIslandBorder: string;
  avatarBg: string;
  avatarFg: string;
  accentGreen: string;
  navCapsuleBg: string;
  navCapsuleActive: string;
  navCapsuleInactive: string;
}

export const LIGHT_COLORS: ThemeColors = {
  bg: "#FFFFFF",
  surface: "#F4F4F5",
  card: "#FFFFFF",
  text: "#111113",
  textSecondary: "#6B6B73",
  textTertiary: "#6D6D76",
  separator: "#E4E4E7",
  borderStrong: "#D4D4D8",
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
  pill: "#F4F4F5",
  backdrop: "rgba(17, 17, 19, 0.28)",
  navGlass: "rgba(255, 255, 255, 0.94)",
  gpayBg: "rgba(37, 99, 235, 0.10)",
  gpayText: "#2563EB",
  canvas: "#F4F4F6",
  cardBorderSoft: "rgba(10, 10, 11, 0.05)",
  inkIsland: "#0A0A0B",
  inkIslandText: "#FFFFFF",
  inkIslandMuted: "#A1A1AA",
  inkIslandBorder: "transparent",
  avatarBg: "#D5E8DA",
  avatarFg: "#1C4529",
  accentGreen: "#16B364",
  navCapsuleBg: "#0A0A0B",
  navCapsuleActive: "#FFFFFF",
  navCapsuleInactive: "#71717A",
};

export const DARK_COLORS: ThemeColors = {
  bg: "#0B0C10",
  surface: "#18181B",
  card: "#1F1F24",
  text: "#F4F4F5",
  textSecondary: "#A1A1AA",
  textTertiary: "#8E8E93",
  separator: "#27272A",
  borderStrong: "#3F3F46",
  accent: "#60A5FA",
  accentSoft: "rgba(96, 165, 250, 0.14)",
  onAccent: "#0B0C10",
  danger: "#F87171",
  dangerSoft: "rgba(248, 113, 113, 0.14)",
  onDanger: "#0B0C10",
  success: "#34D399",
  successSoft: "rgba(52, 211, 153, 0.14)",
  warning: "#FBBF24",
  warningSoft: "rgba(251, 191, 36, 0.14)",
  warningBorder: "rgba(251, 191, 36, 0.35)",
  pill: "#18181B",
  backdrop: "rgba(0, 0, 0, 0.62)",
  navGlass: "rgba(11, 12, 16, 0.94)",
  gpayBg: "rgba(96, 165, 250, 0.14)",
  gpayText: "#60A5FA",
  canvas: "#09090B",
  cardBorderSoft: "rgba(255, 255, 255, 0.06)",
  inkIsland: "#000000",
  inkIslandText: "#FAFAFA",
  inkIslandMuted: "#8E8E96",
  inkIslandBorder: "rgba(255, 255, 255, 0.08)",
  avatarBg: "#1F3527",
  avatarFg: "#8EE2A6",
  accentGreen: "#22C55E",
  navCapsuleBg: "#1C1C20",
  navCapsuleActive: "#FFFFFF",
  navCapsuleInactive: "#7B7B85",
};

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  screenX: 16,
  xl: 24,
  screenBottom: 64,
} as const;

export const RADII = {
  xs: 6,
  sm: 8,
  md: 12,
  lg: 12,
  xl: 16,
  card: 12,
  sheet: 24,
  sheetLg: 24,
  pill: 9999,
} as const;

export const GEIST_FONT_FAMILY = {
  light: "Geist_300Light",
  regular: "Geist_400Regular",
  medium: "Geist_500Medium",
  semiBold: "Geist_600SemiBold",
  bold: "Geist_700Bold",
} as const;

export const FONT_FAMILY = GEIST_FONT_FAMILY;

export const TYPOGRAPHY: Record<
  | "heroKpi"
  | "heroKpiDecimals"
  | "heroTitle"
  | "heroGreeting"
  | "headline"
  | "bentoValue"
  | "bentoTitle"
  | "bentoCaption"
  | "blockLabel"
  | "rowTitle"
  | "rowSub"
  | "rowAmount"
  | "body"
  | "label"
  | "caption",
  TextStyle
> = {
  heroKpi: {
    fontFamily: FONT_FAMILY.light,
    fontSize: 48,
    lineHeight: 56,
    letterSpacing: -1.8,
    fontVariant: ["tabular-nums"],
  },
  heroKpiDecimals: {
    fontFamily: FONT_FAMILY.light,
    fontSize: 26,
    lineHeight: 34,
    fontVariant: ["tabular-nums"],
  },
  heroTitle: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.5,
  },
  heroGreeting: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 24,
    lineHeight: 30,
    letterSpacing: -0.5,
  },
  headline: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.2,
  },
  bentoValue: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 24,
    lineHeight: 30,
    letterSpacing: -0.6,
    fontVariant: ["tabular-nums"],
  },
  bentoTitle: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 13,
    lineHeight: 18,
  },
  bentoCaption: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12,
    lineHeight: 16,
  },
  blockLabel: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 12,
    lineHeight: 16,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  rowTitle: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 15.5,
    lineHeight: 22,
  },
  rowSub: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13,
    lineHeight: 18,
  },
  rowAmount: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 15,
    lineHeight: 22,
    fontVariant: ["tabular-nums"],
  },
  body: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 15,
    lineHeight: 22,
  },
  label: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 15,
    lineHeight: 20,
  },
  caption: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13,
    lineHeight: 18,
  },
};
