import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AppState,
  Keyboard,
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

import {
  CategoryEditorSheet,
  type CategoryEditorSheetSubmitPayload,
} from "@/components/CategoryEditorSheet";
import { CategoryPickerModal } from "@/components/CategoryPickerModal";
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
  getMsUntilNextLocalMidnight,
} from "@/features/analytics/summaryService";
import { buildCategoryUsageMap } from "@/features/categorization/categorySuggestions";
import type { CashflowDirection } from "@/features/parser/types";
import { useTransactionStore } from "@/store/useTransactionStore";
import { useTheme } from "@/theme";
import {
  formatCompactInr,
  formatMaskedCurrency,
  formatMaskedHeroAmount,
  formatMinorCurrency,
} from "@/utils/formatters";

export default function DashboardScreen() {
  const { colors, spacing, typography } = useTheme();
  const insets = useSafeAreaInsets();
  const headerHeight = useTabsHeaderHeight();
  const initialized = useTransactionStore((s) => s.initialized);
  const initError = useTransactionStore((s) => s.initError);
  const transactions = useTransactionStore((s) => s.transactions);
  const categories = useTransactionStore((s) => s.categories);
  const hideAmounts = useTransactionStore((s) => s.hideAmounts);
  const bootstrap = useTransactionStore((s) => s.bootstrap);
  const refresh = useTransactionStore((s) => s.refresh);
  const assignCategoryToRecipient = useTransactionStore(
    (s) => s.assignCategoryToRecipient
  );
  const addCategory = useTransactionStore((s) => s.addCategory);
  const dismissToast = useTransactionStore((s) => s.dismissToast);

  const [quickTriageTx, setQuickTriageTx] =
    useState<TransactionWithDetails | null>(null);
  const [pickerVisible, setPickerVisible] = useState(false);
  const pendingCreateRef = useRef<{
    tx: TransactionWithDetails;
    initialName: string;
  } | null>(null);
  const autoAssignTxRef = useRef<TransactionWithDetails | null>(null);
  const [editorVisible, setEditorVisible] = useState(false);
  const [editorDirection, setEditorDirection] =
    useState<CashflowDirection>("debit");
  const [editorInitialName, setEditorInitialName] = useState("");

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

  const last7Days = useMemo(
    () => computeLast7DaysSpend(transactions, clockTick, { sortedDesc: true }),
    [transactions, clockTick]
  );

  const netFlowParts = useMemo(
    () =>
      formatMaskedHeroAmount(monthSummary.netMinor, hideAmounts, "INR", {
        signed: true,
      }),
    [monthSummary.netMinor, hideAmounts]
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

  const handleOpenSummary = useCallback(() => {
    router.navigate("/summary");
  }, []);

  const handleInspectDay = useCallback((dateKey: string) => {
    router.push({
      pathname: "/transactions",
      params: { date: dateKey, direction: "debit" },
    });
  }, []);

  const handleQuickCategorize = useCallback((tx: TransactionWithDetails) => {
    if (tx.direction === "transfer" || tx.recipientId === null) {
      return;
    }
    pendingCreateRef.current = null;
    setQuickTriageTx(tx);
    setPickerVisible(true);
  }, []);

  const handleClosePicker = useCallback(() => {
    Keyboard.dismiss();
    setPickerVisible(false);
  }, []);

  const handlePickerSelect = useCallback(
    (categoryId: number | null) => {
      if (
        categoryId !== null &&
        quickTriageTx !== null &&
        quickTriageTx.recipientId !== null &&
        quickTriageTx.direction !== "transfer"
      ) {
        assignCategoryToRecipient(
          quickTriageTx.recipientId,
          categoryId,
          quickTriageTx.direction
        );
      }
      setPickerVisible(false);
    },
    [quickTriageTx, assignCategoryToRecipient]
  );

  const handlePickerRequestCreate = useCallback(
    (initialName: string) => {
      if (quickTriageTx) {
        pendingCreateRef.current = { tx: quickTriageTx, initialName };
      }
      setPickerVisible(false);
    },
    [quickTriageTx]
  );

  const handlePickerDismissed = useCallback(() => {
    const pending = pendingCreateRef.current;
    pendingCreateRef.current = null;
    setQuickTriageTx(null);

    if (pending) {
      autoAssignTxRef.current = pending.tx;
      setEditorDirection(
        pending.tx.direction === "credit" ? "credit" : "debit"
      );
      setEditorInitialName(pending.initialName);
      setEditorVisible(true);
    }
  }, []);

  const handleCloseEditor = useCallback(() => {
    Keyboard.dismiss();
    setEditorVisible(false);
  }, []);

  const handleEditorDismissed = useCallback(() => {
    setEditorInitialName("");
    autoAssignTxRef.current = null;
  }, []);

  const handleSubmitNewCategory = useCallback(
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
            c.name.trim().toLocaleLowerCase() === lower
        );
      if (isDuplicate) {
        return `Category "${trimmed}" already exists.`;
      }

      const ok = addCategory({
        name: trimmed,
        direction: payload.direction,
        color: payload.color,
        icon: payload.icon,
      });

      if (ok) {
        const target = autoAssignTxRef.current;
        autoAssignTxRef.current = null;
        if (
          target &&
          target.recipientId !== null &&
          target.direction !== "transfer"
        ) {
          const created = useTransactionStore
            .getState()
            .categories.find(
              (c) =>
                c.direction === payload.direction &&
                c.name.trim().toLocaleLowerCase() === lower
            );
          if (created) {
            assignCategoryToRecipient(
              target.recipientId,
              created.id,
              target.direction
            );
          }
        }
        return null;
      }

      const message =
        useTransactionStore.getState().toast?.message ??
        "Could not save category.";
      dismissToast();
      return message;
    },
    [addCategory, assignCategoryToRecipient, dismissToast]
  );

  const receivedFormatted = useMemo(
    () =>
      formatCompactInr(monthSummary.totalCreditMinor, {
        compactThresholdRupees: 100000,
      }),
    [monthSummary.totalCreditMinor]
  );

  const spentFormatted = useMemo(
    () =>
      formatCompactInr(monthSummary.totalDebitMinor, {
        compactThresholdRupees: 100000,
      }),
    [monthSummary.totalDebitMinor]
  );

  const heroColor =
    hideAmounts || monthSummary.netMinor === 0
      ? colors.text
      : monthSummary.netMinor > 0
        ? colors.success
        : colors.danger;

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
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.textSecondary}
            colors={[colors.accent]}
            progressBackgroundColor={colors.card}
          />
        }
      >
        {!initialized && initError ? (
          errorCard
        ) : !initialized ? (
          <SurfaceCard style={styles.emptyCard}>
            <Text style={[typography.body, { color: colors.textSecondary }]}>
              Loading transactions...
            </Text>
          </SurfaceCard>
        ) : (
          <>
            {errorCard}

            <Pressable
              onPress={handleOpenSummary}
              accessibilityRole="button"
              accessibilityLabel={`Net flow in ${monthSummary.month.label}, ${
                hideAmounts
                  ? "amount hidden"
                  : `${monthSummary.netMinor > 0 ? "+" : ""}${formatMinorCurrency(
                      monthSummary.netMinor
                    )}`
              }. View monthly summary`}
              style={({ pressed }) => ({ opacity: pressed ? 0.72 : 1 })}
            >
              <SectionLabel tight style={styles.kpiLabel}>
                {`Net Flow · ${monthSummary.month.label}`}
              </SectionLabel>

              <Text
                style={[typography.heroKpi, { color: heroColor }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.6}
              >
                {netFlowParts.wholePart}
                <Text
                  style={[
                    typography.heroKpiDecimals,
                    { color: colors.textSecondary },
                  ]}
                >
                  {netFlowParts.decimalPart}
                </Text>
              </Text>
            </Pressable>

            <View style={styles.chipsRow}>
              <MetricChip
                dotTone="success"
                value={formatMaskedCurrency(receivedFormatted, hideAmounts)}
                label="received"
                onPress={handleOpenSummary}
                accessibilityLabel={`Received ${
                  hideAmounts ? "amount hidden" : receivedFormatted
                }. View monthly summary`}
              />
              <MetricChip
                dotTone="danger"
                value={formatMaskedCurrency(spentFormatted, hideAmounts)}
                label="spent"
                onPress={handleOpenSummary}
                accessibilityLabel={`Spent ${
                  hideAmounts ? "amount hidden" : spentFormatted
                }. View monthly summary`}
              />
            </View>

            <SevenDayChart
              summary={last7Days}
              hideAmounts={hideAmounts}
              onInspectDay={handleInspectDay}
            />

            <View style={styles.sectionHeader}>
              <SectionLabel style={styles.transactionLabel}>
                Recent Transactions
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
                  label="Add Transaction"
                  variant="primary"
                  size="md"
                  onPress={() =>
                    router.push({
                      pathname: "/transaction-form",
                      params: { direction: "debit" },
                    })
                  }
                />
              </SurfaceCard>
            ) : (
              <SurfaceCard>
                {recentTransactions.map((tx, idx) => (
                  <TransactionRow
                    key={tx.id}
                    transaction={tx}
                    onPress={handleOpenEdit}
                    onPressUncategorizedBadge={handleQuickCategorize}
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

      <CategoryPickerModal
        visible={pickerVisible}
        title="Choose Category"
        subtitle={
          quickTriageTx
            ? `${quickTriageTx.recipientDisplayName} · ${formatMaskedCurrency(
                formatMinorCurrency(quickTriageTx.amountMinor),
                hideAmounts
              )}`
            : null
        }
        direction={
          quickTriageTx?.direction === "credit" ? "credit" : "debit"
        }
        categories={
          quickTriageTx?.direction === "credit"
            ? creditCategories
            : debitCategories
        }
        merchantName={quickTriageTx?.recipientDisplayName ?? null}
        usageByCategoryId={
          quickTriageTx?.direction === "credit"
            ? creditUsageMap
            : debitUsageMap
        }
        onSelect={handlePickerSelect}
        onRequestCreate={handlePickerRequestCreate}
        onClose={handleClosePicker}
        onDismissed={handlePickerDismissed}
      />

      <CategoryEditorSheet
        visible={editorVisible}
        editingCategory={null}
        initialDirection={editorDirection}
        initialName={editorInitialName}
        lockDirection
        onClose={handleCloseEditor}
        onDismissed={handleEditorDismissed}
        onSubmit={handleSubmitNewCategory}
      />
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
