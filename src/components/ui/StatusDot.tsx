import { View, type StyleProp, type ViewStyle } from "react-native";

import { useTheme } from "@/theme";

export type StatusDotTone =
  | "success"
  | "warning"
  | "danger"
  | "accent"
  | "muted";

export interface StatusDotProps {
  size?: number;
  tone?: StatusDotTone;
  color?: string;
  style?: StyleProp<ViewStyle>;
}

export function StatusDot({
  size = 8,
  tone = "muted",
  color,
  style,
}: StatusDotProps) {
  const { colors, radii } = useTheme();

  const toneColorMap: Record<StatusDotTone, string> = {
    success: colors.success,
    warning: colors.warning,
    danger: colors.danger,
    accent: colors.accent,
    muted: colors.textTertiary,
  };

  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: radii.pill,
          backgroundColor: color ?? toneColorMap[tone],
        },
        style,
      ]}
    />
  );
}
