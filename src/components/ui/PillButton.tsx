import { memo, type ReactNode } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { FONT_FAMILY, useTheme } from "@/theme";

export type PillButtonVariant = "primary" | "secondary";

export type PillButtonSize = "sm" | "md" | "lg";

export interface PillButtonProps {
  label: string;
  onPress: () => void;
  variant?: PillButtonVariant;
  size?: PillButtonSize;
  fullWidth?: boolean;
  disabled?: boolean;
  leading?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

export const PillButton = memo(function PillButton({
  label,
  onPress,
  variant = "primary",
  size = "md",
  fullWidth = false,
  disabled = false,
  leading,
  style,
}: PillButtonProps) {
  const { colors, radii } = useTheme();

  const bgMap: Record<PillButtonVariant, string> = {
    primary: colors.text,
    secondary: colors.surface,
  };

  const fgMap: Record<PillButtonVariant, string> = {
    primary: colors.bg,
    secondary: colors.text,
  };

  const sizeStyle =
    size === "sm"
      ? styles.sizeSm
      : size === "lg"
        ? styles.sizeLg
        : styles.sizeMd;

  const textSize = size === "sm" ? 12.5 : size === "lg" ? 15.5 : 14.5;

  const textLineHeight = size === "sm" ? 17 : size === "lg" ? 21 : 20;

  const radius = size === "sm" ? radii.pill : radii.md;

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
          borderRadius: radius,
          borderCurve: "continuous",
          opacity: disabled ? 0.5 : pressed ? 0.86 : 1,
        },
        fullWidth && styles.fullWidth,
        style,
      ]}
    >
      {leading ?? null}
      <Text
        style={[
          styles.label,
          {
            color: fgMap[variant],
            fontSize: textSize,
            lineHeight: textLineHeight,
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
    maxWidth: "100%",
  },
  fullWidth: {
    width: "100%",
  },
  sizeSm: {
    minHeight: 32,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  sizeMd: {
    height: 40,
    paddingHorizontal: 16,
  },
  sizeLg: {
    height: 50,
    paddingHorizontal: 20,
  },
  label: {
    fontFamily: FONT_FAMILY.semiBold,
    flexShrink: 1,
  },
});
