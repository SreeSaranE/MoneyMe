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
  danger: string;
  dangerSoft: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  warningBorder: string;
  pill: string;
  backdrop: string;
  canvas: string;
  cardBorderSoft: string;
  inkIsland: string;
  inkIslandText: string;
  inkIslandBorder: string;
  flowPodBg: string;
  flowPodText: string;
  flowPodMuted: string;
  flowPodBorder: string;
  flowPodIconBg: string;
  flowPodIconFg: string;
  avatarBg: string;
  avatarFg: string;
  accentGreen: string;
  accentGreenSoft: string;
  onAccentGreen: string;
}

export const LIGHT_COLORS: ThemeColors = {
  bg: "#FFFFFF",
  surface: "#F1F1F4",
  card: "#FFFFFF",
  text: "#0F0F12",
  textSecondary: "#63636B",
  textTertiary: "#8A8A94",
  separator: "#E4E4E7",
  borderStrong: "#D4D4D8",
  accent: "#2563EB",
  accentSoft: "rgba(37, 99, 235, 0.10)",
  danger: "#DC2626",
  dangerSoft: "rgba(220, 38, 38, 0.10)",
  success: "#128046",
  successSoft: "rgba(18, 128, 70, 0.12)",
  warning: "#B45309",
  warningSoft: "rgba(180, 83, 9, 0.11)",
  warningBorder: "rgba(180, 83, 9, 0.30)",
  pill: "#F1F1F4",
  backdrop: "rgba(17, 17, 19, 0.36)",
  canvas: "#F4F4F6",
  cardBorderSoft: "rgba(10, 10, 11, 0.06)",
  inkIsland: "#0A0A0B",
  inkIslandText: "#FFFFFF",
  inkIslandBorder: "transparent",
  flowPodBg: "#0A0A0B",
  flowPodText: "#FFFFFF",
  flowPodMuted: "#A1A1AA",
  flowPodBorder: "transparent",
  flowPodIconBg: "#FFFFFF",
  flowPodIconFg: "#0A0A0B",
  avatarBg: "#D5E8DA",
  avatarFg: "#164225",
  accentGreen: "#128046",
  accentGreenSoft: "rgba(18, 128, 70, 0.12)",
  onAccentGreen: "#FFFFFF",
};

export const DARK_COLORS: ThemeColors = {
  bg: "#09090B",
  surface: "#25252B",
  card: "#18181C",
  text: "#F4F4F5",
  textSecondary: "#A1A1AA",
  textTertiary: "#7E7E8A",
  separator: "#2C2C33",
  borderStrong: "#3F3F46",
  accent: "#60A5FA",
  accentSoft: "rgba(96, 165, 250, 0.15)",
  danger: "#F87171",
  dangerSoft: "rgba(248, 113, 113, 0.16)",
  success: "#22C55E",
  successSoft: "rgba(34, 197, 94, 0.16)",
  warning: "#FBBF24",
  warningSoft: "rgba(251, 191, 36, 0.15)",
  warningBorder: "rgba(251, 191, 36, 0.35)",
  pill: "#25252B",
  backdrop: "rgba(0, 0, 0, 0.68)",
  canvas: "#09090B",
  cardBorderSoft: "rgba(255, 255, 255, 0.08)",
  inkIsland: "#F4F4F5",
  inkIslandText: "#09090B",
  inkIslandBorder: "transparent",
  flowPodBg: "#0E0E11",
  flowPodText: "#FAFAFA",
  flowPodMuted: "#94949E",
  flowPodBorder: "rgba(255, 255, 255, 0.09)",
  flowPodIconBg: "#F4F4F5",
  flowPodIconFg: "#09090B",
  avatarBg: "#1B3424",
  avatarFg: "#86EFAC",
  accentGreen: "#22C55E",
  accentGreenSoft: "rgba(34, 197, 94, 0.16)",
  onAccentGreen: "#052E16",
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
  pill: 9999,
} as const;

export const FONT_FAMILY = {
  light: "Geist_300Light",
  regular: "Geist_400Regular",
  medium: "Geist_500Medium",
  semiBold: "Geist_600SemiBold",
  bold: "Geist_700Bold",
} as const;

export const TYPOGRAPHY: Record<
  | "heroTitle"
  | "headline"
  | "blockLabel"
  | "rowTitle"
  | "rowSub"
  | "rowAmount"
  | "body"
  | "label",
  TextStyle
> = {
  heroTitle: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.5,
  },
  headline: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.2,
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
};
