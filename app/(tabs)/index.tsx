import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
} from "react";
import {
  AppState,
  Keyboard,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
} from "react-native";
import { router, useFocusEffect, useLocalSearchParams, type Href } from "expo-router";
import Reanimated, {
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";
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
import { PillButton, SurfaceCard, useConfirmDialog } from "@/components/ui";
import { useReduceMotion } from "@/hooks/useReduceMotion";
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
import {
  computeRecurringSummary,
  formatNextDueHint,
} from "@/features/recurring/recurringService";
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

function getSubTabIndex(tab: HomeSubTab): number {
  return tab === "overview" ? 0 : tab === "insights" ? 1 : 2;
}

export default function DashboardScreen() {
  const params = useLocalSearchParams<{
    tab?: string | string[];
    expandRules?: string | string[];
  }>();
  const { colors, isDark, radii, typography } = useTheme();
  const { confirm } = useConfirmDialog();
  const insets = useSafeAreaInsets();
  const headerHeight = useTabsHeaderHeight();
  const reduceMotion = useReduceMotion();
  const { width: windowWidth } = useWindowDimensions();

  const initialized = useTransactionStore((s) => s.initialized);
  const initError = useTransactionStore((s) => s.initError);
  const transactions = useTransactionStore((s) => s.transactions);
  const recurringPayments = useTransactionStore((s) => s.recurringPayments);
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
  const activeSubTabIndex = getSubTabIndex(activeSubTab);
  const activeSubTabIndexRef = useRef(activeSubTabIndex);
  activeSubTabIndexRef.current = activeSubTabIndex;

  const [pagerWidth, setPagerWidth] = useState(windowWidth);
  const pagerWidthSV = useSharedValue(windowWidth);
  const pagerRef = useRef<ComponentRef<typeof Reanimated.ScrollView>>(null);
  const scrollProgress = useSharedValue(0);
  const lastReportedIndexSV = useSharedValue(0);
  const programmaticTargetSV = useSharedValue(-1);

  const tabX0 = useSharedValue(0);
  const tabX1 = useSharedValue(0);
  const tabX2 = useSharedValue(0);
  const tabW0 = useSharedValue(0);
  const tabW1 = useSharedValue(0);
  const tabW2 = useSharedValue(0);
  const measuredMaskRef = useRef(0);
  const [pillsMeasured, setPillsMeasured] = useState(false);

  useEffect(() => {
    pagerWidthSV.value = pagerWidth;
  }, [pagerWidth, pagerWidthSV]);

  useEffect(() => {
    if (!initialized || pagerWidth <= 0) {
      return;
    }
    const targetIdx = activeSubTabIndexRef.current;
    scrollProgress.value = targetIdx;
    lastReportedIndexSV.value = targetIdx;
    programmaticTargetSV.value = -1;
    pagerRef.current?.scrollTo({
      x: targetIdx * pagerWidth,
      y: 0,
      animated: false,
    });
  }, [
    initialized,
    pagerWidth,
    scrollProgress,
    lastReportedIndexSV,
    programmaticTargetSV,
  ]);

  const handlePagerLayout = useCallback((e: LayoutChangeEvent) => {
    const nextWidth = e.nativeEvent.layout.width;
    if (nextWidth > 0) {
      setPagerWidth((prev) =>
        Math.abs(prev - nextWidth) < 0.5 ? prev : nextWidth
      );
    }
  }, []);

  const handleTabPillLayout = useCallback(
    (index: number, e: LayoutChangeEvent) => {
      const { x, width } = e.nativeEvent.layout;
      if (width <= 0) {
        return;
      }
      if (index === 0) {
        tabX0.value = x;
        tabW0.value = width;
      } else if (index === 1) {
        tabX1.value = x;
        tabW1.value = width;
      } else if (index === 2) {
        tabX2.value = x;
        tabW2.value = width;
      }
      measuredMaskRef.current |= 1 << index;
      if (measuredMaskRef.current === 0b111) {
        setPillsMeasured(true);
      }
    },
    [tabX0, tabX1, tabX2, tabW0, tabW1, tabW2]
  );

  const handleSwipeTabChange = useCallback((index: number) => {
    const nextTab = SUB_TABS[index]?.key;
    if (nextTab) {
      setActiveSubTab(nextTab);
    }
  }, []);

  const selectSubTab = useCallback(
    (nextTab: HomeSubTab, animated: boolean = !reduceMotion) => {
      const nextIndex = getSubTabIndex(nextTab);
      setActiveSubTab(nextTab);
      lastReportedIndexSV.value = nextIndex;
      if (!initialized || pagerWidth <= 0) {
        scrollProgress.value = nextIndex;
        programmaticTargetSV.value = -1;
        return;
      }
      if (animated) {
        programmaticTargetSV.value = nextIndex;
      } else {
        programmaticTargetSV.value = -1;
        scrollProgress.value = nextIndex;
      }
      pagerRef.current?.scrollTo({
        x: nextIndex * pagerWidth,
        y: 0,
        animated,
      });
    },
    [
      initialized,
      pagerWidth,
      reduceMotion,
      lastReportedIndexSV,
      scrollProgress,
      programmaticTargetSV,
    ]
  );

  const pagerScrollHandler = useAnimatedScrollHandler({
    onBeginDrag: () => {
      programmaticTargetSV.value = -1;
    },
    onScroll: (e) => {
      const w = pagerWidthSV.value;
      if (w <= 0) {
        return;
      }
      const progress = Math.min(2, Math.max(0, e.contentOffset.x / w));
      scrollProgress.value = progress;

      if (programmaticTargetSV.value !== -1) {
        if (Math.abs(progress - programmaticTargetSV.value) < 0.02) {
          programmaticTargetSV.value = -1;
        }
        return;
      }

      const rounded = Math.round(progress);
      if (rounded !== lastReportedIndexSV.value) {
        lastReportedIndexSV.value = rounded;
        runOnJS(handleSwipeTabChange)(rounded);
      }
    },
    onMomentumEnd: (e) => {
      const w = pagerWidthSV.value;
      if (w <= 0) {
        return;
      }
      const settled = Math.min(
        2,
        Math.max(0, Math.round(e.contentOffset.x / w))
      );
      programmaticTargetSV.value = -1;
      scrollProgress.value = settled;
      if (settled !== lastReportedIndexSV.value) {
        lastReportedIndexSV.value = settled;
        runOnJS(handleSwipeTabChange)(settled);
      }
    },
  });

  const pillIndicatorStyle = useAnimatedStyle(() => {
    const p = Math.min(2, Math.max(0, scrollProgress.value));
    const translateX = interpolate(
      p,
      [0, 1, 2],
      [tabX0.value, tabX1.value, tabX2.value],
      Extrapolation.CLAMP
    );
    const width = interpolate(
      p,
      [0, 1, 2],
      [tabW0.value, tabW1.value, tabW2.value],
      Extrapolation.CLAMP
    );
    return {
      width,
      transform: [{ translateX }],
    };
  });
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
      selectSubTab(tabParam, false);
    }
    if (tabParam === "categories" && expandRulesParam === "1") {
      setAutoCatExpandSignal((prev) => prev + 1);
    }
    router.setParams({ tab: undefined, expandRules: undefined });
  }, [tabParam, expandRulesParam, selectSubTab]);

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

  const recurringSummary = useMemo(
    () => computeRecurringSummary(recurringPayments, clockTick),
    [recurringPayments, clockTick]
  );

  const recurringNextDueHint = useMemo(
    () => formatNextDueHint(recurringSummary.nextDue),
    [recurringSummary.nextDue]
  );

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

  const navigatingRef = useRef(false);

  useFocusEffect(
    useCallback(() => {
      navigatingRef.current = false;
    }, [])
  );

  const pushGuarded = useCallback((target: Href) => {
    if (navigatingRef.current) {
      return;
    }
    navigatingRef.current = true;
    router.push(target);
  }, []);

  const handleOpenEdit = useCallback(
    (tx: TransactionWithDetails) => {
      pushGuarded({
        pathname:
          tx.direction === "transfer" ? "/self-transfer" : "/transaction-form",
        params: { id: String(tx.id) },
      });
    },
    [pushGuarded]
  );

  const handleOpenInsights = useCallback(() => {
    selectSubTab("insights");
  }, [selectSubTab]);

  const handleOpenIncome = useCallback(() => {
    pushGuarded({
      pathname: "/transactions",
      params: { direction: "credit", month: monthSummary.month.key },
    });
  }, [monthSummary.month.key, pushGuarded]);

  const handleOpenSpending = useCallback(() => {
    pushGuarded({
      pathname: "/transactions",
      params: { direction: "debit", month: monthSummary.month.key },
    });
  }, [monthSummary.month.key, pushGuarded]);

  const handleOpenAllTransactions = useCallback(() => {
    pushGuarded("/transactions");
  }, [pushGuarded]);

  const handleOpenAccounts = useCallback(() => {
    pushGuarded("/accounts");
  }, [pushGuarded]);

  const handleOpenAccountTransactions = useCallback(
    (accountName: string) => {
      pushGuarded({
        pathname: "/transactions",
        params: { account: accountName },
      });
    },
    [pushGuarded]
  );

  const handleAddExpense = useCallback(() => {
    pushGuarded({
      pathname: "/transaction-form",
      params: { direction: "debit" },
    });
  }, [pushGuarded]);

  const handleAddIncome = useCallback(() => {
    pushGuarded({
      pathname: "/transaction-form",
      params: { direction: "credit" },
    });
  }, [pushGuarded]);

  const handleAddTransfer = useCallback(() => {
    pushGuarded("/self-transfer");
  }, [pushGuarded]);

  const handleOpenRecurring = useCallback(() => {
    pushGuarded("/recurring");
  }, [pushGuarded]);

  const handleOpenManageAccounts = useCallback(() => {
    pushGuarded("/manage-accounts");
  }, [pushGuarded]);

  const handleInspectDay = useCallback(
    (dateKey: string) => {
      pushGuarded({
        pathname: "/transactions",
        params: { date: dateKey, direction: "debit" },
      });
    },
    [pushGuarded]
  );

  const handleOpenCategory = useCallback(
    (
      categoryId: number | null,
      monthKey: string,
      direction: CashflowDirection
    ) => {
      pushGuarded({
        pathname: "/transactions",
        params: {
          category: categoryId === null ? "uncategorized" : String(categoryId),
          month: monthKey,
          direction,
        },
      });
    },
    [pushGuarded]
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
      confirm({
        title: "Remove auto-categorization?",
        message: `Stop auto-categorizing future ${directionWord} transactions for ${rule.displayName}? Past transactions will keep their category.`,
        actions: [
          { label: "Cancel", tone: "cancel" },
          {
            label: "Remove",
            tone: "danger",
            onPress: () => {
              clearLearnedRecipientCategory(rule.id, rule.direction);
            },
          },
        ],
      });
    },
    [confirm, clearLearnedRecipientCategory]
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
      confirm({
        title: `Delete "${category.name}"?`,
        message: formatCategoryDeleteMessage(entryCount, ruleCount),
        actions: [
          { label: "Cancel", tone: "cancel" },
          {
            label: "Delete",
            tone: "danger",
            onPress: () => {
              if (
                removeCategory(category.id) &&
                editingCategoryIdRef.current === category.id
              ) {
                handleCloseEditor();
              }
            },
          },
        ],
      });
    },
    [
      confirm,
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
      {/* Sub-Tab Pill Row with Sliding Obsidian Indicator */}
      <View style={[styles.subTabsRow, { backgroundColor: colors.canvas }]}>
        <View style={styles.subTabsTrack}>
          {pillsMeasured ? (
            <Reanimated.View
              pointerEvents="none"
              style={[
                styles.subTabIndicator,
                {
                  borderRadius: radii.pill,
                  backgroundColor: colors.inkIsland,
                  borderWidth: isDark ? 1 : 0,
                  borderColor: colors.inkIslandBorder,
                },
                pillIndicatorStyle,
              ]}
            />
          ) : null}
          {SUB_TABS.map((tab, idx) => {
            const isActive = activeSubTab === tab.key;
            const showPendingDot =
              tab.key === "categories" && pendingRecipientCount > 0;
            return (
              <Pressable
                key={tab.key}
                onLayout={(e) => handleTabPillLayout(idx, e)}
                onPress={() => selectSubTab(tab.key)}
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
                    backgroundColor:
                      !pillsMeasured && isActive
                        ? colors.inkIsland
                        : "transparent",
                    borderWidth: !pillsMeasured && isActive && isDark ? 1 : 0,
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
      </View>

      {!initialized && initError ? (
        <View style={styles.content}>{errorCard}</View>
      ) : !initialized ? (
        <View style={styles.content}>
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
        </View>
      ) : (
        <View style={styles.pagerContainer}>
          {errorCard ? <View style={styles.errorWrap}>{errorCard}</View> : null}

          <View style={styles.pagerViewport} onLayout={handlePagerLayout}>
            <Reanimated.ScrollView
              ref={pagerRef}
              horizontal
              pagingEnabled
              directionalLockEnabled
              bounces={false}
              overScrollMode="never"
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              scrollEventThrottle={16}
              onScroll={pagerScrollHandler}
            >
              <ScrollView
                style={[styles.pagerPage, { width: pagerWidth }]}
                nestedScrollEnabled
                showsVerticalScrollIndicator={false}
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
                  recurringActiveCount={recurringSummary.activeCount}
                  recurringNextDueHint={recurringNextDueHint}
                  onOpenRecurring={handleOpenRecurring}
                  onOpenManageAccounts={handleOpenManageAccounts}
                  onEditTransaction={handleOpenEdit}
                  onQuickCategorize={handleQuickCategorizeTx}
                />
              </ScrollView>

              <ScrollView
                style={[styles.pagerPage, { width: pagerWidth }]}
                nestedScrollEnabled
                showsVerticalScrollIndicator={false}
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
              </ScrollView>

              <ScrollView
                style={[styles.pagerPage, { width: pagerWidth }]}
                nestedScrollEnabled
                showsVerticalScrollIndicator={false}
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
              </ScrollView>
            </Reanimated.ScrollView>
          </View>
        </View>
      )}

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
  },
  subTabsTrack: {
    position: "relative",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  subTabIndicator: {
    position: "absolute",
    top: 0,
    left: 0,
    height: 36,
  },
  subTabPill: {
    height: 36,
    paddingHorizontal: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  pagerContainer: {
    flex: 1,
  },
  errorWrap: {
    paddingHorizontal: 18,
    paddingTop: 2,
    marginBottom: 8,
  },
  pagerViewport: {
    flex: 1,
  },
  pagerPage: {
    flex: 1,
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
