import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AppState,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { getFloatingNavBottomPadding } from "@/components/BottomNav";
import { useTabsHeaderHeight } from "@/components/TabsTopBar";

import { SevenDayChart } from "@/components/SevenDayChart";
import { TransactionRow } from "@/components/TransactionRow";
import {
  ChevronIcon,
  MetricChip,
  PillButton,
  SectionLabel,
  SurfaceCard,
} from "@/components/ui";
import type { TransactionWithDetails } from "@/data/db/types";
import {
  computeLast7DaysSpend,
  computeMonthlySummary,
} from "@/features/analytics/summaryService";
import { useTransactionStore } from "@/store/useTransactionStore";
import { useTheme } from "@/theme";
import {
  formatCompactInr,
  formatMaskedCurrency,
  formatMaskedHeroAmount,
} from "@/utils/formatters";

export default function DashboardScreen() {
  const { colors, spacing, typography } = useTheme();
  const insets = useSafeAreaInsets();
  const headerHeight = useTabsHeaderHeight();
  const initialized = useTransactionStore((s) => s.initialized);
  const initError = useTransactionStore((s) => s.initError);
  const transactions = useTransactionStore((s) => s.transactions);
  const hideAmounts = useTransactionStore((s) => s.hideAmounts);
  const bootstrap = useTransactionStore((s) => s.bootstrap);
  const refresh = useTransactionStore((s) => s.refresh);

  const [clockTick, setClockTick] = useState(() => Date.now());

  useEffect(() => {
    const sub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        setClockTick(Date.now());
      }
    });
    return () => sub.remove();
  }, []);

  const handleRefresh = useCallback(() => {
    setClockTick(Date.now());
    refresh();
  }, [refresh]);

  const monthSummary = useMemo(() => {
    const now = new Date(clockTick);
    return computeMonthlySummary(transactions, {
      year: now.getFullYear(),
      month: now.getMonth(),
    });
  }, [transactions, clockTick]);

  const last7Days = useMemo(
    () => computeLast7DaysSpend(transactions, clockTick),
    [transactions, clockTick]
  );

  const spentParts = useMemo(
    () => formatMaskedHeroAmount(monthSummary.totalDebitMinor, hideAmounts),
    [monthSummary.totalDebitMinor, hideAmounts]
  );

  const recentTransactions = useMemo(
    () => transactions.slice(0, 5),
    [transactions]
  );

  const handleOpenEdit = useCallback((tx: TransactionWithDetails) => {
    router.push({
      pathname:
        tx.direction === "transfer" ? "/self-transfer" : "/transaction-form",
      params: { id: String(tx.id) },
    });
  }, []);

  return (
    <View
      style={[
        styles.safeArea,
        { backgroundColor: colors.bg, paddingTop: headerHeight },
      ]}
    >
      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingHorizontal: spacing.screenX,
            paddingBottom: Math.max(
              spacing.screenBottom,
              getFloatingNavBottomPadding(insets.bottom)
            ),
          },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={false}
            onRefresh={handleRefresh}
            tintColor={colors.textSecondary}
            colors={[colors.accent]}
            progressBackgroundColor={colors.card}
          />
        }
      >
        {!initialized && initError ? (
          <SurfaceCard attention style={styles.emptyCard}>
            <Text style={[typography.rowTitle, { color: colors.text }]}>
              Database unavailable
            </Text>
            <Text
              style={[
                typography.body,
                styles.emptyBody,
                { color: colors.textSecondary },
              ]}
            >
              {initError}
            </Text>
            <PillButton
              label="Retry"
              variant="primary"
              size="md"
              onPress={bootstrap}
            />
          </SurfaceCard>
        ) : !initialized ? (
          <SurfaceCard style={styles.emptyCard}>
            <Text style={[typography.body, { color: colors.textSecondary }]}>
              Loading transactions...
            </Text>
          </SurfaceCard>
        ) : (
          <>
            {initError ? (
              <SurfaceCard attention style={styles.emptyCard}>
                <Text style={[typography.rowTitle, { color: colors.text }]}>
                  Database unavailable
                </Text>
                <Text
                  style={[
                    typography.body,
                    styles.emptyBody,
                    { color: colors.textSecondary },
                  ]}
                >
                  {initError}
                </Text>
                <PillButton
                  label="Retry"
                  variant="primary"
                  size="md"
                  onPress={handleRefresh}
                />
              </SurfaceCard>
            ) : null}

            <SectionLabel tight style={styles.kpiLabel}>
              {`Spent · ${monthSummary.month.label}`}
            </SectionLabel>

            <Text style={[typography.heroKpi, { color: colors.text }]}>
              {spentParts.wholePart}
              <Text
                style={[
                  typography.heroKpiDecimals,
                  { color: colors.textSecondary },
                ]}
              >
                {spentParts.decimalPart}
              </Text>
            </Text>

            <View style={styles.chipsRow}>
              <MetricChip
                dotTone="success"
                value={formatMaskedCurrency(
                  formatCompactInr(monthSummary.totalCreditMinor, {
                    compactThresholdRupees: 100000,
                  }),
                  hideAmounts
                )}
                label="received"
              />
              <MetricChip
                labelFirst
                label="Net Flow"
                value={formatMaskedCurrency(
                  formatCompactInr(monthSummary.netMinor, {
                    signed: true,
                    compactThresholdRupees: 1000,
                  }),
                  hideAmounts
                )}
                valueColor={
                  hideAmounts
                    ? colors.textSecondary
                    : monthSummary.netMinor > 0
                      ? colors.success
                      : monthSummary.netMinor < 0
                        ? colors.danger
                        : colors.textSecondary
                }
              />
            </View>

            <SevenDayChart summary={last7Days} hideAmounts={hideAmounts} />

            <View style={styles.sectionHeader}>
              <SectionLabel style={styles.transactionLabel}>
                Transaction
              </SectionLabel>
              <Pressable
                onPress={() => router.push("/transactions")}
                accessibilityRole="button"
                accessibilityLabel="Show all transactions"
                hitSlop={8}
                style={({ pressed }) => [
                  styles.showAllBtn,
                  { opacity: pressed ? 0.65 : 1 },
                ]}
              >
                <Text
                  style={[
                    typography.bentoTitle,
                    { color: colors.textSecondary },
                  ]}
                >
                  Show All
                </Text>
                <ChevronIcon
                  size={12}
                  color={colors.textSecondary}
                  direction="right"
                />
              </Pressable>
            </View>

            {recentTransactions.length === 0 ? (
              <SurfaceCard style={styles.emptyCard}>
                <Text style={[typography.rowTitle, { color: colors.text }]}>
                  No transactions yet
                </Text>
                <Text
                  style={[
                    typography.body,
                    styles.emptyBody,
                    { color: colors.textSecondary },
                  ]}
                >
                  Share any Google Pay receipt screenshot to MoneyMe or tap +
                  below to record an entry offline.
                </Text>
                <PillButton
                  label="Open Share Probe"
                  variant="secondary"
                  size="md"
                  onPress={() => router.push("/probe")}
                />
              </SurfaceCard>
            ) : (
              <SurfaceCard>
                {recentTransactions.map((tx, idx) => (
                  <TransactionRow
                    key={tx.id}
                    transaction={tx}
                    onPress={handleOpenEdit}
                    hideAmounts={hideAmounts}
                    debitRed
                    showTopDivider={idx > 0}
                    isFirst={idx === 0}
                    isLast={idx === recentTransactions.length - 1}
                  />
                ))}
              </SurfaceCard>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  content: {
    paddingTop: 4,
  },
  kpiLabel: {
    marginTop: 6,
    marginBottom: 4,
  },
  chipsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 10,
    marginBottom: 16,
  },
  emptyCard: {
    alignItems: "center",
    paddingVertical: 22,
    gap: 8,
  },
  emptyBody: {
    textAlign: "center",
    marginBottom: 6,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 18,
    marginBottom: 8,
  },
  transactionLabel: {
    marginTop: 0,
    marginBottom: 0,
  },
  showAllBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 2,
    paddingHorizontal: 4,
  },
});
