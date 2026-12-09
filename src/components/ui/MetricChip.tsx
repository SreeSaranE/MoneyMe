import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";

import { useTheme } from "@/theme";

import { StatusDot, type StatusDotTone } from "./StatusDot";

export interface MetricChipProps {
  value: string | number;
  label: string;
  dotTone?: StatusDotTone;
  dotColor?: string;
  style?: StyleProp<ViewStyle>;
}

export function MetricChip({
  value,
  label,
  dotTone,
  dotColor,
  style,
}: MetricChipProps) {
  const { colors, radii } = useTheme();

  return (
    <View
      style={[
        styles.chip,
        {
          backgroundColor: colors.pill,
          borderRadius: radii.pill,
        },
        style,
      ]}
    >
      {dotTone || dotColor ? (
        <StatusDot size={8} tone={dotTone} color={dotColor} />
      ) : null}
      <Text style={[styles.text, { color: colors.textSecondary }]}>
        <Text style={[styles.value, { color: colors.text }]}>{value}</Text>{" "}
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 5,
    paddingHorizontal: 10,
  },
  text: {
    fontSize: 12,
    fontWeight: "500",
  },
  value: {
    fontWeight: "600",
  },
});
