import { useMemo } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";

import { SevenDayChart } from "@/components/SevenDayChart";
import { TransactionRow } from "@/components/TransactionRow";
import {
  MetricChip,
  PillButton,
  SectionLabel,
  StatusDot,
  SurfaceCard,
  TopBar,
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
  getTimeOfDayGreeting,
  splitMinorCurrency,
} from "@/utils/formatters";

export default function DashboardScreen() {
  const { colors, radii, spacing, typography } = useTheme();
  const transactions = useTransactionStore((s) => s.transactions);
  const displayName = useTransactionStore((s) => s.displayName);
  const pendingRecipientCount = useTransactionStore(
    (s) => s.pendingRecipientCount
  );
  const refresh = useTransactionStore((s) => s.refresh);

  const monthSummary = useMemo(() => {
    const now = new Date();
    return computeMonthlySummary(transactions, {
      year: now.getFullYear(),
      month: now.getMonth(),
    });
  }, [transactions]);

  const last7Days = useMemo(
    () => computeLast7DaysSpend(transactions),
    [transactions]
  );

  const spentParts = useMemo(
    () => splitMinorCurrency(monthSummary.totalDebitMinor),
    [monthSummary.totalDebitMinor]
  );

  const recentTransactions = useMemo(
    () => transactions.slice(0, 3),
    [transactions]
  );

  const greeting = getTimeOfDayGreeting();
  const greetingText = displayName ? `${greeting},\n${displayName}` : greeting;

  const handleOpenEdit = (tx: TransactionWithDetails) => {
    router.push({
      pathname: "/transaction-form",
      params: { id: String(tx.id) },
    });
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.bg }]}
      edges={["top"]}
    >
      <TopBar
        variant="brand"
        right={
          pendingRecipientCount > 0 ? (
            <Pressable
              onPress={() =>
                router.push({
                  pathname: "/categories",
                  params: { tab: "rules" },
                })
              }
              style={({ pressed }) => [
                styles.statusPill,
                {
                  borderRadius: radii.pill,
                  backgroundColor: pressed ? colors.surface : "transparent",
                },
              ]}
            >
              <StatusDot size={8} tone="warning" />
              <Text
                style={[styles.statusText, { color: colors.textSecondary }]}
              >
                {pendingRecipientCount} needs category
              </Text>
            </Pressable>
          ) : null
        }
      />

      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingHorizontal: spacing.screenX,
            paddingBottom: spacing.screenBottom,
          },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={false}
            onRefresh={refresh}
            tintColor={colors.textSecondary}
          />
        }
      >
        <Text
          style={[
            typography.heroGreeting,
            styles.greeting,
            { color: colors.text },
          ]}
        >
          {greetingText}
        </Text>

        <Text
          style={[
            typography.blockLabel,
            styles.kpiLabel,
            { color: colors.textTertiary },
          ]}
        >
          Spent · {monthSummary.month.label}
        </Text>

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
            value={formatCompactInr(monthSummary.totalCreditMinor, {
              compactThresholdRupees: 100000,
            })}
            label="received"
          />
        </View>

        <SurfaceCard style={styles.netFlowCard}>
          <View>
            <Text style={[typography.bentoTitle, { color: colors.text }]}>
              Net Flow
            </Text>
            <Text
              style={[
                typography.bentoCaption,
                styles.netCaption,
                { color: colors.textSecondary },
              ]}
            >
              This month
            </Text>
          </View>
          <Text
            style={[
              typography.bentoValue,
              {
                color:
                  monthSummary.netMinor >= 0 ? colors.success : colors.text,
              },
            ]}
          >
            {formatCompactInr(monthSummary.netMinor, {
              signed: true,
              compactThresholdRupees: 1000,
            })}
          </Text>
        </SurfaceCard>

        <SevenDayChart summary={last7Days} />

        <SectionLabel>Recent Activity</SectionLabel>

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
              Share any Google Pay receipt screenshot to MoneyMe or tap + below
              to record an entry offline.
            </Text>
            <PillButton
              label="Open Share Probe"
              variant="card"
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
                showTopDivider={idx > 0}
                isFirst={idx === 0}
                isLast={idx === recentTransactions.length - 1}
              />
            ))}
          </SurfaceCard>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  content: {
    paddingTop: 8,
  },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  statusText: {
    fontSize: 13,
    fontWeight: "500",
  },
  greeting: {
    marginBottom: 18,
  },
  kpiLabel: {
    marginBottom: 4,
  },
  chipsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 12,
    marginBottom: 18,
  },
  netFlowCard: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  netCaption: {
    marginTop: 2,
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
});
