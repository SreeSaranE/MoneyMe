import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { FONT_FAMILY, useTheme } from "@/theme";

import { ChevronIcon } from "./Icons";

export interface TopBarProps {
  variant?: "brand" | "title" | "back";
  title?: string;
  onBack?: () => void;
  right?: ReactNode;
}

export function TopBar({
  variant = "brand",
  title,
  onBack,
  right,
}: TopBarProps) {
  const { colors, radii } = useTheme();

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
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
      ) : variant === "title" ? (
        <Text
          style={[styles.brandTitle, styles.titleTruncate, { color: colors.text }]}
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
          <Text style={[styles.brandTitle, { color: colors.text }]}>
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
    height: 50,
    paddingHorizontal: 18,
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
    width: 22,
    height: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  brandMarkText: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 11,
    letterSpacing: -0.5,
  },
  brandTitle: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 15,
    letterSpacing: -0.3,
  },
  titleTruncate: {
    flexShrink: 1,
  },
  backBtn: {
    height: 36,
    paddingHorizontal: 10,
    paddingLeft: 4,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  backText: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 14,
  },
  right: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
});
