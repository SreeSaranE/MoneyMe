import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  FlatList,
  Keyboard,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ListRenderItemInfo,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  TransactionFilterModal,
  type TransactionFilterDraft,
} from "@/components/TransactionFilterModal";
import { TransactionRow } from "@/components/TransactionRow";
import {
  AccountLogo,
  CategoryBadge,
  CloseIcon,
  FilterIcon,
  PillButton,
  SearchIcon,
  SectionLabel,
  SegmentedControl,
  StatusDot,
  StatusPill,
  SurfaceCard,
  TagIcon,
  TopBar,
  type SegmentOption,
} from "@/components/ui";
import type { TransactionWithDetails } from "@/data/db/types";
import {
  getAvailableMonths,
  groupTransactionsByMonth,
} from "@/features/analytics/summaryService";
import {
  computeFilteredTransactionsSummary,
  filterTransactions,
  formatFilteredSummaryHeadline,
  formatMonthKeyLabel,
  parseAccountParam,
  parseCategoryParam,
  parseDateParam,
  parseDirectionParam,
  parseMonthParam,
  type CategoryFilter,
  type DirectionFilter,
} from "@/features/analytics/transactionFilter";
import { useTransactionStore } from "@/store/useTransactionStore";
import { FONT_FAMILY, useTheme } from "@/theme";
import {
  formatDateKeyShort,
  formatMaskedCurrency,
} from "@/utils/formatters";

type TransactionListItem =
  | {
      kind: "header";
      key: string;
      title: string;
      isFirstSection: boolean;
    }
  | {
      kind: "row";
      key: string;
      transaction: TransactionWithDetails;
      isFirstInSection: boolean;
      isLastInSection: boolean;
    };

const DIRECTION_OPTIONS: readonly SegmentOption<DirectionFilter>[] = [
  { value: "all", label: "All" },
  { value: "debit", label: "Expense" },
  { value: "credit", label: "Income" },
  { value: "transfer", label: "Transfers" },
];

