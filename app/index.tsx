import { useMemo } from "react";
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router, Stack } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";

import { TransactionRow } from "@/components/TransactionRow";
import type { TransactionWithDetails } from "@/data/db/types";
import { useTransactionStore } from "@/store/useTransactionStore";
import { formatMinorCurrency } from "@/utils/formatters";

export default function TransactionHistoryScreen() {
  const transactions = useTransactionStore((s) => s.transactions);
  const uncategorizedCount = useTransactionStore((s) => s.uncategorizedCount);
  const pendingRecipientCount = useTransactionStore(
    (s) => s.pendingRecipientCount
  );
  const refresh = useTransactionStore((s) => s.refresh);

  const totals = useMemo(() => {
    let debitMinor = 0;
    let creditMinor = 0;
    for (const tx of transactions) {
      if (tx.direction === "credit") {
        creditMinor += tx.amountMinor;
      } else {
        debitMinor += tx.amountMinor;
      }
    }
    return { debitMinor, creditMinor };
  }, [transactions]);

  const handleOpenEdit = (tx: TransactionWithDetails) => {
    router.push({
      pathname: "/transaction-form",
      params: { id: String(tx.id) },
    });
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["bottom"]}>
      <Stack.Screen
        options={{
          title: "MoneyMe",
          headerRight: () => (
            <View style={styles.headerActionsRow}>
              <Pressable
                onPress={() => router.push("/categorize")}
                style={styles.headerAction}
              >
                <Text style={styles.headerActionText}>Rules</Text>
                {pendingRecipientCount > 0 ? (
                  <View style={styles.headerBadge}>
                    <Text style={styles.headerBadgeText}>
                      {pendingRecipientCount}
                    </Text>
                  </View>
                ) : null}
              </Pressable>
              <Pressable
                onPress={() => router.push("/summary")}
                style={styles.headerAction}
              >
                <Text style={styles.headerActionText}>Summary</Text>
              </Pressable>
              <Pressable
                onPress={() => router.push("/settings")}
                style={styles.headerAction}
              >
                <Text style={styles.headerActionText}>More</Text>
              </Pressable>
            </View>
          ),
        }}
      />

      <FlatList
        data={transactions}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.listContent}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        refreshControl={
          <RefreshControl refreshing={false} onRefresh={refresh} />
        }
        ListHeaderComponent={
          <View style={styles.headerSection}>
            <View style={styles.summaryCard}>
              <View style={styles.summaryBlock}>
                <Text style={styles.summaryLabel}>Spent</Text>
                <Text style={styles.summaryValue}>
                  {formatMinorCurrency(totals.debitMinor)}
                </Text>
              </View>
              <View style={styles.summaryDivider} />
              <View style={styles.summaryBlock}>
                <Text style={styles.summaryLabel}>Received</Text>
                <Text style={[styles.summaryValue, styles.creditValue]}>
                  {formatMinorCurrency(totals.creditMinor)}
                </Text>
              </View>
              <View style={styles.summaryDivider} />
              <View style={styles.summaryBlock}>
                <Text style={styles.summaryLabel}>Entries</Text>
                <Text style={styles.summaryValue}>{transactions.length}</Text>
              </View>
            </View>

            {pendingRecipientCount > 0 ? (
              <Pressable
                onPress={() => router.push("/categorize")}
                style={({ pressed }) => [
                  styles.uncategorizedBanner,
                  pressed && styles.uncategorizedBannerPressed,
                ]}
              >
                <View style={styles.uncategorizedBannerTextGroup}>
                  <Text style={styles.uncategorizedBannerTitle}>
                    {pendingRecipientCount}{" "}
                    {pendingRecipientCount === 1
                      ? "recipient needs"
                      : "recipients need"}{" "}
                    categorization
                  </Text>
                  <Text style={styles.uncategorizedBannerHint}>
                    Tap to assign categories and auto-categorize future payments.
                  </Text>
                </View>
                <Text style={styles.uncategorizedBannerCta}>Review</Text>
              </Pressable>
            ) : uncategorizedCount > 0 ? (
              <View style={styles.uncategorizedBanner}>
                <View style={styles.uncategorizedBannerTextGroup}>
                  <Text style={styles.uncategorizedBannerTitle}>
                    {uncategorizedCount}{" "}
                    {uncategorizedCount === 1
                      ? "transaction is"
                      : "transactions are"}{" "}
                    uncategorized
                  </Text>
                  <Text style={styles.uncategorizedBannerHint}>
                    Tap an uncategorized entry below to assign a category.
                  </Text>
                </View>
              </View>
            ) : null}

            <Text style={styles.sectionTitle}>Transaction History</Text>
          </View>
        }
        ListEmptyComponent={
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No transactions yet</Text>
            <Text style={styles.emptyBody}>
              Share any Google Pay transaction screenshot to MoneyMe to record
              it automatically, or tap + Add below for manual entry.
            </Text>
            <Pressable
              style={styles.emptyProbeButton}
              onPress={() => router.push("/probe")}
            >
              <Text style={styles.emptyProbeButtonText}>
                Open Share Probe / Simulate Share
              </Text>
            </Pressable>
          </View>
        }
        renderItem={({ item }) => (
          <TransactionRow transaction={item} onPress={handleOpenEdit} />
        )}
      />

      <Pressable
        style={({ pressed }) => [styles.fab, pressed && styles.fabPressed]}
        onPress={() => router.push("/transaction-form")}
        accessibilityLabel="Add transaction manually"
      >
        <Text style={styles.fabText}>+ Add</Text>
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  headerActionsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  headerAction: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: "#F1F5F9",
  },
  headerBadge: {
    backgroundColor: "#D97706",
    minWidth: 18,
    height: 18,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  headerBadgeText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  headerActionText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#334155",
  },
  listContent: {
    padding: 16,
    paddingBottom: 96,
  },
  headerSection: {
    gap: 12,
    marginBottom: 12,
  },
  summaryCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  summaryBlock: {
    flex: 1,
    alignItems: "center",
    gap: 4,
  },
  summaryDivider: {
    width: 1,
    height: 28,
    backgroundColor: "#E2E8F0",
  },
  summaryLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: "#64748B",
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  summaryValue: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
    fontVariant: ["tabular-nums"],
  },
  creditValue: {
    color: "#15803D",
  },
  uncategorizedBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#FEF3C7",
    borderColor: "#FDE68A",
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 12,
  },
  uncategorizedBannerPressed: {
    backgroundColor: "#FDE68A",
  },
  uncategorizedBannerTextGroup: {
    flex: 1,
    gap: 2,
  },
  uncategorizedBannerCta: {
    fontSize: 13,
    fontWeight: "700",
    color: "#92400E",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    overflow: "hidden",
  },
  uncategorizedBannerTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#92400E",
  },
  uncategorizedBannerHint: {
    fontSize: 12,
    color: "#B45309",
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#475569",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginTop: 4,
  },
  separator: {
    height: 10,
  },
  emptyCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 24,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
    gap: 10,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#0F172A",
  },
  emptyBody: {
    fontSize: 14,
    color: "#64748B",
    textAlign: "center",
    lineHeight: 20,
  },
  emptyProbeButton: {
    marginTop: 4,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: "#F1F5F9",
  },
  emptyProbeButtonText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#0F172A",
  },
  fab: {
    position: "absolute",
    right: 20,
    bottom: 24,
    backgroundColor: "#0F172A",
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderRadius: 999,
    shadowColor: "#000000",
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  fabPressed: {
    opacity: 0.88,
  },
  fabText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
});
