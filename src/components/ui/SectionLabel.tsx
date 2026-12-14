import { Text, type StyleProp, type TextStyle } from "react-native";

import { useTheme } from "@/theme";

export interface SectionLabelProps {
  children: string;
  tight?: boolean;
  style?: StyleProp<TextStyle>;
}

export function SectionLabel({
  children,
  tight = false,
  style,
}: SectionLabelProps) {
  const { colors, typography } = useTheme();

  return (
    <Text
      style={[
        typography.blockLabel,
        {
          color: colors.textTertiary,
          marginLeft: 4,
          marginTop: tight ? 4 : 18,
          marginBottom: 8,
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}
