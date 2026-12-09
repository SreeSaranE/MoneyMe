import { Pressable, StyleSheet, Text, View } from "react-native";

import { StatusDot } from "@/components/ui/StatusDot";
import type { TransactionWithDetails } from "@/data/db/types";
import { useTheme } from "@/theme";
import {
  formatShortTransactionDate,
  formatSignedAmount,
} from "@/utils/formatters";

interface TransactionRowProps {
  transaction: TransactionWithDetails;
  onPress: (transaction: TransactionWithDetails) => void;
  showTopDivider?: boolean;
  isFirst?: boolean;
  isLast?: boolean;
}

export function TransactionRow({
  transaction,
  onPress,
  showTopDivider = false,
  isFirst = false,
  isLast = false,
}: TransactionRowProps) {
  const { colors, typography } = useTheme();
  const isCredit = transaction.direction === "credit";
  const isUncategorized = transaction.categoryId === null;

  const dotColor = isUncategorized
    ? colors.warning
    : (transaction.categoryColor ?? colors.textTertiary);

  return (
    <Pressable
      onPress={() => onPress(transaction)}
      style={({ pressed }) => [
        styles.row,
        showTopDivider && {
          borderTopWidth: 1,
          borderTopColor: colors.separator,
        },
        isFirst && styles.firstRow,
        isLast && styles.lastRow,
        pressed && { opacity: 0.72 },
      ]}
    >
      <View style={styles.leftColumn}>
        <View style={styles.titleLine}>
          <StatusDot size={8} color={dotColor} />
          <Text
            style={[typography.rowTitle, { color: colors.text, flexShrink: 1 }]}
            numberOfLines={1}
          >
            {transaction.recipientDisplayName}
          </Text>
        </View>
        <Text
          style={[
            typography.rowSub,
            styles.subLine,
            { color: colors.textSecondary },
          ]}
          numberOfLines={1}
        >
          {transaction.categoryName ?? "Uncategorized"} ·{" "}
          {formatShortTransactionDate(transaction.occurredAt)}
        </Text>
      </View>

      <Text
        style={[
          typography.rowAmount,
          { color: isCredit ? colors.success : colors.text },
        ]}
      >
        {formatSignedAmount(
          transaction.amountMinor,
          transaction.direction,
          transaction.currency
        )}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
    gap: 12,
  },
  firstRow: {
    paddingTop: 2,
  },
  lastRow: {
    paddingBottom: 2,
  },
  leftColumn: {
    flex: 1,
    minWidth: 0,
  },
  titleLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  subLine: {
    marginLeft: 16,
    marginTop: 2,
  },
});
