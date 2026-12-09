import {
  Pressable,
  StyleSheet,
  Text,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { useTheme } from "@/theme";

import { StatusDot } from "./StatusDot";

export type PillButtonVariant =
  | "primary"
  | "accent"
  | "secondary"
  | "card"
  | "danger"
  | "ghost";

export type PillButtonSize = "sm" | "md" | "lg";

export interface PillButtonProps {
  label: string;
  onPress: () => void;
  variant?: PillButtonVariant;
  size?: PillButtonSize;
  fullWidth?: boolean;
  disabled?: boolean;
  leadingDotColor?: string;
  style?: StyleProp<ViewStyle>;
}

export function PillButton({
  label,
  onPress,
  variant = "primary",
  size = "md",
  fullWidth = false,
  disabled = false,
  leadingDotColor,
  style,
}: PillButtonProps) {
  const { colors, isDark, radii } = useTheme();

  const bgMap: Record<PillButtonVariant, string> = {
    primary: colors.text,
    accent: colors.accent,
    secondary: isDark ? colors.pill : colors.surface,
    card: isDark ? colors.pill : colors.card,
    danger: "transparent",
    ghost: "transparent",
  };

  const fgMap: Record<PillButtonVariant, string> = {
    primary: colors.bg,
    accent: colors.onAccent,
    secondary: colors.text,
    card: colors.text,
    danger: colors.danger,
    ghost: colors.textSecondary,
  };

  const sizeStyle =
    size === "sm"
      ? styles.sizeSm
      : size === "lg"
        ? styles.sizeLg
        : styles.sizeMd;

  const textSize = size === "sm" ? 12 : size === "lg" ? 15 : 14;

  const radius = size === "lg" || size === "sm" ? radii.pill : radii.md;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.base,
        sizeStyle,
        {
          backgroundColor: bgMap[variant],
          borderRadius: radius,
          opacity: disabled ? 0.5 : pressed ? 0.86 : 1,
        },
        fullWidth && styles.fullWidth,
        style,
      ]}
    >
      {leadingDotColor ? <StatusDot size={6} color={leadingDotColor} /> : null}
      <Text
        style={[
          styles.label,
          {
            color: fgMap[variant],
            fontSize: textSize,
          },
        ]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  fullWidth: {
    width: "100%",
  },
  sizeSm: {
    paddingVertical: 5,
    paddingHorizontal: 12,
  },
  sizeMd: {
    height: 38,
    paddingHorizontal: 16,
  },
  sizeLg: {
    height: 48,
    paddingHorizontal: 20,
  },
  label: {
    fontWeight: "600",
  },
});
