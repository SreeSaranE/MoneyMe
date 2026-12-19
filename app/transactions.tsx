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

import { TransactionRow } from "@/components/TransactionRow";
import {
  AccountLogo,
  CloseIcon,
  PillButton,
  SearchIcon,
  SectionLabel,
  SegmentedControl,
  StatusPill,
  SurfaceCard,
  TagIcon,
  TopBar,
  type SegmentOption,
} from "@/components/ui";
import type { TransactionWithDetails } from "@/data/db/types";
import {
  groupTransactionsByMonth,
  matchesAccountFilter,
} from "@/features/analytics/summaryService";
import { normalizeAccountLabel } from "@/features/onboarding/accountsCatalog";
import { useTransactionStore } from "@/store/useTransactionStore";
import { FONT_FAMILY, useTheme } from "@/theme";

type DirectionFilter = "all" | "debit" | "credit" | "transfer";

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
  { value: "debit", label: "Paid" },
  { value: "credit", label: "Received" },
  { value: "transfer", label: "Transfers" },
];

function normalizeRouteAccountParam(
  param: string | string[] | undefined
): string | null {
  const raw = Array.isArray(param) ? param[0] : param;
  if (!raw) {
    return null;
  }
  const normalized = normalizeAccountLabel(raw);
  return normalized || null;
}

export default function TransactionsScreen() {
  const { colors, radii, spacing, typography } = useTheme();
  const { account: accountParam } = useLocalSearchParams<{
    account?: string | string[];
  }>();
  const transactions = useTransactionStore((s) => s.transactions);
  const uncategorizedCount = useTransactionStore((s) => s.uncategorizedCount);
  const hideAmounts = useTransactionStore((s) => s.hideAmounts);
  const refresh = useTransactionStore((s) => s.refresh);

  const normalizedAccountParam = useMemo(
    () => normalizeRouteAccountParam(accountParam),
    [accountParam]
  );

  const [accountFilter, setAccountFilter] = useState<string | null>(
    () => normalizedAccountParam
  );
  const [searchQuery, setSearchQuery] = useState("");
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [directionFilter, setDirectionFilter] =
    useState<DirectionFilter>("all");

  useEffect(() => {
    setAccountFilter(normalizedAccountParam);
  }, [normalizedAccountParam]);

  const filteredTransactions = useMemo(() => {
    const query = deferredSearchQuery.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (
        accountFilter &&
        !matchesAccountFilter(tx.account, accountFilter, tx.toAccount)
      ) {
        return false;
      }
      if (directionFilter !== "all" && tx.direction !== directionFilter) {
        return false;
      }
      if (!query) {
        return true;
      }
      const cat = (
        tx.direction === "transfer"
          ? "Self Transfer"
          : (tx.categoryName ?? "Uncategorized")
      ).toLowerCase();
      const recipient = tx.recipientDisplayName.toLowerCase();
      const account = tx.account.toLowerCase();
      const toAccount = (tx.toAccount ?? "").toLowerCase();
      const desc = (tx.description ?? "").toLowerCase();
      const hasMatchingProduct = tx.products.some((p) =>
        p.name.toLowerCase().includes(query)
      );
      return (
        recipient.includes(query) ||
        cat.includes(query) ||
        account.includes(query) ||
        toAccount.includes(query) ||
        desc.includes(query) ||
        hasMatchingProduct
      );
    });
  }, [transactions, accountFilter, deferredSearchQuery, directionFilter]);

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

        <SegmentedControl
          options={DIRECTION_OPTIONS}
          value={directionFilter}
          onChange={setDirectionFilter}
          style={styles.filterSegment}
        />

        {accountFilter !== null ? (
          <View style={styles.accountFilterRow}>
            <Pressable
              onPress={() => setAccountFilter(null)}
              accessibilityRole="button"
              accessibilityLabel={`Clear ${accountFilter} filter`}
              style={({ pressed }) => [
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
              <Text style={[styles.accountFilterLabel, { color: colors.text }]}>
                {accountFilter}
              </Text>
              <CloseIcon size={12} color={colors.textSecondary} />
            </Pressable>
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
              <PillButton
                label="Open Share Probe"
                variant="secondary"
                size="md"
                onPress={() => {
                  Keyboard.dismiss();
                  router.push("/probe");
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
                  setSearchQuery("");
                  setDirectionFilter("all");
                }}
              />
            </SurfaceCard>
          )
        }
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
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 12,
    marginTop: 4,
    marginBottom: 12,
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
  accountFilterRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: -4,
    marginBottom: 12,
  },
  accountFilterChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    borderWidth: StyleSheet.hairlineWidth,
    paddingLeft: 6,
    paddingRight: 10,
    paddingVertical: 5,
    borderCurve: "continuous",
  },
  accountFilterLabel: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 13,
    lineHeight: 18,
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
