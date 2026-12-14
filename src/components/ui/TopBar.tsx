import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { FONT_FAMILY, useTheme } from "@/theme";

import { ChevronIcon } from "./Icons";

export interface TopBarProps {
  variant?: "brand" | "title" | "back" | "none";
  title?: string;
  onBack?: () => void;
  right?: ReactNode;
  bordered?: boolean;
}

export function TopBar({
  variant = "brand",
  title,
  onBack,
  right,
  bordered,
}: TopBarProps) {
  const { colors, radii, spacing, typography } = useTheme();
  const showBorder = bordered ?? variant === "back";

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.bg,
          paddingHorizontal: spacing.screenX,
          borderBottomWidth: showBorder ? StyleSheet.hairlineWidth : 0,
          borderBottomColor: colors.separator,
        },
      ]}
    >
      {variant === "back" ? (
        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={({ pressed }) => [
            styles.backBtn,
            {
              borderRadius: radii.sm,
              backgroundColor: pressed ? colors.surface : "transparent",
            },
          ]}
        >
          <ChevronIcon size={14} color={colors.text} direction="left" />
          <Text style={[styles.backText, { color: colors.text }]}>Back</Text>
        </Pressable>
      ) : variant === "none" ? (
        <View />
      ) : variant === "title" ? (
        <Text
          style={[typography.headline, styles.titleTruncate, { color: colors.text }]}
          numberOfLines={1}
        >
          {title ?? ""}
        </Text>
      ) : (
        <View style={styles.brandRow}>
          <View
            style={[
              styles.brandMark,
              {
                backgroundColor: colors.text,
                borderRadius: radii.xs,
              },
            ]}
          >
            <Text style={[styles.brandMarkText, { color: colors.bg }]}>M</Text>
          </View>
          <Text style={[typography.headline, { color: colors.text }]}>
            MoneyMe
          </Text>
        </View>
      )}

      <View style={styles.right}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  brandMark: {
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  brandMarkText: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: -0.5,
  },
  titleTruncate: {
    flexShrink: 1,
  },
  backBtn: {
    minHeight: 44,
    marginLeft: -4,
    paddingHorizontal: 10,
    paddingLeft: 4,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  backText: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 15,
    lineHeight: 20,
  },
  right: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
});
