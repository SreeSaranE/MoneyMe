import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { useTheme } from "@/theme";

export interface SurfaceCardProps {
  children: ReactNode;
  soft?: boolean;
  attention?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function SurfaceCard({
  children,
  soft = false,
  attention = false,
  style,
}: SurfaceCardProps) {
  const { colors, isDark, radii, spacing } = useTheme();

  return (
    <View
      style={[
        {
          backgroundColor: soft ? colors.surface : colors.card,
          borderWidth: soft
            ? 0
            : attention
              ? 1
              : StyleSheet.hairlineWidth,
          borderColor: soft
            ? "transparent"
            : attention
              ? colors.warningBorder
              : colors.separator,
          borderRadius: radii.card,
          borderCurve: "continuous",
          paddingVertical: 14,
          paddingHorizontal: spacing.lg,
          marginBottom: spacing.md,
        },
        !soft && !isDark && styles.lightShadow,
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  lightShadow: {
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
});
