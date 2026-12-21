import { memo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { CategoryBadge } from "@/components/ui/CategoryIcon";
import { TransferIcon } from "@/components/ui/Icons";
import type { TransactionWithDetails } from "@/data/db/types";
import { useTheme } from "@/theme";
import {
  formatMaskedCurrency,
  formatShortTransactionDate,
  formatSignedAmount,
} from "@/utils/formatters";

interface TransactionRowProps {
  transaction: TransactionWithDetails;
  onPress: (transaction: TransactionWithDetails) => void;
  onPressUncategorizedBadge?: (transaction: TransactionWithDetails) => void;
  hideAmounts?: boolean;
  debitRed?: boolean;
  showTopDivider?: boolean;
  isFirst?: boolean;
  isLast?: boolean;
}

export const TransactionRow = memo(function TransactionRow({
  transaction,
  onPress,
  onPressUncategorizedBadge,
  hideAmounts = false,
  debitRed = false,
  showTopDivider = false,
  isFirst = false,
  isLast = false,
}: TransactionRowProps) {
  const { colors, radii, typography } = useTheme();
  const isCredit = transaction.direction === "credit";
  const isTransfer = transaction.direction === "transfer";
  const isUncategorized = transaction.categoryId === null;

  const amountColor = hideAmounts
    ? colors.textSecondary
    : isTransfer
      ? colors.accent
      : isCredit
        ? colors.success
        : debitRed
          ? colors.danger
          : colors.text;

  const subtitle = isTransfer
    ? "Self Transfer"
    : (transaction.categoryName ?? "Uncategorized");
  const formattedDate = formatShortTransactionDate(transaction.occurredAt);
  const formattedAmount = formatSignedAmount(
    transaction.amountMinor,
    transaction.direction,
    transaction.currency
  );

  return (
    <Pressable
      onPress={() => onPress(transaction)}
      accessibilityRole="button"
      accessibilityLabel={`${transaction.recipientDisplayName}, ${subtitle}, ${formattedDate}, ${
        hideAmounts ? "amount hidden" : formattedAmount
      }`}
      style={({ pressed }) => [
        styles.row,
        showTopDivider && {
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: colors.separator,
        },
        isFirst && styles.firstRow,
        isLast && styles.lastRow,
        pressed && { opacity: 0.75 },
      ]}
    >
      <View style={styles.rowMain}>
        {isTransfer ? (
          <View
            style={[
              styles.transferBadge,
              {
                backgroundColor: colors.accentSoft,
                borderRadius: radii.pill,
                borderWidth: 1,
                borderColor: colors.accent,
              },
            ]}
          >
            <TransferIcon size={19} color={colors.accent} />
          </View>
        ) : isUncategorized && onPressUncategorizedBadge ? (
          <Pressable
            onPress={(e) => {
              e.stopPropagation();
              onPressUncategorizedBadge(transaction);
            }}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={`Quick categorize ${transaction.recipientDisplayName}`}
            style={({ pressed }) => (pressed ? { opacity: 0.7 } : undefined)}
          >
            <CategoryBadge
              icon={transaction.categoryIcon}
              color={transaction.categoryColor}
              size={36}
              uncategorized
            />
          </Pressable>
        ) : (
          <CategoryBadge
            icon={transaction.categoryIcon}
            color={transaction.categoryColor}
            size={36}
            uncategorized={isUncategorized}
          />
        )}
        <View style={styles.textCol}>
          <Text
            style={[typography.rowTitle, { color: colors.text }]}
            numberOfLines={1}
          >
            {transaction.recipientDisplayName}
          </Text>
          <View style={styles.subLineRow}>
            <Text
              style={[
                typography.rowSub,
                styles.categoryText,
                { color: colors.textSecondary },
              ]}
              numberOfLines={1}
            >
              {subtitle}
            </Text>
            <Text
              style={[
                typography.rowSub,
                styles.dateText,
                { color: colors.textSecondary },
              ]}
              numberOfLines={1}
            >
              {" · "}
              {formattedDate}
            </Text>
          </View>
        </View>
      </View>

      <Text
        style={[typography.rowAmount, styles.amountText, { color: amountColor }]}
        numberOfLines={1}
      >
        {formatMaskedCurrency(formattedAmount, hideAmounts, transaction.currency)}
      </Text>
    </Pressable>
  );
});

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
  rowMain: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
    minWidth: 0,
  },
  transferBadge: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  textCol: {
    flex: 1,
    minWidth: 0,
  },
  subLineRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 2,
    minWidth: 0,
  },
  categoryText: {
    flexShrink: 1,
  },
  dateText: {
    flexShrink: 0,
  },
  amountText: {
    flexShrink: 0,
  },
});
