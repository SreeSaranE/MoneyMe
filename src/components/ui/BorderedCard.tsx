import type { ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";

import { useTheme } from "@/theme";

export interface BorderedCardProps {
  children: ReactNode;
  warning?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function BorderedCard({
  children,
  warning = false,
  style,
}: BorderedCardProps) {
  const { colors, radii, spacing } = useTheme();

  return (
    <View
      style={[
        {
          backgroundColor: colors.card,
          borderWidth: 1,
          borderColor: warning ? colors.warningBorder : colors.separator,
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
