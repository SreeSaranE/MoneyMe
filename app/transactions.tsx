import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  FlatList,
  Keyboard,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ListRenderItemInfo,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";

import { HomeTransactionRow } from "@/components/home/HomeTransactionRow";
import {
  TransactionFilterModal,
  type TransactionFilterDraft,
} from "@/components/TransactionFilterModal";
import {
  AccountLogo,
  AnimatedPaneTransition,
  ArrowLeftIcon,
  CategoryBadge,
  CloseIcon,
  EyeIcon,
  EyeOffIcon,
  FilterIcon,
  SearchIcon,
  StatusDot,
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
      count: number;
    }
  | {
      kind: "row";
      key: string;
      transaction: TransactionWithDetails;
      isFirstInSection: boolean;
      isLastInSection: boolean;
    };

const DIRECTION_OPTIONS: readonly { key: DirectionFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "debit", label: "Expense" },
  { key: "credit", label: "Income" },
  { key: "transfer", label: "Transfers" },
];

export default function TransactionsScreen() {
  const { colors, isDark, radii } = useTheme();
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
  const hideAmounts = useTransactionStore((s) => s.hideAmounts);
  const toggleHideAmounts = useTransactionStore((s) => s.toggleHideAmounts);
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
  const [filterModalMounted, setFilterModalMounted] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  useEffect(() => {
    return () => {
      if (refreshTimerRef.current !== null) {
        clearTimeout(refreshTimerRef.current);
      }
    };
  }, []);

  const handleBack = useCallback(() => {
    Keyboard.dismiss();
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/");
    }
  }, []);

  const handleRefresh = useCallback(() => {
    if (refreshTimerRef.current !== null) {
      clearTimeout(refreshTimerRef.current);
    }
    setRefreshing(true);
    refresh();
    refreshTimerRef.current = setTimeout(() => {
      refreshTimerRef.current = null;
      setRefreshing(false);
    }, 220);
  }, [refresh]);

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
    if (!filterModalMounted) {
      return [];
    }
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
  }, [filterModalMounted, storeAccounts, transactions]);

  const availableMonths = useMemo(
    () => (filterModalMounted ? getAvailableMonths(transactions) : []),
    [filterModalMounted, transactions]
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

  const shouldComputeSummary =
    hasActiveFilter && filteredTransactions.length > 0;

  const filteredSummary = useMemo(
    () =>
      shouldComputeSummary
        ? computeFilteredTransactionsSummary(filteredTransactions)
        : null,
    [shouldComputeSummary, filteredTransactions]
  );

  const summaryHeadline = useMemo(
    () =>
      filteredSummary
        ? formatFilteredSummaryHeadline(filteredSummary, directionFilter)
        : null,
    [filteredSummary, directionFilter]
  );

  const summaryValueColor =
    hideAmounts || !summaryHeadline
      ? colors.textSecondary
      : summaryHeadline.tone === "success"
        ? colors.accentGreen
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
        count: section.data.length,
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

  const handleClearAllFilters = useCallback(() => {
    setAccountFilter(null);
    setCategoryFilter(null);
    setMonthFilter(null);
    setDateFilter(null);
    setSearchQuery("");
    setDirectionFilter("all");
  }, []);

  const keyExtractor = useCallback(
    (item: TransactionListItem) => item.key,
    []
  );

  const cardShadow = isDark ? undefined : styles.lightCardShadow;

  const renderItem = useCallback(
    ({ item }: ListRenderItemInfo<TransactionListItem>) => {
      if (item.kind === "header") {
        return (
          <View
            style={[
              styles.sectionHeaderSlice,
              {
                backgroundColor: colors.card,
                borderColor: colors.cardBorderSoft,
              },
            ]}
          >
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              {item.title}
            </Text>
            <Text
              style={[styles.sectionCount, { color: colors.textSecondary }]}
            >
              {`${item.count}`}
            </Text>
          </View>
        );
      }

      return (
        <View
          style={[
            styles.sectionRowSlice,
            {
              backgroundColor: colors.card,
              borderColor: colors.cardBorderSoft,
            },
            item.isLastInSection && styles.sectionRowLastSlice,
          ]}
        >
          <HomeTransactionRow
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
    [colors.card, colors.cardBorderSoft, colors.text, colors.textSecondary, handleOpenEdit, hideAmounts]
  );

  return (
    <SafeAreaView
      edges={["top", "bottom"]}
      style={[styles.root, { backgroundColor: colors.canvas }]}
    >
      {/* Centered Header Bar */}
      <View style={[styles.topBar, { backgroundColor: colors.canvas }]}>
        <Pressable
          onPress={handleBack}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={({ pressed }) => [
            styles.topBarBtn,
            {
              borderRadius: radii.pill,
              backgroundColor: pressed ? colors.surface : "transparent",
            },
          ]}
        >
          <ArrowLeftIcon size={20} color={colors.text} strokeWidth={2} />
        </Pressable>

        <View style={styles.topBarCenter}>
          <Text
            style={[styles.topBarTitle, { color: colors.text }]}
            numberOfLines={1}
          >
            Transactions
          </Text>
        </View>

        <Pressable
          onPress={toggleHideAmounts}
          accessibilityRole="button"
          accessibilityLabel={hideAmounts ? "Show amounts" : "Hide amounts"}
          accessibilityState={{ selected: hideAmounts }}
          style={({ pressed }) => [
            styles.topBarBtn,
            {
              borderRadius: radii.pill,
              backgroundColor: pressed ? colors.surface : "transparent",
            },
          ]}
        >
          {hideAmounts ? (
            <EyeOffIcon size={20} color={colors.textSecondary} />
          ) : (
            <EyeIcon size={20} color={colors.text} />
          )}
        </Pressable>
      </View>

      {/* Direction Filter Pills */}
      <View style={styles.directionPillsWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.directionPillsContent}
        >
          {DIRECTION_OPTIONS.map((opt) => {
            const isActive = directionFilter === opt.key;
            return (
              <Pressable
                key={opt.key}
                onPress={() => setDirectionFilter(opt.key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: isActive }}
                style={({ pressed }) => [
                  styles.directionPill,
                  {
                    borderRadius: radii.pill,
                    backgroundColor: isActive
                      ? colors.inkIsland
                      : "transparent",
                    borderWidth: isActive && isDark ? 1 : 0,
                    borderColor: colors.inkIslandBorder,
                    opacity: pressed ? 0.78 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.directionPillText,
                    {
                      color: isActive
                        ? colors.inkIslandText
                        : colors.textSecondary,
                      fontFamily: isActive
                        ? FONT_FAMILY.semiBold
                        : FONT_FAMILY.medium,
                    },
                  ]}
                >
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* Search & Filter Row */}
      <View style={styles.controlsWrap}>
        <View style={styles.searchRow}>
          <View
            style={[
              styles.searchBox,
              cardShadow,
              {
                backgroundColor: colors.card,
                borderColor: colors.cardBorderSoft,
                borderRadius: radii.pill,
              },
            ]}
          >
            <SearchIcon size={15} color={colors.textTertiary} />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search transactions"
              placeholderTextColor={colors.textTertiary}
              returnKeyType="search"
              style={[styles.searchInput, { color: colors.text }]}
            />
            {searchQuery.length > 0 ? (
              <Pressable
                onPress={() => setSearchQuery("")}
                accessibilityRole="button"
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
              setFilterModalMounted(true);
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
              activeFacetCount === 0 && cardShadow,
              {
                backgroundColor:
                  activeFacetCount > 0 ? colors.inkIsland : colors.card,
                borderColor:
                  activeFacetCount > 0
                    ? colors.inkIslandBorder
                    : colors.cardBorderSoft,
                borderRadius: radii.pill,
                opacity: pressed ? 0.78 : 1,
              },
            ]}
          >
            <FilterIcon
              size={18}
              color={activeFacetCount > 0 ? colors.inkIslandText : colors.text}
            />
            {activeFacetCount > 0 ? (
              <View
                style={[
                  styles.filterCountBadge,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.cardBorderSoft,
                  },
                ]}
              >
                <Text
                  style={[styles.filterCountText, { color: colors.text }]}
                >
                  {activeFacetCount}
                </Text>
              </View>
            ) : null}
          </Pressable>
        </View>

        {hasFacetChip ? (
          <View style={styles.activeFiltersRow}>
            {accountFilter !== null ? (
              <Pressable
                onPress={() => setAccountFilter(null)}
                accessibilityRole="button"
                accessibilityLabel={`Clear ${accountFilter} filter`}
                style={({ pressed }) => [
                  styles.filterChip,
                  styles.leadingFilterChip,
                  cardShadow,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.cardBorderSoft,
                    borderRadius: radii.pill,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                <AccountLogo name={accountFilter} size={18} shape="circle" />
                <Text style={[styles.filterChipLabel, { color: colors.text }]}>
                  {accountFilter}
                </Text>
                <CloseIcon size={11} color={colors.textSecondary} />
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
                    styles.leadingFilterChip,
                  cardShadow,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.cardBorderSoft,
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
                <CloseIcon size={11} color={colors.textSecondary} />
              </Pressable>
            ) : null}

            {monthFilter !== null ? (
              <Pressable
                onPress={() => setMonthFilter(null)}
                accessibilityRole="button"
                accessibilityLabel={`Clear ${formatMonthKeyLabel(monthFilter)} filter`}
                style={({ pressed }) => [
                  styles.filterChip,
                  cardShadow,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.cardBorderSoft,
                    borderRadius: radii.pill,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                <Text style={[styles.filterChipLabel, { color: colors.text }]}>
                  {formatMonthKeyLabel(monthFilter)}
                </Text>
                <CloseIcon size={11} color={colors.textSecondary} />
              </Pressable>
            ) : null}

            {dateFilter !== null ? (
              <Pressable
                onPress={() => setDateFilter(null)}
                accessibilityRole="button"
                accessibilityLabel={`Clear ${formatDateKeyShort(dateFilter)} filter`}
                style={({ pressed }) => [
                  styles.filterChip,
                  cardShadow,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.cardBorderSoft,
                    borderRadius: radii.pill,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                <Text style={[styles.filterChipLabel, { color: colors.text }]}>
                  {formatDateKeyShort(dateFilter)}
                </Text>
                <CloseIcon size={11} color={colors.textSecondary} />
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {summaryHeadline ? (
          <View
            accessible
            accessibilityLabel={`${summaryHeadline.countLabel}, ${
              hideAmounts ? "amount hidden" : summaryHeadline.valueLabel
            }`}
            style={[
              styles.summaryStrip,
              cardShadow,
              {
                backgroundColor: colors.card,
                borderColor: colors.cardBorderSoft,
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
              style={[styles.summaryStripValue, { color: summaryValueColor }]}
              numberOfLines={1}
            >
              {formatMaskedCurrency(summaryHeadline.valueLabel, hideAmounts)}
            </Text>
          </View>
        ) : null}
      </View>

      <AnimatedPaneTransition
        style={styles.listFlex}
        transitionKey={directionFilter}
        orderIndex={
          directionFilter === "debit"
            ? 1
            : directionFilter === "credit"
              ? 2
              : directionFilter === "transfer"
                ? 3
                : 0
        }
        distance={12}
      >
      <FlatList
        data={listItems}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        initialNumToRender={10}
        maxToRenderPerBatch={12}
        windowSize={7}
        removeClippedSubviews
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.textSecondary}
            colors={[colors.text]}
            progressBackgroundColor={colors.card}
          />
        }
        ListEmptyComponent={
          transactions.length === 0 ? (
            <View
              style={[
                styles.emptyCard,
                cardShadow,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.cardBorderSoft,
                },
              ]}
            >
              <Text style={[styles.emptyTitle, { color: colors.text }]}>
                No transactions yet
              </Text>
              <Text style={[styles.emptyBody, { color: colors.textSecondary }]}>
                Share any Google Pay receipt screenshot to MoneyMe to log it
                automatically, or add a transaction manually.
              </Text>
              <Pressable
                onPress={() => {
                  Keyboard.dismiss();
                  router.push("/transaction-form");
                }}
                accessibilityRole="button"
                accessibilityLabel="Add Transaction"
                style={({ pressed }) => [
                  styles.emptyCta,
                  {
                    backgroundColor: colors.inkIsland,
                    borderRadius: radii.pill,
                    borderWidth: isDark ? 1 : 0,
                    borderColor: colors.inkIslandBorder,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <Text
                  style={[styles.emptyCtaText, { color: colors.inkIslandText }]}
                >
                  Add Transaction
                </Text>
              </Pressable>
            </View>
          ) : (
            <View
              style={[
                styles.emptyCard,
                cardShadow,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.cardBorderSoft,
                },
              ]}
            >
              <Text style={[styles.emptyTitle, { color: colors.text }]}>
                No matching transactions
              </Text>
              <Text style={[styles.emptyBody, { color: colors.textSecondary }]}>
                Try adjusting your search or filter.
              </Text>
              <Pressable
                onPress={handleClearAllFilters}
                accessibilityRole="button"
                accessibilityLabel="Clear filters"
                style={({ pressed }) => [
                  styles.emptyCta,
                  {
                    backgroundColor: colors.inkIsland,
                    borderRadius: radii.pill,
                    borderWidth: isDark ? 1 : 0,
                    borderColor: colors.inkIslandBorder,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <Text
                  style={[styles.emptyCtaText, { color: colors.inkIslandText }]}
                >
                  Clear filters
                </Text>
              </Pressable>
            </View>
          )
        }
      />
      </AnimatedPaneTransition>

      {filterModalMounted ? (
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
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  topBar: {
    minHeight: 54,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
  },
  listFlex: {
    flex: 1,
  },
  topBarBtn: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  topBarCenter: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  topBarTitle: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 17,
    lineHeight: 22,
    letterSpacing: -0.3,
  },
  directionPillsWrap: {
    paddingTop: 4,
    paddingBottom: 12,
  },
  directionPillsContent: {
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  directionPill: {
    height: 36,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  directionPillText: {
    fontSize: 14,
    lineHeight: 18,
  },
  controlsWrap: {
    paddingHorizontal: 18,
  },
  lightCardShadow: {
    boxShadow: "0px 1px 2px rgba(10, 10, 11, 0.03)",
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 12,
  },
  searchBox: {
    flex: 1,
    height: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    height: 44,
    fontFamily: FONT_FAMILY.regular,
    fontSize: 14.5,
    lineHeight: 20,
    paddingVertical: 0,
    textAlignVertical: "center",
  },
  filterBtn: {
    width: 44,
    height: 44,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
    flexShrink: 0,
  },
  filterCountBadge: {
    position: "absolute",
    top: -3,
    right: -3,
    minWidth: 17,
    height: 17,
    borderRadius: 999,
    borderWidth: 1,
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
  activeFiltersRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
    marginBottom: 12,
  },
  filterChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  leadingFilterChip: {
    paddingLeft: 6,
  },
  filterChipLabel: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 12.5,
    lineHeight: 17,
  },
  summaryStrip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    borderRadius: 16,
    borderCurve: "continuous",
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 12,
  },
  summaryStripCount: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 12.5,
    lineHeight: 17,
  },
  summaryStripValue: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 13.5,
    lineHeight: 18,
    fontVariant: ["tabular-nums"],
  },
  listContent: {
    paddingHorizontal: 18,
    paddingTop: 2,
    paddingBottom: 28,
  },
  sectionHeaderSlice: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderCurve: "continuous",
    paddingTop: 18,
    paddingHorizontal: 18,
    paddingBottom: 6,
  },
  sectionTitle: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 15.5,
    lineHeight: 21,
    letterSpacing: -0.2,
  },
  sectionCount: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12.5,
    lineHeight: 16,
    fontVariant: ["tabular-nums"],
  },
  sectionRowSlice: {
    borderLeftWidth: 1,
    borderRightWidth: 1,
    paddingHorizontal: 18,
  },
  sectionRowLastSlice: {
    borderBottomWidth: 1,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    borderCurve: "continuous",
    paddingBottom: 10,
    marginBottom: 12,
  },
  emptyCard: {
    borderRadius: 24,
    borderWidth: 1,
    borderCurve: "continuous",
    alignItems: "center",
    paddingVertical: 28,
    paddingHorizontal: 22,
    gap: 8,
  },
  emptyTitle: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 16,
    lineHeight: 22,
    letterSpacing: -0.2,
  },
  emptyBody: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13.5,
    lineHeight: 19,
    textAlign: "center",
    marginBottom: 6,
  },
  emptyCta: {
    height: 38,
    paddingHorizontal: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyCtaText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 13.5,
    lineHeight: 18,
  },
});
