import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  AppState,
  Keyboard,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  CategoryEditorSheet,
  type CategoryEditorSheetSubmitPayload,
} from "@/components/CategoryEditorSheet";
import { CategoryPickerModal } from "@/components/CategoryPickerModal";
import { HomeCategoriesPane } from "@/components/home/HomeCategoriesPane";
import { HomeInsightsPane } from "@/components/home/HomeInsightsPane";
import { HomeOverviewPane } from "@/components/home/HomeOverviewPane";
import { useTabsHeaderHeight } from "@/components/TabsTopBar";
import { PillButton, SurfaceCard } from "@/components/ui";
import type { CategoryRecord, TransactionWithDetails } from "@/data/db/types";
import type {
  LearnedRecipientSummary,
  UncategorizedRecipientSummary,
} from "@/data/repositories/recipientRepository";
import {
  computeAccountSummaries,
  computeLast7DaysSpend,
  computeMonthlySummary,
  getAvailableMonths,
  getMsUntilNextLocalMidnight,
} from "@/features/analytics/summaryService";
import {
  buildCategoryUsageMap,
  formatCategoryDeleteMessage,
} from "@/features/categorization/categorySuggestions";
import type { CashflowDirection } from "@/features/parser/types";
import { useTransactionStore } from "@/store/useTransactionStore";
import { FONT_FAMILY, useTheme } from "@/theme";
import {
  formatMaskedCurrency,
  formatTrimmedCurrency,
} from "@/utils/formatters";

type HomeSubTab = "overview" | "insights" | "categories";

type PickerTarget =
  | {
      kind: "pending";
      recipientId: number;
      displayName: string;
      direction: CashflowDirection;
      amountMinor: number;
      txCount?: number;
    }
  | {
      kind: "learned";
      rule: LearnedRecipientSummary;
    };

function getPickerTargetDirection(target: PickerTarget): CashflowDirection {
  return target.kind === "pending" ? target.direction : target.rule.direction;
}

function getPickerTargetRecipientId(target: PickerTarget): number {
  return target.kind === "pending" ? target.recipientId : target.rule.id;
}

function getFirstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

const SUB_TABS: readonly { key: HomeSubTab; label: string }[] = [
  { key: "overview", label: "Overview" },
  { key: "insights", label: "Insights" },
  { key: "categories", label: "Categories" },
];

