import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { useTheme } from "@/theme";

export interface SurfaceCardProps {
  children: ReactNode;
  attention?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function SurfaceCard({
  children,
  attention = false,
  style,
}: SurfaceCardProps) {
  const { colors, isDark, radii, spacing } = useTheme();

  return (
    <View
      style={[
        {
          backgroundColor: colors.card,
          borderWidth: attention ? 1 : StyleSheet.hairlineWidth,
          borderColor: attention ? colors.warningBorder : colors.separator,
          borderRadius: radii.card,
          borderCurve: "continuous",
          paddingVertical: 14,
          paddingHorizontal: spacing.lg,
          marginBottom: spacing.md,
        },
        !isDark && styles.lightShadow,
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  lightShadow: {
    boxShadow: "0px 1px 3px rgba(0, 0, 0, 0.04)",
  },
});
