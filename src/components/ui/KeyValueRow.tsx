import { StyleSheet, Text, View } from "react-native";

import { FONT_FAMILY, useTheme } from "@/theme";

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
          borderTopWidth: StyleSheet.hairlineWidth,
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
        numberOfLines={2}
      >
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 11,
    gap: 12,
  },
  firstRow: {
    paddingTop: 2,
  },
  lastRow: {
    paddingBottom: 2,
  },
  key: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 14,
    lineHeight: 20,
    flexShrink: 0,
  },
  val: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 14,
    lineHeight: 20,
    fontVariant: ["tabular-nums"],
    flexShrink: 1,
    textAlign: "right",
  },
});