export default function DashboardScreen() {
  const params = useLocalSearchParams<{
    tab?: string | string[];
    expandRules?: string | string[];
  }>();
  const { colors, isDark, radii, typography } = useTheme();
  const insets = useSafeAreaInsets();
  const headerHeight = useTabsHeaderHeight();

  const initialized = useTransactionStore((s) => s.initialized);
  const initError = useTransactionStore((s) => s.initError);
  const transactions = useTransactionStore((s) => s.transactions);
  const accounts = useTransactionStore((s) => s.accounts);
  const categories = useTransactionStore((s) => s.categories);
  const uncategorizedRecipients = useTransactionStore(
    (s) => s.uncategorizedRecipients
  );
  const learnedRecipients = useTransactionStore((s) => s.learnedRecipients);
  const pendingRecipientCount = useTransactionStore(
    (s) => s.pendingRecipientCount
  );
  const hideAmounts = useTransactionStore((s) => s.hideAmounts);
  const bootstrap = useTransactionStore((s) => s.bootstrap);
  const refresh = useTransactionStore((s) => s.refresh);
  const assignCategoryToRecipient = useTransactionStore(
    (s) => s.assignCategoryToRecipient
  );
  const clearLearnedRecipientCategory = useTransactionStore(
    (s) => s.clearLearnedRecipientCategory
  );
  const addCategory = useTransactionStore((s) => s.addCategory);
  const editCategory = useTransactionStore((s) => s.editCategory);
  const removeCategory = useTransactionStore((s) => s.removeCategory);
  const dismissToast = useTransactionStore((s) => s.dismissToast);

  const [activeSubTab, setActiveSubTab] = useState<HomeSubTab>("overview");
  const [selectedCategoryDirection, setSelectedCategoryDirection] =
    useState<CashflowDirection>("debit");
  const [autoCatExpandSignal, setAutoCatExpandSignal] = useState(0);

  const [pickerTarget, setPickerTarget] = useState<PickerTarget | null>(null);
  const [pickerVisible, setPickerVisible] = useState(false);
  const pendingCreateRef = useRef<{
    target: PickerTarget;
    initialName: string;
  } | null>(null);
  const autoAssignTargetRef = useRef<PickerTarget | null>(null);

  const [editorVisible, setEditorVisible] = useState(false);
  const [editingCategory, setEditingCategory] =
    useState<CategoryRecord | null>(null);
  const [editorDirection, setEditorDirection] =
    useState<CashflowDirection>("debit");
  const [editorInitialName, setEditorInitialName] = useState("");
  const [editorLockDirection, setEditorLockDirection] = useState(false);
  const editingCategoryIdRef = useRef<number | null>(null);
  editingCategoryIdRef.current = editingCategory?.id ?? null;

  const tabParam = getFirstParam(params.tab);
  const expandRulesParam = getFirstParam(params.expandRules);

  useEffect(() => {
    if (!tabParam && !expandRulesParam) {
      return;
    }
    if (
      tabParam === "overview" ||
      tabParam === "insights" ||
      tabParam === "categories"
    ) {
      setActiveSubTab(tabParam);
    }
    if (tabParam === "categories" && expandRulesParam === "1") {
      setAutoCatExpandSignal((prev) => prev + 1);
    }
    router.setParams({ tab: undefined, expandRules: undefined });
  }, [tabParam, expandRulesParam]);

  const debitCategories = useMemo(
    () => categories.filter((c) => c.direction === "debit"),
    [categories]
  );
  const creditCategories = useMemo(
    () => categories.filter((c) => c.direction === "credit"),
    [categories]
  );
  const debitUsageMap = useMemo(
    () => buildCategoryUsageMap(transactions, "debit"),
    [transactions]
  );
  const creditUsageMap = useMemo(
    () => buildCategoryUsageMap(transactions, "credit"),
    [transactions]
  );
  const ruleCountByCategoryId = useMemo(() => {
    const counts = new Map<number, number>();
    for (const rule of learnedRecipients) {
      counts.set(
        rule.learnedCategoryId,
        (counts.get(rule.learnedCategoryId) ?? 0) + 1
      );
    }
    return counts;
  }, [learnedRecipients]);

  const [clockTick, setClockTick] = useState(() => Date.now());
  const [refreshing, setRefreshing] = useState(false);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        setClockTick(Date.now());
      }
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    const delayMs = getMsUntilNextLocalMidnight(clockTick);
    const timer = setTimeout(() => {
      setClockTick(Date.now());
    }, delayMs);
    return () => clearTimeout(timer);
  }, [clockTick]);

  useEffect(() => {
    return () => {
      if (refreshTimerRef.current !== null) {
        clearTimeout(refreshTimerRef.current);
      }
    };
  }, []);

  const handleRefresh = useCallback(() => {
    if (refreshTimerRef.current !== null) {
      clearTimeout(refreshTimerRef.current);
    }
    setRefreshing(true);
    setClockTick(Date.now());
    refresh();
    refreshTimerRef.current = setTimeout(() => {
      refreshTimerRef.current = null;
      setRefreshing(false);
    }, 220);
  }, [refresh]);

  const availableMonths = useMemo(
    () => getAvailableMonths(transactions, clockTick),
    [transactions, clockTick]
  );

  const [selectedInsightMonthKey, setSelectedInsightMonthKey] = useState<string>(
    () => availableMonths[0]?.key ?? ""
  );

  useEffect(() => {
    if (
      availableMonths.length > 0 &&
      !availableMonths.some((m) => m.key === selectedInsightMonthKey)
    ) {
      setSelectedInsightMonthKey(availableMonths[0].key);
    }
  }, [availableMonths, selectedInsightMonthKey]);

  const monthSummary = useMemo(() => {
    const now = new Date(clockTick);
    return computeMonthlySummary(
      transactions,
      {
        year: now.getFullYear(),
        month: now.getMonth(),
      },
      { sortedDesc: true }
    );
  }, [transactions, clockTick]);

  const activeInsightMonth = useMemo(
    () =>
      availableMonths.find((m) => m.key === selectedInsightMonthKey) ??
      monthSummary.month,
    [availableMonths, selectedInsightMonthKey, monthSummary.month]
  );

  const isCurrentInsightMonth =
    activeInsightMonth.key === monthSummary.month.key;

  const insightSummary = useMemo(
    () =>
      isCurrentInsightMonth
        ? monthSummary
        : computeMonthlySummary(transactions, activeInsightMonth, {
            sortedDesc: true,
          }),
    [isCurrentInsightMonth, monthSummary, transactions, activeInsightMonth]
  );

  const last7Days = useMemo(
    () => computeLast7DaysSpend(transactions, clockTick, { sortedDesc: true }),
    [transactions, clockTick]
  );

  const accountSummary = useMemo(
    () => computeAccountSummaries(transactions, accounts, null),
    [transactions, accounts]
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

  const handleOpenInsights = useCallback(() => {
    setActiveSubTab("insights");
  }, []);

  const handleOpenIncome = useCallback(() => {
    router.push({
      pathname: "/transactions",
      params: { direction: "credit", month: monthSummary.month.key },
    });
  }, [monthSummary.month.key]);

  const handleOpenSpending = useCallback(() => {
    router.push({
      pathname: "/transactions",
      params: { direction: "debit", month: monthSummary.month.key },
    });
  }, [monthSummary.month.key]);

  const handleOpenAllTransactions = useCallback(() => {
    router.push("/transactions");
  }, []);

  const handleOpenAccounts = useCallback(() => {
    router.push("/accounts");
  }, []);

  const handleOpenAccountTransactions = useCallback((accountName: string) => {
    router.push({
      pathname: "/transactions",
      params: { account: accountName },
    });
  }, []);

  const handleAddExpense = useCallback(() => {
    router.push({
      pathname: "/transaction-form",
      params: { direction: "debit" },
    });
  }, []);

  const handleAddIncome = useCallback(() => {
    router.push({
      pathname: "/transaction-form",
      params: { direction: "credit" },
    });
  }, []);

  const handleAddTransfer = useCallback(() => {
    router.push("/self-transfer");
  }, []);

  const handleOpenManageAccounts = useCallback(() => {
    router.push("/manage-accounts");
  }, []);

  const handleInspectDay = useCallback((dateKey: string) => {
    router.push({
      pathname: "/transactions",
      params: { date: dateKey, direction: "debit" },
    });
  }, []);

  const handleOpenCategory = useCallback(
    (
      categoryId: number | null,
      monthKey: string,
      direction: CashflowDirection
    ) => {
      router.push({
        pathname: "/transactions",
        params: {
          category: categoryId === null ? "uncategorized" : String(categoryId),
          month: monthKey,
          direction,
        },
      });
    },
    []
  );

  const openPicker = useCallback((target: PickerTarget) => {
    Keyboard.dismiss();
    pendingCreateRef.current = null;
    setPickerTarget(target);
    setPickerVisible(true);
  }, []);

  const handleQuickCategorizeTx = useCallback(
    (tx: TransactionWithDetails) => {
      if (tx.direction === "transfer" || tx.recipientId === null) {
        return;
      }
      openPicker({
        kind: "pending",
        recipientId: tx.recipientId,
        displayName: tx.recipientDisplayName,
        direction: tx.direction,
        amountMinor: tx.amountMinor,
      });
    },
    [openPicker]
  );

  const handleChooseRecipientCategory = useCallback(
    (item: UncategorizedRecipientSummary) => {
      openPicker({
        kind: "pending",
        recipientId: item.id,
        displayName: item.displayName,
        direction: item.direction,
        amountMinor: item.totalAmountMinor,
        txCount: item.transactionCount,
      });
    },
    [openPicker]
  );

  const handleEditLearnedRule = useCallback(
    (rule: LearnedRecipientSummary) => {
      openPicker({
        kind: "learned",
        rule,
      });
    },
    [openPicker]
  );

  const handleRemoveLearnedRule = useCallback(
    (rule: LearnedRecipientSummary) => {
      const directionWord = rule.direction === "credit" ? "income" : "expense";
      Alert.alert(
        "Remove auto-categorization?",
        `Stop auto-categorizing future ${directionWord} transactions for ${rule.displayName}? Past transactions will keep their category.`,
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Remove",
            style: "destructive",
            onPress: () => {
              clearLearnedRecipientCategory(rule.id, rule.direction);
            },
          },
        ]
      );
    },
    [clearLearnedRecipientCategory]
  );

  const handleClosePicker = useCallback(() => {
    Keyboard.dismiss();
    setPickerVisible(false);
  }, []);

  const handlePickerSelect = useCallback(
    (categoryId: number | null) => {
      if (categoryId !== null && pickerTarget !== null) {
        assignCategoryToRecipient(
          getPickerTargetRecipientId(pickerTarget),
          categoryId,
          getPickerTargetDirection(pickerTarget)
        );
      }
      setPickerVisible(false);
    },
    [pickerTarget, assignCategoryToRecipient]
  );

  const handlePickerRequestCreate = useCallback(
    (initialName: string) => {
      if (pickerTarget) {
        pendingCreateRef.current = { target: pickerTarget, initialName };
      }
      setPickerVisible(false);
    },
    [pickerTarget]
  );

  const handlePickerDismissed = useCallback(() => {
    const pending = pendingCreateRef.current;
    pendingCreateRef.current = null;
    setPickerTarget(null);

    if (pending) {
      autoAssignTargetRef.current = pending.target;
      setEditingCategory(null);
      setEditorDirection(getPickerTargetDirection(pending.target));
      setEditorInitialName(pending.initialName);
      setEditorLockDirection(true);
      setEditorVisible(true);
    }
  }, []);

  const handleCloseEditor = useCallback(() => {
    Keyboard.dismiss();
    setEditorVisible(false);
  }, []);

  const handleEditorDismissed = useCallback(() => {
    setEditingCategory(null);
    setEditorInitialName("");
    setEditorLockDirection(false);
    autoAssignTargetRef.current = null;
  }, []);

  const handleOpenCreateCategory = useCallback(
    (initialDirection: CashflowDirection) => {
      autoAssignTargetRef.current = null;
      setEditingCategory(null);
      setEditorDirection(initialDirection);
      setEditorInitialName("");
      setEditorLockDirection(false);
      setEditorVisible(true);
    },
    []
  );

  const handleOpenEditCategory = useCallback((cat: CategoryRecord) => {
    autoAssignTargetRef.current = null;
    setEditingCategory(cat);
    setEditorDirection(cat.direction);
    setEditorInitialName("");
    setEditorLockDirection(false);
    setEditorVisible(true);
  }, []);

  const handleSubmitCategory = useCallback(
    (payload: CategoryEditorSheetSubmitPayload): string | null => {
      const trimmed = payload.name.trim();
      if (!trimmed) {
        return "Category name cannot be empty.";
      }
      const lower = trimmed.toLocaleLowerCase();
      const isDuplicate = useTransactionStore
        .getState()
        .categories.some(
          (c) =>
            c.direction === payload.direction &&
            c.name.trim().toLocaleLowerCase() === lower &&
            c.id !== payload.editingCategoryId
        );
      if (isDuplicate) {
        return `Category "${trimmed}" already exists.`;
      }

      const ok =
        payload.editingCategoryId !== null
          ? editCategory(payload.editingCategoryId, {
              name: trimmed,
              direction: payload.direction,
              color: payload.color,
              icon: payload.icon,
            })
          : addCategory({
              name: trimmed,
              direction: payload.direction,
              color: payload.color,
              icon: payload.icon,
            });

      if (ok) {
        if (payload.editingCategoryId === null && autoAssignTargetRef.current) {
          const target = autoAssignTargetRef.current;
          autoAssignTargetRef.current = null;
          const created = useTransactionStore
            .getState()
            .categories.find(
              (c) =>
                c.direction === payload.direction &&
                c.name.trim().toLocaleLowerCase() === lower
            );
          if (created) {
            assignCategoryToRecipient(
              getPickerTargetRecipientId(target),
              created.id,
              getPickerTargetDirection(target)
            );
          }
        }
        setSelectedCategoryDirection(payload.direction);
        return null;
      }

      const message =
        useTransactionStore.getState().toast?.message ??
        "Could not save category.";
      dismissToast();
      return message;
    },
    [addCategory, editCategory, assignCategoryToRecipient, dismissToast]
  );

  const handleConfirmDeleteCategory = useCallback(
    (category: CategoryRecord) => {
      const entryCount =
        category.direction === "credit"
          ? (creditUsageMap.get(category.id) ?? 0)
          : (debitUsageMap.get(category.id) ?? 0);
      const ruleCount = ruleCountByCategoryId.get(category.id) ?? 0;
      Alert.alert(
        `Delete "${category.name}"?`,
        formatCategoryDeleteMessage(entryCount, ruleCount),
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Delete",
            style: "destructive",
            onPress: () => {
              if (
                removeCategory(category.id) &&
                editingCategoryIdRef.current === category.id
              ) {
                handleCloseEditor();
              }
            },
          },
        ]
      );
    },
    [
      creditUsageMap,
      debitUsageMap,
      ruleCountByCategoryId,
      removeCategory,
      handleCloseEditor,
    ]
  );

  const pickerDirection: CashflowDirection = pickerTarget
    ? getPickerTargetDirection(pickerTarget)
    : "debit";
  const pickerCategories =
    pickerDirection === "credit" ? creditCategories : debitCategories;
  const pickerUsageMap =
    pickerDirection === "credit" ? creditUsageMap : debitUsageMap;
  const pickerMerchantName = pickerTarget
    ? pickerTarget.kind === "pending"
      ? pickerTarget.displayName
      : pickerTarget.rule.displayName
    : null;
  const pickerSelectedCategoryId =
    pickerTarget?.kind === "learned"
      ? pickerTarget.rule.learnedCategoryId
      : null;
  const pickerSubtitle = pickerTarget
    ? pickerTarget.kind === "pending"
      ? pickerTarget.txCount !== undefined
        ? `${pickerTarget.displayName} · ${pickerTarget.txCount} tx · ${formatMaskedCurrency(
            formatTrimmedCurrency(pickerTarget.amountMinor),
            hideAmounts
          )}`
        : `${pickerTarget.displayName} · ${formatMaskedCurrency(
            formatTrimmedCurrency(pickerTarget.amountMinor),
            hideAmounts
          )}`
      : `${pickerTarget.rule.displayName} · ${pickerTarget.rule.categoryName}`
    : null;

  const errorCard = initError ? (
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
        onPress={initialized ? handleRefresh : bootstrap}
      />
    </SurfaceCard>
  ) : null;

  return (
    <View
      style={[
        styles.root,
        { backgroundColor: colors.canvas, paddingTop: headerHeight },
      ]}
    >
      {/* Sub-Tab Pill Row */}
      <View style={[styles.subTabsRow, { backgroundColor: colors.canvas }]}>
        {SUB_TABS.map((tab) => {
          const isActive = activeSubTab === tab.key;
          const showPendingDot =
            tab.key === "categories" && pendingRecipientCount > 0;
          return (
            <Pressable
              key={tab.key}
              onPress={() => setActiveSubTab(tab.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: isActive }}
              accessibilityLabel={
                showPendingDot
                  ? `${tab.label}, ${pendingRecipientCount} pending`
                  : tab.label
              }
              style={({ pressed }) => [
                styles.subTabPill,
                {
                  borderRadius: radii.pill,
                  backgroundColor: isActive ? colors.inkIsland : "transparent",
                  borderWidth: isActive && isDark ? 1 : 0,
                  borderColor: colors.inkIslandBorder,
                  opacity: pressed ? 0.78 : 1,
                },
              ]}
            >
              <Text
                style={[
                  styles.subTabText,
                  {
                    color: isActive
                      ? colors.inkIslandText
                      : colors.textSecondary,
                    fontFamily: isActive
                      ? FONT_FAMILY.semiBold
                      : FONT_FAMILY.medium,
                  },
                ]}
                numberOfLines={1}
              >
                {tab.label}
              </Text>
              {showPendingDot ? (
                <View
                  style={[
                    styles.pendingDot,
                    { backgroundColor: colors.warning },
                  ]}
                />
              ) : null}
            </Pressable>
          );
        })}
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingBottom: Math.max(insets.bottom, 16) + 20,
          },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.textSecondary}
            colors={[colors.text]}
            progressBackgroundColor={colors.card}
          />
        }
      >
        {!initialized && initError ? (
          errorCard
        ) : !initialized ? (
          <View
            style={[
              styles.loadingCard,
              {
                backgroundColor: colors.card,
                borderColor: colors.cardBorderSoft,
              },
            ]}
          >
            <Text style={[typography.body, { color: colors.textSecondary }]}>
              Loading transactions...
            </Text>
          </View>
        ) : (
          <>
            {errorCard}

            {activeSubTab === "overview" ? (
              <HomeOverviewPane
                monthSummary={monthSummary}
                accountItems={accountSummary.items}
                recentTransactions={recentTransactions}
                hideAmounts={hideAmounts}
                onOpenSummary={handleOpenInsights}
                onOpenIncome={handleOpenIncome}
                onOpenSpending={handleOpenSpending}
                onOpenAllTransactions={handleOpenAllTransactions}
                onOpenAccounts={handleOpenAccounts}
                onOpenAccountTransactions={handleOpenAccountTransactions}
                onAddExpense={handleAddExpense}
                onAddIncome={handleAddIncome}
                onAddTransfer={handleAddTransfer}
                onOpenManageAccounts={handleOpenManageAccounts}
                onEditTransaction={handleOpenEdit}
                onQuickCategorize={handleQuickCategorizeTx}
              />
            ) : activeSubTab === "insights" ? (
              <HomeInsightsPane
                months={availableMonths}
                activeMonth={activeInsightMonth}
                monthSummary={insightSummary}
                isCurrentMonth={isCurrentInsightMonth}
                last7Days={last7Days}
                hideAmounts={hideAmounts}
                onSelectMonthKey={setSelectedInsightMonthKey}
                onInspectDay={handleInspectDay}
                onOpenCategory={handleOpenCategory}
              />
            ) : (
              <HomeCategoriesPane
                uncategorizedRecipients={uncategorizedRecipients}
                learnedRecipients={learnedRecipients}
                debitCategories={debitCategories}
                creditCategories={creditCategories}
                debitUsageMap={debitUsageMap}
                creditUsageMap={creditUsageMap}
                ruleCountByCategoryId={ruleCountByCategoryId}
                selectedDirection={selectedCategoryDirection}
                onSelectDirection={setSelectedCategoryDirection}
                pendingRecipientCount={pendingRecipientCount}
                hideAmounts={hideAmounts}
                autoCatExpandSignal={autoCatExpandSignal}
                onChooseRecipientCategory={handleChooseRecipientCategory}
                onCreateCategory={handleOpenCreateCategory}
                onEditCategory={handleOpenEditCategory}
                onEditLearnedRule={handleEditLearnedRule}
                onRemoveLearnedRule={handleRemoveLearnedRule}
              />
            )}
          </>
        )}
      </ScrollView>

      <CategoryPickerModal
        visible={pickerVisible}
        title={
          pickerTarget?.kind === "learned"
            ? "Change Category"
            : "Choose Category"
        }
        subtitle={pickerSubtitle}
        direction={pickerDirection}
        categories={pickerCategories}
        selectedCategoryId={pickerSelectedCategoryId}
        merchantName={pickerMerchantName}
        usageByCategoryId={pickerUsageMap}
        onSelect={handlePickerSelect}
        onRequestCreate={handlePickerRequestCreate}
        onClose={handleClosePicker}
        onDismissed={handlePickerDismissed}
      />

      <CategoryEditorSheet
        visible={editorVisible}
        editingCategory={editingCategory}
        initialDirection={editorDirection}
        initialName={editorInitialName}
        lockDirection={editorLockDirection}
        affectedEntryCount={
          editingCategory
            ? editingCategory.direction === "credit"
              ? (creditUsageMap.get(editingCategory.id) ?? 0)
              : (debitUsageMap.get(editingCategory.id) ?? 0)
            : 0
        }
        affectedRuleCount={
          editingCategory
            ? (ruleCountByCategoryId.get(editingCategory.id) ?? 0)
            : 0
        }
        onClose={handleCloseEditor}
        onDismissed={handleEditorDismissed}
        onSubmit={handleSubmitCategory}
        onDelete={handleConfirmDeleteCategory}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  subTabsRow: {
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  subTabPill: {
    height: 36,
    paddingHorizontal: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  subTabText: {
    fontSize: 14,
    lineHeight: 18,
  },
  pendingDot: {
    width: 6,
    height: 6,
    borderRadius: 999,
  },
  content: {
    paddingHorizontal: 18,
    paddingTop: 2,
  },
  loadingCard: {
    borderRadius: 24,
    borderWidth: 1,
    paddingVertical: 28,
    paddingHorizontal: 20,
    alignItems: "center",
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
