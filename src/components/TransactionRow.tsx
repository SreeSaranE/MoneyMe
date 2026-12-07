import { Pressable, StyleSheet, Text, View } from "react-native";

import type { TransactionWithDetails } from "@/data/db/types";
import {
  formatSignedAmount,
  formatTransactionDate,
} from "@/utils/formatters";

interface TransactionRowProps {
  transaction: TransactionWithDetails;
  onPress: (transaction: TransactionWithDetails) => void;
}

export function TransactionRow({ transaction, onPress }: TransactionRowProps) {
  const isCredit = transaction.direction === "credit";
  const isUncategorized = transaction.categoryId === null;

  return (
    <Pressable
      onPress={() => onPress(transaction)}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      <View style={styles.leftColumn}>
        <Text style={styles.recipient} numberOfLines={1}>
          {transaction.recipientDisplayName}
        </Text>
        <View style={styles.metaRow}>
          <Text style={styles.date}>
            {formatTransactionDate(transaction.occurredAt)}
          </Text>
          <View
            style={[
              styles.categoryPill,
              isUncategorized && styles.uncategorizedPill,
            ]}
          >
            {transaction.categoryColor ? (
              <View
                style={[
                  styles.categoryDot,
                  { backgroundColor: transaction.categoryColor },
                ]}
              />
            ) : null}
            <Text
              style={[
                styles.categoryText,
                isUncategorized && styles.uncategorizedText,
              ]}
              numberOfLines={1}
            >
              {transaction.categoryName ?? "Uncategorized"}
            </Text>
          </View>
        </View>
      </View>

      <Text style={[styles.amount, isCredit && styles.creditAmount]}>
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
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    gap: 12,
  },
  rowPressed: {
    backgroundColor: "#F8FAFC",
  },
  leftColumn: {
    flex: 1,
    gap: 6,
  },
  recipient: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
  },
  date: {
    fontSize: 12,
    color: "#64748B",
  },
  categoryPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#F1F5F9",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  uncategorizedPill: {
    backgroundColor: "#FEF3C7",
  },
  categoryDot: {
    width: 7,
    height: 7,
    borderRadius: 999,
  },
  categoryText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#334155",
    maxWidth: 130,
  },
  uncategorizedText: {
    color: "#92400E",
  },
  amount: {
    fontSize: 16,
    fontWeight: "700",
    color: "#0F172A",
    fontVariant: ["tabular-nums"],
  },
  creditAmount: {
    color: "#15803D",
  },
});
