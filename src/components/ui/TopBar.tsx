import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useTheme } from "@/theme";

import { ChevronIcon } from "./Icons";

export interface TopBarProps {
  variant?: "brand" | "back";
  onBack?: () => void;
  right?: ReactNode;
}

export function TopBar({ variant = "brand", onBack, right }: TopBarProps) {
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
              borderRadius: radii.md,
              backgroundColor: pressed ? colors.surface : "transparent",
            },
          ]}
        >
          <ChevronIcon size={14} color={colors.text} direction="left" />
          <Text style={[styles.backText, { color: colors.text }]}>Back</Text>
        </Pressable>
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
    height: 52,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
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
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: -0.5,
  },
  brandTitle: {
    fontSize: 15,
    fontWeight: "600",
    letterSpacing: -0.3,
  },
  backBtn: {
    height: 36,
    paddingHorizontal: 10,
    paddingLeft: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  backText: {
    fontSize: 14,
    fontWeight: "500",
  },
  right: {
    flexDirection: "row",
    alignItems: "center",
  },
});
