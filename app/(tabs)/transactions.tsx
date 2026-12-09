import { useMemo, useState } from "react";
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";

import { TransactionRow } from "@/components/TransactionRow";
import {
  CloseIcon,
  MetricChip,
  PillButton,
  SearchIcon,
  SectionLabel,
  SegmentedControl,
  SurfaceCard,
  TagIcon,
  TopBar,
} from "@/components/ui";
import type { TransactionWithDetails } from "@/data/db/types";
import { groupTransactionsByMonth } from "@/features/analytics/summaryService";
import { useTransactionStore } from "@/store/useTransactionStore";
import { useTheme } from "@/theme";

type DirectionFilter = "all" | "debit" | "credit";

export default function TransactionsScreen() {
  const { colors, radii, spacing, typography } = useTheme();
  const transactions = useTransactionStore((s) => s.transactions);
  const uncategorizedCount = useTransactionStore((s) => s.uncategorizedCount);
  const refresh = useTransactionStore((s) => s.refresh);

  const [searchQuery, setSearchQuery] = useState("");
  const [directionFilter, setDirectionFilter] =
    useState<DirectionFilter>("all");

  const filteredTransactions = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (directionFilter !== "all" && tx.direction !== directionFilter) {
        return false;
      }
      if (!query) {
        return true;
      }
      const cat = (tx.categoryName ?? "Uncategorized").toLowerCase();
      const recipient = tx.recipientDisplayName.toLowerCase();
      const account = tx.account.toLowerCase();
      const desc = (tx.description ?? "").toLowerCase();
      return (
        recipient.includes(query) ||
        cat.includes(query) ||
        account.includes(query) ||
        desc.includes(query)
      );
    });
  }, [transactions, searchQuery, directionFilter]);

  const monthSections = useMemo(
    () => groupTransactionsByMonth(filteredTransactions),
    [filteredTransactions]
  );

  const handleOpenEdit = (tx: TransactionWithDetails) => {
    router.push({
      pathname: "/transaction-form",
      params: { id: String(tx.id) },
    });
  };

  const listHeader = (
    <View>
      <Text
        style={[
          typography.heroTitle,
          styles.heroTitle,
          { color: colors.text },
        ]}
      >
        Transactions
      </Text>

      <View style={styles.chipsRow}>
        <MetricChip value={transactions.length} label="total" />
        {uncategorizedCount > 0 ? (
          <MetricChip
            dotTone="warning"
            value={uncategorizedCount}
            label="uncategorized"
          />
        ) : null}
      </View>

      <View
        style={[
          styles.searchBox,
          {
            backgroundColor: colors.surface,
            borderRadius: radii.md,
          },
        ]}
      >
        <SearchIcon size={16} color={colors.textTertiary} />
        <TextInput
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search recipient or category"
          placeholderTextColor={colors.textTertiary}
          returnKeyType="search"
          style={[styles.searchInput, { color: colors.text }]}
        />
        {searchQuery.length > 0 ? (
          <Pressable
            onPress={() => setSearchQuery("")}
            accessibilityLabel="Clear search"
            hitSlop={8}
          >
            <CloseIcon size={14} color={colors.textSecondary} />
          </Pressable>
        ) : null}
      </View>

      <SegmentedControl
        options={[
          { value: "all", label: "All" },
          { value: "debit", label: "Paid" },
          { value: "credit", label: "Received" },
        ]}
        value={directionFilter}
        onChange={setDirectionFilter}
        style={styles.filterSegment}
      />
    </View>
  );

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.bg }]}
      edges={["top"]}
    >
      <TopBar
        variant="brand"
        right={
          <Pressable
            onPress={() =>
              router.push({
                pathname: "/categories",
                params: { tab: "manage" },
              })
            }
            accessibilityLabel="Manage Categories"
            style={({ pressed }) => [
              styles.iconBtn,
              {
                borderRadius: radii.md,
                backgroundColor: pressed ? colors.surface : "transparent",
              },
            ]}
          >
            <TagIcon size={20} color={colors.text} />
          </Pressable>
        }
      />

      <FlatList
        data={monthSections}
        keyExtractor={(item) => item.key}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.listContent,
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
        ListHeaderComponent={listHeader}
        ListEmptyComponent={
          transactions.length === 0 ? (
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
                Share any Google Pay transaction screenshot to MoneyMe to record
                it automatically, or tap + below for manual entry.
              </Text>
              <PillButton
                label="Open Share Probe"
                variant="card"
                size="md"
                onPress={() => router.push("/probe")}
              />
            </SurfaceCard>
          ) : (
            <SurfaceCard style={styles.emptyCard}>
              <Text style={[typography.rowTitle, { color: colors.text }]}>
                No matching transactions
              </Text>
              <Text
                style={[
                  typography.body,
                  styles.emptyBody,
                  { color: colors.textSecondary },
                ]}
              >
                Try adjusting your search or filter.
              </Text>
              <PillButton
                label="Clear filters"
                variant="card"
                size="md"
                onPress={() => {
                  setSearchQuery("");
                  setDirectionFilter("all");
                }}
              />
            </SurfaceCard>
          )
        }
        renderItem={({ item: section, index }) => (
          <View>
            <SectionLabel style={{ marginTop: index === 0 ? 4 : 12 }}>
              {section.title}
            </SectionLabel>
            <SurfaceCard>
              {section.data.map((tx, idx) => (
                <TransactionRow
                  key={tx.id}
                  transaction={tx}
                  onPress={handleOpenEdit}
                  showTopDivider={idx > 0}
                  isFirst={idx === 0}
                  isLast={idx === section.data.length - 1}
                />
              ))}
            </SurfaceCard>
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  iconBtn: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  listContent: {
    paddingTop: 8,
  },
  heroTitle: {
    marginBottom: 10,
  },
  chipsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 14,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: 44,
    paddingHorizontal: 12,
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 0,
  },
  filterSegment: {
    marginBottom: 16,
  },
  emptyCard: {
    alignItems: "center",
    paddingVertical: 24,
    gap: 8,
  },
  emptyBody: {
    textAlign: "center",
    marginBottom: 6,
  },
});