export default function TransactionsScreen() {
  const { colors, radii, spacing, typography } = useTheme();
  const {
    account: accountParam,
    category: categoryParam,
    month: monthParam,
    date: dateParam,
    direction: directionParam,
  } = useLocalSearchParams<{
    account?: string | string[];
    category?: string | string[];
    month?: string | string[];
    date?: string | string[];
    direction?: string | string[];
  }>();
  const transactions = useTransactionStore((s) => s.transactions);
  const categories = useTransactionStore((s) => s.categories);
  const storeAccounts = useTransactionStore((s) => s.accounts);
  const uncategorizedCount = useTransactionStore((s) => s.uncategorizedCount);
  const hideAmounts = useTransactionStore((s) => s.hideAmounts);
  const refresh = useTransactionStore((s) => s.refresh);

  const normalizedAccountParam = useMemo(
    () => parseAccountParam(accountParam),
    [accountParam]
  );
  const normalizedCategoryParam = useMemo(
    () => parseCategoryParam(categoryParam),
    [categoryParam]
  );
  const normalizedMonthParam = useMemo(
    () => parseMonthParam(monthParam),
    [monthParam]
  );
  const normalizedDateParam = useMemo(
    () => parseDateParam(dateParam),
    [dateParam]
  );
  const normalizedDirectionParam = useMemo(
    () => parseDirectionParam(directionParam),
    [directionParam]
  );

  const [accountFilter, setAccountFilter] = useState<string | null>(
    () => normalizedAccountParam
  );
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter | null>(
    () => normalizedCategoryParam
  );
  const [monthFilter, setMonthFilter] = useState<string | null>(
    () => normalizedMonthParam
  );
  const [dateFilter, setDateFilter] = useState<string | null>(
    () => normalizedDateParam
  );
  const [searchQuery, setSearchQuery] = useState("");
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [directionFilter, setDirectionFilter] = useState<DirectionFilter>(
    () => normalizedDirectionParam
  );
  const [filterModalOpen, setFilterModalOpen] = useState(false);

  useEffect(() => {
    setAccountFilter(normalizedAccountParam);
  }, [normalizedAccountParam]);

  useEffect(() => {
    setCategoryFilter(normalizedCategoryParam);
  }, [normalizedCategoryParam]);

  useEffect(() => {
    setMonthFilter(normalizedMonthParam);
  }, [normalizedMonthParam]);

  useEffect(() => {
    setDateFilter(normalizedDateParam);
  }, [normalizedDateParam]);

  useEffect(() => {
    setDirectionFilter(normalizedDirectionParam);
  }, [normalizedDirectionParam]);

  const activeCategoryRecord = useMemo(() => {
    if (!categoryFilter || categoryFilter.kind !== "id") {
      return null;
    }
    return categories.find((c) => c.id === categoryFilter.categoryId) ?? null;
  }, [categories, categoryFilter]);

  const filteredTransactions = useMemo(
    () =>
      filterTransactions(transactions, {
        account: accountFilter,
        category: categoryFilter,
        month: monthFilter,
        date: dateFilter,
        direction: directionFilter,
        query: deferredSearchQuery,
      }),
    [
      transactions,
      accountFilter,
      categoryFilter,
      monthFilter,
      dateFilter,
      directionFilter,
      deferredSearchQuery,
    ]
  );

  const hasActiveFilter = Boolean(
    accountFilter ||
      categoryFilter ||
      monthFilter ||
      dateFilter ||
      directionFilter !== "all" ||
      deferredSearchQuery.trim().length > 0
  );

  const hasFacetChip = Boolean(
    accountFilter || categoryFilter || monthFilter || dateFilter
  );

  const activeFacetCount =
    (accountFilter ? 1 : 0) +
    (categoryFilter ? 1 : 0) +
    (monthFilter ? 1 : 0) +
    (dateFilter ? 1 : 0);

  const filterAccountOptions = useMemo(() => {
    const seen = new Set<string>();
    const options: string[] = [];
    const add = (raw: string | null | undefined) => {
      const trimmed = raw?.trim();
      if (!trimmed) {
        return;
      }
      const key = trimmed.toLowerCase();
      if (seen.has(key)) {
        return;
      }
      seen.add(key);
      options.push(trimmed);
    };
    for (const acc of storeAccounts) {
      add(acc);
    }
    for (const tx of transactions) {
      add(tx.account);
      if (tx.toAccount) {
        add(tx.toAccount);
      }
    }
    return options;
  }, [storeAccounts, transactions]);

  const availableMonths = useMemo(
    () => getAvailableMonths(transactions),
    [transactions]
  );

  const handleApplyFilters = useCallback(
    (next: TransactionFilterDraft) => {
      setAccountFilter(next.account);
      setCategoryFilter(next.category);
      setMonthFilter(next.month);
      if (
        next.month !== null &&
        dateFilter !== null &&
        !dateFilter.startsWith(`${next.month}-`)
      ) {
        setDateFilter(null);
      }
    },
    [dateFilter]
  );

  const filteredSummary = useMemo(
    () => computeFilteredTransactionsSummary(filteredTransactions),
    [filteredTransactions]
  );

  const summaryHeadline = useMemo(
    () => formatFilteredSummaryHeadline(filteredSummary, directionFilter),
    [filteredSummary, directionFilter]
  );

  const summaryValueColor = hideAmounts
    ? colors.textSecondary
    : summaryHeadline.tone === "success"
      ? colors.success
      : summaryHeadline.tone === "danger"
        ? colors.danger
        : summaryHeadline.tone === "accent"
          ? colors.accent
          : colors.text;

  const listItems = useMemo<TransactionListItem[]>(() => {
    const sections = groupTransactionsByMonth(filteredTransactions);
    const flat: TransactionListItem[] = [];
    for (let sIdx = 0; sIdx < sections.length; sIdx += 1) {
      const section = sections[sIdx];
      flat.push({
        kind: "header",
        key: `header-${section.key}`,
        title: section.title,
        isFirstSection: sIdx === 0,
      });
      const len = section.data.length;
      for (let i = 0; i < len; i += 1) {
        const tx = section.data[i];
        flat.push({
          kind: "row",
          key: `tx-${tx.id}`,
          transaction: tx,
          isFirstInSection: i === 0,
          isLastInSection: i === len - 1,
        });
      }
    }
    return flat;
  }, [filteredTransactions]);

  const handleOpenEdit = useCallback((tx: TransactionWithDetails) => {
    Keyboard.dismiss();
    router.push({
      pathname:
        tx.direction === "transfer" ? "/self-transfer" : "/transaction-form",
      params: { id: String(tx.id) },
    });
  }, []);

  const keyExtractor = useCallback(
    (item: TransactionListItem) => item.key,
    []
  );

  const renderItem = useCallback(
    ({ item }: ListRenderItemInfo<TransactionListItem>) => {
      if (item.kind === "header") {
        return <SectionLabel tight={item.isFirstSection}>{item.title}</SectionLabel>;
      }

      return (
        <View
          style={{
            backgroundColor: colors.card,
            borderLeftWidth: StyleSheet.hairlineWidth,
            borderRightWidth: StyleSheet.hairlineWidth,
            borderColor: colors.separator,
            paddingHorizontal: spacing.lg,
            ...((item.isFirstInSection || item.isLastInSection) && {
              borderCurve: "continuous",
            }),
            ...(item.isFirstInSection && {
              borderTopWidth: StyleSheet.hairlineWidth,
              borderTopLeftRadius: radii.card,
              borderTopRightRadius: radii.card,
              paddingTop: 14,
            }),
            ...(item.isLastInSection && {
              borderBottomWidth: StyleSheet.hairlineWidth,
              borderBottomLeftRadius: radii.card,
              borderBottomRightRadius: radii.card,
              paddingBottom: 14,
              marginBottom: spacing.md,
            }),
          }}
        >
          <TransactionRow
            transaction={item.transaction}
            onPress={handleOpenEdit}
            hideAmounts={hideAmounts}
            showTopDivider={!item.isFirstInSection}
            isFirst={item.isFirstInSection}
            isLast={item.isLastInSection}
          />
        </View>
      );
    },
    [
      colors.card,
      colors.separator,
      handleOpenEdit,
      hideAmounts,
      radii.card,
      spacing.lg,
      spacing.md,
    ]
  );

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.bg }]}
      edges={["top", "bottom"]}
    >
      <TopBar
        variant="back"
        onBack={() => {
          Keyboard.dismiss();
          if (router.canGoBack()) {
            router.back();
          } else {
            router.replace("/");
          }
        }}
        right={
          <>
            {uncategorizedCount > 0 ? (
              <StatusPill
                label={`${uncategorizedCount} uncategorized`}
                tone="warning"
                onPress={() => {
                  Keyboard.dismiss();
                  router.push({
                    pathname: "/categories",
                    params: { tab: "rules" },
                  });
                }}
              />
            ) : null}
            <Pressable
              onPress={() => {
                Keyboard.dismiss();
                router.push({
                  pathname: "/categories",
                  params: { tab: "rules" },
                });
              }}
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

      <View
        style={[styles.stickyControls, { paddingHorizontal: spacing.screenX }]}
      >
        <Text
          style={[
            typography.heroTitle,
            styles.heroTitle,
            { color: colors.text },
          ]}
        >
          Transactions
        </Text>

        <View style={styles.searchRow}>
          <View
            style={[
              styles.searchBox,
              {
                backgroundColor: colors.surface,
                borderRadius: radii.sm,
                borderCurve: "continuous",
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

          <Pressable
            onPress={() => {
              Keyboard.dismiss();
              setFilterModalOpen(true);
            }}
            accessibilityRole="button"
            accessibilityLabel={
              activeFacetCount > 0
                ? `Filter transactions (${activeFacetCount} active)`
                : "Filter transactions"
            }
            style={({ pressed }) => [
              styles.filterBtn,
              {
                backgroundColor:
                  activeFacetCount > 0 ? colors.accentSoft : colors.surface,
                borderColor:
                  activeFacetCount > 0 ? colors.accent : "transparent",
                borderRadius: radii.sm,
                borderCurve: "continuous",
                opacity: pressed ? 0.72 : 1,
              },
            ]}
          >
            <FilterIcon
              size={18}
              color={activeFacetCount > 0 ? colors.accent : colors.text}
            />
            {activeFacetCount > 0 ? (
              <View
                style={[
                  styles.filterCountBadge,
                  { backgroundColor: colors.accent },
                ]}
              >
                <Text
                  style={[
                    styles.filterCountText,
                    { color: colors.onAccent },
                  ]}
                >
                  {activeFacetCount}
                </Text>
              </View>
            ) : null}
          </Pressable>
        </View>

        <SegmentedControl
          options={DIRECTION_OPTIONS}
          value={directionFilter}
          onChange={setDirectionFilter}
          style={styles.filterSegment}
        />

        {hasFacetChip ? (
          <View style={styles.activeFiltersRow}>
            {accountFilter !== null ? (
              <Pressable
                onPress={() => setAccountFilter(null)}
                accessibilityRole="button"
                accessibilityLabel={`Clear ${accountFilter} filter`}
                style={({ pressed }) => [
                  styles.filterChip,
                  styles.accountFilterChip,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.separator,
                    borderRadius: radii.pill,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                <AccountLogo name={accountFilter} size={18} shape="circle" />
                <Text style={[styles.filterChipLabel, { color: colors.text }]}>
                  {accountFilter}
                </Text>
                <CloseIcon size={12} color={colors.textSecondary} />
              </Pressable>
            ) : null}

            {categoryFilter !== null ? (
              <Pressable
                onPress={() => setCategoryFilter(null)}
                accessibilityRole="button"
                accessibilityLabel={`Clear ${
                  categoryFilter.kind === "uncategorized"
                    ? "Uncategorized"
                    : (activeCategoryRecord?.name ?? "Category")
                } filter`}
                style={({ pressed }) => [
                  styles.filterChip,
                  categoryFilter.kind === "id" &&
                    activeCategoryRecord &&
                    styles.accountFilterChip,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.separator,
                    borderRadius: radii.pill,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                {categoryFilter.kind === "uncategorized" ? (
                  <StatusDot size={7} tone="warning" />
                ) : activeCategoryRecord ? (
                  <CategoryBadge
                    icon={activeCategoryRecord.icon}
                    color={activeCategoryRecord.color}
                    size={18}
                  />
                ) : null}
                <Text style={[styles.filterChipLabel, { color: colors.text }]}>
                  {categoryFilter.kind === "uncategorized"
                    ? "Uncategorized"
                    : (activeCategoryRecord?.name ?? "Category")}
                </Text>
                <CloseIcon size={12} color={colors.textSecondary} />
              </Pressable>
            ) : null}

            {monthFilter !== null ? (
              <Pressable
                onPress={() => setMonthFilter(null)}
                accessibilityRole="button"
                accessibilityLabel={`Clear ${formatMonthKeyLabel(monthFilter)} filter`}
                style={({ pressed }) => [
                  styles.filterChip,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.separator,
                    borderRadius: radii.pill,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                <Text style={[styles.filterChipLabel, { color: colors.text }]}>
                  {formatMonthKeyLabel(monthFilter)}
                </Text>
                <CloseIcon size={12} color={colors.textSecondary} />
              </Pressable>
            ) : null}

            {dateFilter !== null ? (
              <Pressable
                onPress={() => setDateFilter(null)}
                accessibilityRole="button"
                accessibilityLabel={`Clear ${formatDateKeyShort(dateFilter)} filter`}
                style={({ pressed }) => [
                  styles.filterChip,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.separator,
                    borderRadius: radii.pill,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                <Text style={[styles.filterChipLabel, { color: colors.text }]}>
                  {formatDateKeyShort(dateFilter)}
                </Text>
                <CloseIcon size={12} color={colors.textSecondary} />
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {hasActiveFilter && filteredTransactions.length > 0 ? (
          <View
            accessible
            accessibilityLabel={`${summaryHeadline.countLabel}, ${
              hideAmounts ? "amount hidden" : summaryHeadline.valueLabel
            }`}
            style={[
              styles.summaryStrip,
              {
                backgroundColor: colors.surface,
                borderRadius: radii.sm,
                borderCurve: "continuous",
              },
            ]}
          >
            <Text
              style={[
                styles.summaryStripCount,
                { color: colors.textSecondary },
              ]}
            >
              {summaryHeadline.countLabel}
            </Text>
            <Text
              style={[
                styles.summaryStripValue,
                { color: summaryValueColor },
              ]}
              numberOfLines={1}
            >
              {formatMaskedCurrency(summaryHeadline.valueLabel, hideAmounts)}
            </Text>
          </View>
        ) : null}
      </View>

      <FlatList
        data={listItems}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        initialNumToRender={16}
        maxToRenderPerBatch={12}
        windowSize={7}
        removeClippedSubviews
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
            colors={[colors.accent]}
            progressBackgroundColor={colors.card}
          />
        }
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
                Share any Google Pay receipt screenshot to MoneyMe to log it
                automatically, or add a transaction manually.
              </Text>
              <PillButton
                label="Add Transaction"
                variant="primary"
                size="md"
                onPress={() => {
                  Keyboard.dismiss();
                  router.push("/transaction-form");
                }}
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
                  setAccountFilter(null);
                  setCategoryFilter(null);
                  setMonthFilter(null);
                  setDateFilter(null);
                  setSearchQuery("");
                  setDirectionFilter("all");
                }}
              />
            </SurfaceCard>
          )
        }
      />

      <TransactionFilterModal
        visible={filterModalOpen}
        accounts={filterAccountOptions}
        categories={categories}
        months={availableMonths}
        directionFilter={directionFilter}
        initialAccount={accountFilter}
        initialCategory={categoryFilter}
        initialMonth={monthFilter}
        onApply={handleApplyFilters}
        onClose={() => setFilterModalOpen(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  iconBtn: {
    width: 44,
    height: 44,
    marginRight: -6,
    alignItems: "center",
    justifyContent: "center",
  },
  listContent: {
    paddingTop: 2,
  },
  stickyControls: {
    paddingTop: 4,
  },
  heroTitle: {
    marginBottom: 12,
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 4,
    marginBottom: 12,
  },
  searchBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 12,
  },
  filterBtn: {
    width: 44,
    height: 44,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  filterCountBadge: {
    position: "absolute",
    top: 4,
    right: 4,
    minWidth: 16,
    height: 16,
    borderRadius: 999,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  filterCountText: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 10,
    lineHeight: 12,
    fontVariant: ["tabular-nums"],
  },
  searchInput: {
    flex: 1,
    height: 44,
    fontFamily: FONT_FAMILY.regular,
    fontSize: 15,
    lineHeight: 20,
    paddingVertical: 0,
    textAlignVertical: "center",
  },
  filterSegment: {
    marginBottom: 14,
  },
  activeFiltersRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
    marginTop: -4,
    marginBottom: 12,
  },
  filterChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderCurve: "continuous",
  },
  accountFilterChip: {
    paddingLeft: 6,
  },
  filterChipLabel: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 13,
    lineHeight: 18,
  },
  summaryStrip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 10,
  },
  summaryStripCount: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 13,
    lineHeight: 18,
  },
  summaryStripValue: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 13.5,
    lineHeight: 18,
    fontVariant: ["tabular-nums"],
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
