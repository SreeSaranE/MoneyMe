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
  navCapsuleBg: string;
  navCapsuleActive: string;
  navCapsuleInactive: string;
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
  onAccent: "#FFFFFF",
  danger: "#DC2626",
  dangerSoft: "rgba(220, 38, 38, 0.10)",
  onDanger: "#FFFFFF",
  success: "#128046",
  successSoft: "rgba(18, 128, 70, 0.12)",
  warning: "#B45309",
  warningSoft: "rgba(180, 83, 9, 0.11)",
  warningBorder: "rgba(180, 83, 9, 0.30)",
  pill: "#F1F1F4",
  backdrop: "rgba(17, 17, 19, 0.36)",
  navGlass: "rgba(255, 255, 255, 0.94)",
  gpayBg: "rgba(37, 99, 235, 0.10)",
  gpayText: "#2563EB",
  canvas: "#F4F4F6",
  cardBorderSoft: "rgba(10, 10, 11, 0.06)",
  inkIsland: "#0A0A0B",
  inkIslandText: "#FFFFFF",
  inkIslandMuted: "#A1A1AA",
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
  navCapsuleBg: "#0A0A0B",
  navCapsuleActive: "#FFFFFF",
  navCapsuleInactive: "#71717A",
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
  onAccent: "#09090B",
  danger: "#F87171",
  dangerSoft: "rgba(248, 113, 113, 0.16)",
  onDanger: "#09090B",
  success: "#22C55E",
  successSoft: "rgba(34, 197, 94, 0.16)",
  warning: "#FBBF24",
  warningSoft: "rgba(251, 191, 36, 0.15)",
  warningBorder: "rgba(251, 191, 36, 0.35)",
  pill: "#25252B",
  backdrop: "rgba(0, 0, 0, 0.68)",
  navGlass: "rgba(11, 12, 16, 0.94)",
  gpayBg: "rgba(96, 165, 250, 0.15)",
  gpayText: "#60A5FA",
  canvas: "#09090B",
  cardBorderSoft: "rgba(255, 255, 255, 0.08)",
  inkIsland: "#F4F4F5",
  inkIslandText: "#09090B",
  inkIslandMuted: "#52525B",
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
