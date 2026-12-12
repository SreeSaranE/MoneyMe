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
  PillButton,
  SearchIcon,
  SectionLabel,
  SegmentedControl,
  StatusPill,
  SurfaceCard,
  TagIcon,
  TopBar,
} from "@/components/ui";
import type { TransactionWithDetails } from "@/data/db/types";
import { groupTransactionsByMonth } from "@/features/analytics/summaryService";
import { useTransactionStore } from "@/store/useTransactionStore";
import { FONT_FAMILY, useTheme } from "@/theme";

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
      const hasMatchingProduct = tx.products.some((p) =>
        p.name.toLowerCase().includes(query)
      );
      return (
        recipient.includes(query) ||
        cat.includes(query) ||
        account.includes(query) ||
        desc.includes(query) ||
        hasMatchingProduct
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
      <View
        style={[
          styles.searchBox,
          {
            backgroundColor: colors.surface,
            borderRadius: radii.md,
          },
        ]}
      >
        <SearchIcon size={15} color={colors.textTertiary} />
        <TextInput
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search recipient, category, or note"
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
        variant="title"
        title="Transactions"
        right={
          <>
            {uncategorizedCount > 0 ? (
              <StatusPill
                label={`${uncategorizedCount} uncategorized`}
                tone="warning"
                onPress={() =>
                  router.push({
                    pathname: "/categories",
                    params: { tab: "rules" },
                  })
                }
              />
            ) : null}
            <Pressable
              onPress={() =>
                router.push({
                  pathname: "/categories",
                  params: { tab: "rules" },
                })
              }
              accessibilityLabel="Manage Categories"
              style={({ pressed }) => [
                styles.iconBtn,
                {
                  borderRadius: radii.sm,
                  backgroundColor: pressed ? colors.surface : "transparent",
                },
              ]}
            >
              <TagIcon size={19} color={colors.text} />
            </Pressable>
          </>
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
                variant="secondary"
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
                variant="secondary"
                size="md"
                onPress={() => {
                  setSearchQuery("");
                  setDirectionFilter("all");
                }}
              />
            </SurfaceCard>
          )
        }
        renderItem={({ item: section }) => (
          <View>
            <SectionLabel tight>{section.title}</SectionLabel>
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
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
  },
  listContent: {
    paddingTop: 4,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: 42,
    paddingHorizontal: 12,
    marginTop: 4,
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    fontFamily: FONT_FAMILY.regular,
    fontSize: 14,
    paddingVertical: 0,
  },
  filterSegment: {
    marginBottom: 14,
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
