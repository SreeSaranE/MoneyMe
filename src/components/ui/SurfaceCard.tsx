import type { ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";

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
  const { colors, radii, spacing } = useTheme();

  return (
    <View
      style={[
        {
          backgroundColor: soft ? colors.surface : colors.card,
          borderWidth: 1,
          borderColor: soft
            ? "transparent"
            : attention
              ? colors.warningBorder
              : colors.separator,
          borderRadius: radii.card,
          paddingVertical: 14,
          paddingHorizontal: spacing.lg,
          marginBottom: spacing.md,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}
