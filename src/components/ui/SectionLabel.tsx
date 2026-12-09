import { Text, type StyleProp, type TextStyle } from "react-native";

import { useTheme } from "@/theme";

export interface SectionLabelProps {
  children: string;
  style?: StyleProp<TextStyle>;
}

export function SectionLabel({ children, style }: SectionLabelProps) {
  const { colors, typography } = useTheme();

  return (
    <Text
      style={[
        typography.blockLabel,
        {
          color: colors.textTertiary,
          marginTop: 20,
          marginBottom: 10,
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}
