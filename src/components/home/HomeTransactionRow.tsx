import { memo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { CategoryBadge } from "@/components/ui/CategoryIcon";
import { IncomeIcon, TransferIcon } from "@/components/ui/Icons";
import type { TransactionWithDetails } from "@/data/db/types";
import { useTheme } from "@/theme";
import { FONT_FAMILY } from "@/theme/tokens";
import {
  formatMaskedCurrency,
  formatShortTransactionDate,
  formatTrimmedCurrency,
} from "@/utils/formatters";

export interface HomeTransactionRowProps {
  transaction: TransactionWithDetails;
  onPress: (transaction: TransactionWithDetails) => void;
  onPressUncategorizedBadge?: (transaction: TransactionWithDetails) => void;
  hideAmounts?: boolean;
  showTopDivider?: boolean;
  isFirst?: boolean;
  isLast?: boolean;
}

export const HomeTransactionRow = memo(function HomeTransactionRow({
  transaction,
  onPress,
  onPressUncategorizedBadge,
  hideAmounts = false,
  showTopDivider = false,
  isFirst = false,
  isLast = false,
}: HomeTransactionRowProps) {
  const { colors, isDark, radii } = useTheme();
  const isCredit = transaction.direction === "credit";
  const isTransfer = transaction.direction === "transfer";
  const isUncategorized = !isTransfer && transaction.categoryId === null;

  const amountColor = hideAmounts
    ? colors.textSecondary
    : isTransfer
      ? colors.accent
      : isCredit
        ? colors.accentGreen
        : colors.text;

  const rawTrimmed = formatTrimmedCurrency(
    transaction.amountMinor,
    transaction.currency
  );
  const formattedAmount = isTransfer
    ? rawTrimmed
    : isCredit
      ? `+ ${rawTrimmed}`
      : `- ${rawTrimmed}`;

  const subtitle = isTransfer
    ? "Self Transfer"
    : (transaction.categoryName ?? "Uncategorized");
  const formattedDate = formatShortTransactionDate(transaction.occurredAt);
  const showQuickCategorize = Boolean(
    isUncategorized && onPressUncategorizedBadge
  );

  const incomeSoftBg = isDark
    ? "rgba(34, 197, 94, 0.16)"
    : "rgba(22, 179, 100, 0.12)";
  const warningTextFg = isDark ? colors.warning : "#B45309";

  const handleQuickCategorize = (e: { stopPropagation: () => void }) => {
    e.stopPropagation();
    onPressUncategorizedBadge?.(transaction);
  };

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
        pressed && { opacity: 0.72 },
      ]}
    >
      <View style={styles.rowMain}>
        {isTransfer ? (
          <View
            style={[
              styles.iconCircle,
              {
                backgroundColor: colors.accentSoft,
                borderRadius: radii.pill,
              },
            ]}
          >
            <TransferIcon size={17} color={colors.accent} />
          </View>
        ) : isCredit && !isUncategorized ? (
          <View
            style={[
              styles.iconCircle,
              {
                backgroundColor: incomeSoftBg,
                borderRadius: radii.pill,
              },
            ]}
          >
            <IncomeIcon size={17} color={colors.accentGreen} />
          </View>
        ) : showQuickCategorize ? (
          <Pressable
            onPress={handleQuickCategorize}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={`Quick categorize ${transaction.recipientDisplayName}`}
            style={({ pressed }) => (pressed ? { opacity: 0.7 } : undefined)}
          >
            <CategoryBadge
              icon={transaction.categoryIcon}
              color={transaction.categoryColor}
              size={40}
              uncategorized
            />
          </Pressable>
        ) : (
          <CategoryBadge
            icon={transaction.categoryIcon}
            color={transaction.categoryColor}
            size={40}
            uncategorized={isUncategorized}
          />
        )}

        <View style={styles.textCol}>
          <Text
            style={[styles.title, { color: colors.text }]}
            numberOfLines={1}
          >
            {transaction.recipientDisplayName}
          </Text>
          {showQuickCategorize ? (
            <View style={styles.subRow}>
              <Text
                style={[styles.subText, { color: colors.textSecondary }]}
                numberOfLines={1}
              >
                {formattedDate}
              </Text>
              <Pressable
                onPress={handleQuickCategorize}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={`Categorize ${transaction.recipientDisplayName}`}
                style={({ pressed }) => [
                  styles.categorizePill,
                  {
                    backgroundColor: colors.warningSoft,
                    borderRadius: radii.pill,
                    opacity: pressed ? 0.72 : 1,
                  },
                ]}
              >
                <Text
                  style={[styles.categorizePillText, { color: warningTextFg }]}
                  numberOfLines={1}
                >
                  Categorize
                </Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.subRow}>
              <Text
                style={[
                  styles.subText,
                  styles.categoryPart,
                  { color: colors.textSecondary },
                ]}
                numberOfLines={1}
              >
                {subtitle}
              </Text>
              <Text
                style={[styles.subText, { color: colors.textSecondary }]}
                numberOfLines={1}
              >
                {` · ${formattedDate}`}
              </Text>
            </View>
          )}
        </View>
      </View>

      <Text
        style={[styles.amount, { color: amountColor }]}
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
    paddingVertical: 11,
    gap: 12,
  },
  firstRow: {
    paddingTop: 4,
  },
  lastRow: {
    paddingBottom: 6,
  },
  rowMain: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
    minWidth: 0,
  },
  iconCircle: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  textCol: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 14.5,
    lineHeight: 20,
    letterSpacing: -0.15,
  },
  subRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 2,
    minWidth: 0,
  },
  subText: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12,
    lineHeight: 16,
  },
  categoryPart: {
    flexShrink: 1,
  },
  categorizePill: {
    paddingHorizontal: 7,
    paddingVertical: 1.5,
    flexShrink: 0,
  },
  categorizePillText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 10.5,
    lineHeight: 14,
  },
  amount: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 14.5,
    lineHeight: 20,
    letterSpacing: -0.2,
    fontVariant: ["tabular-nums"],
    flexShrink: 0,
  },
});
