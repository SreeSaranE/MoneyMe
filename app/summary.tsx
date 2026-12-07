import { useMemo, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  computeMonthlySummary,
  getAvailableMonths,
} from "@/features/analytics/summaryService";
import { useTransactionStore } from "@/store/useTransactionStore";
import { formatMinorCurrency } from "@/utils/formatters";

export default function SummaryScreen() {
  const transactions = useTransactionStore((s) => s.transactions);

  const months = useMemo(
    () => getAvailableMonths(transactions),
    [transactions]
  );

  const [selectedKey, setSelectedKey] = useState<string>(
    () => months[0]?.key ?? ""
  );

  const activeMonth = useMemo(
    () => months.find((m) => m.key === selectedKey) ?? months[0],
    [months, selectedKey]
  );

  const summary = useMemo(
    () => computeMonthlySummary(transactions, activeMonth),
    [transactions, activeMonth]
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={["bottom"]}>
      <ScrollView contentContainerStyle={styles.container}>
        {/* Month Selector */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.monthRow}
        >
          {months.map((m) => {
            const active = m.key === activeMonth.key;
            return (
              <Pressable
                key={m.key}
                style={[styles.monthChip, active && styles.monthChipActive]}
                onPress={() => setSelectedKey(m.key)}
              >
                <Text
                  style={[
                    styles.monthChipText,
                    active && styles.monthChipTextActive,
                  ]}
                >
                  {m.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Monthly Overview Card */}
        <View style={styles.overviewCard}>
          <Text style={styles.overviewMonth}>{summary.month.label}</Text>
          <View style={styles.metricsRow}>
            <View style={styles.metricBlock}>
              <Text style={styles.metricLabel}>Spent</Text>
              <Text style={styles.metricValue}>
                {formatMinorCurrency(summary.totalDebitMinor)}
              </Text>
              <Text style={styles.metricSub}>
                {summary.debitCount}{" "}
                {summary.debitCount === 1 ? "debit" : "debits"}
              </Text>
            </View>
            <View style={styles.metricDivider} />
            <View style={styles.metricBlock}>
              <Text style={styles.metricLabel}>Received</Text>
              <Text style={[styles.metricValue, styles.creditValue]}>
                {formatMinorCurrency(summary.totalCreditMinor)}
              </Text>
              <Text style={styles.metricSub}>
                {summary.creditCount}{" "}
                {summary.creditCount === 1 ? "credit" : "credits"}
              </Text>
            </View>
          </View>
          <View style={styles.netRow}>
            <Text style={styles.netLabel}>Net Cash Flow</Text>
            <Text
              style={[
                styles.netValue,
                summary.netMinor >= 0 ? styles.creditValue : styles.debitValue,
              ]}
            >
              {summary.netMinor >= 0 ? "+" : ""}
              {formatMinorCurrency(summary.netMinor)}
            </Text>
          </View>
        </View>

        {/* Spending Breakdown by Category */}
        <Text style={styles.sectionTitle}>Spending by Category</Text>

        {summary.categoryBreakdown.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No spending recorded</Text>
            <Text style={styles.emptyBody}>
              No outgoing transactions found for {summary.month.label}.
            </Text>
          </View>
        ) : (
          <View style={styles.breakdownCard}>
            {summary.categoryBreakdown.map((item) => (
              <View
                key={item.categoryId ?? "uncategorized"}
                style={styles.breakdownItem}
              >
                <View style={styles.breakdownTopRow}>
                  <View style={styles.breakdownLeft}>
                    <View
                      style={[
                        styles.colorDot,
                        { backgroundColor: item.categoryColor },
                      ]}
                    />
                    <Text style={styles.categoryName}>
                      {item.categoryName}
                    </Text>
                    <Text style={styles.categoryCount}>
                      ({item.transactionCount})
                    </Text>
                  </View>
                  <View style={styles.breakdownRight}>
                    <Text style={styles.categoryAmount}>
                      {formatMinorCurrency(item.amountMinor)}
                    </Text>
                    <Text style={styles.categoryPercent}>
                      {item.percentage.toFixed(1)}%
                    </Text>
                  </View>
                </View>

                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      {
                        width: `${Math.min(100, Math.max(2, item.percentage))}%`,
                        backgroundColor: item.categoryColor,
                      },
                    ]}
                  />
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  container: {
    padding: 16,
    gap: 14,
    paddingBottom: 32,
  },
  monthRow: {
    gap: 8,
    paddingVertical: 2,
  },
  monthChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
  },
  monthChipActive: {
    backgroundColor: "#0F172A",
    borderColor: "#0F172A",
  },
  monthChipText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#334155",
  },
  monthChipTextActive: {
    color: "#FFFFFF",
  },
  overviewCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 16,
    gap: 14,
  },
  overviewMonth: {
    fontSize: 13,
    fontWeight: "700",
    color: "#64748B",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  metricsRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  metricBlock: {
    flex: 1,
    gap: 3,
  },
  metricDivider: {
    width: 1,
    height: 44,
    backgroundColor: "#E2E8F0",
    marginHorizontal: 14,
  },
  metricLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#64748B",
  },
  metricValue: {
    fontSize: 20,
    fontWeight: "700",
    color: "#0F172A",
    fontVariant: ["tabular-nums"],
  },
  metricSub: {
    fontSize: 12,
    color: "#94A3B8",
  },
  creditValue: {
    color: "#15803D",
  },
  debitValue: {
    color: "#0F172A",
  },
  netRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
    paddingTop: 12,
  },
  netLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#475569",
  },
  netValue: {
    fontSize: 15,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#475569",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginTop: 4,
  },
  emptyCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 20,
    gap: 4,
    alignItems: "center",
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
  },
  emptyBody: {
    fontSize: 13,
    color: "#64748B",
    textAlign: "center",
  },
  breakdownCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 16,
    gap: 16,
  },
  breakdownItem: {
    gap: 8,
  },
  breakdownTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  breakdownLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
  },
  colorDot: {
    width: 10,
    height: 10,
    borderRadius: 999,
  },
  categoryName: {
    fontSize: 14,
    fontWeight: "700",
    color: "#0F172A",
  },
  categoryCount: {
    fontSize: 12,
    color: "#64748B",
  },
  breakdownRight: {
    alignItems: "flex-end",
  },
  categoryAmount: {
    fontSize: 14,
    fontWeight: "700",
    color: "#0F172A",
    fontVariant: ["tabular-nums"],
  },
  categoryPercent: {
    fontSize: 11,
    color: "#64748B",
    fontVariant: ["tabular-nums"],
  },
  barTrack: {
    height: 8,
    borderRadius: 999,
    backgroundColor: "#F1F5F9",
    overflow: "hidden",
  },
  barFill: {
    height: "100%",
    borderRadius: 999,
  },
});
