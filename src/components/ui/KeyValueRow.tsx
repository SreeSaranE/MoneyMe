import { StyleSheet, Text, View } from "react-native";

import { useTheme } from "@/theme";

export interface KeyValueRowProps {
  label: string;
  value: string;
  valueColor?: string;
  showTopDivider?: boolean;
  isFirst?: boolean;
  isLast?: boolean;
}

export function KeyValueRow({
  label,
  value,
  valueColor,
  showTopDivider = false,
  isFirst = false,
  isLast = false,
}: KeyValueRowProps) {
  const { colors } = useTheme();

  return (
    <View
      style={[
        styles.row,
        showTopDivider && {
          borderTopWidth: 1,
          borderTopColor: colors.separator,
        },
        isFirst && styles.firstRow,
        isLast && styles.lastRow,
      ]}
    >
      <Text style={[styles.key, { color: colors.textSecondary }]}>{label}</Text>
      <Text
        style={[
          styles.val,
          { color: valueColor ?? colors.text },
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 10,
    gap: 12,
  },
  firstRow: {
    paddingTop: 0,
  },
  lastRow: {
    paddingBottom: 0,
  },
  key: {
    fontSize: 14,
  },
  val: {
    fontSize: 14,
    fontWeight: "500",
    fontVariant: ["tabular-nums"],
  },
});
