import { memo } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { FONT_FAMILY, useTheme } from "@/theme";

import { StatusDot } from "./StatusDot";

export type PillButtonVariant =
  | "primary"
  | "secondary"
  | "card"
  | "outline"
  | "danger"
  | "dangerText"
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

export const PillButton = memo(function PillButton({
  label,
  onPress,
  variant = "primary",
  size = "md",
  fullWidth = false,
  disabled = false,
  leadingDotColor,
  style,
}: PillButtonProps) {
  const { colors, radii } = useTheme();

  const bgMap: Record<PillButtonVariant, string> = {
    primary: colors.text,
    secondary: colors.surface,
    card: colors.surface,
    outline: "transparent",
    danger: colors.dangerSoft,
    dangerText: "transparent",
    ghost: "transparent",
  };

  const fgMap: Record<PillButtonVariant, string> = {
    primary: colors.bg,
    secondary: colors.text,
    card: colors.text,
    outline: colors.text,
    danger: colors.danger,
    dangerText: colors.danger,
    ghost: colors.textSecondary,
  };

  const sizeStyle =
    size === "sm"
      ? styles.sizeSm
      : size === "lg"
        ? styles.sizeLg
        : variant === "dangerText"
          ? styles.sizeDangerText
          : variant === "outline"
            ? styles.sizeOutlineMd
            : styles.sizeMd;

  const textSize =
    size === "sm"
      ? 12
      : size === "lg"
        ? 14.5
        : variant === "dangerText"
          ? 13.5
          : 14;

  const radius =
    size === "lg" || size === "sm" || variant === "outline"
      ? radii.pill
      : radii.sm;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.base,
        sizeStyle,
        {
          backgroundColor: bgMap[variant],
          borderColor:
            variant === "outline" ? colors.borderStrong : "transparent",
          borderWidth: variant === "outline" ? 1 : 0,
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
});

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
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  sizeMd: {
    height: 38,
    paddingHorizontal: 16,
  },
  sizeOutlineMd: {
    height: 44,
    paddingHorizontal: 18,
  },
  sizeDangerText: {
    height: 40,
    paddingHorizontal: 16,
  },
  sizeLg: {
    height: 48,
    paddingHorizontal: 20,
  },
  label: {
    fontFamily: FONT_FAMILY.semiBold,
  },
});
