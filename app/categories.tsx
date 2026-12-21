import {
  memo,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Alert,
  FlatList,
  Keyboard,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ListRenderItemInfo,
  type ViewStyle,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  CategoryEditorSheet,
  type CategoryEditorSheetSubmitPayload,
} from "@/components/CategoryEditorSheet";
import { CategoryPickerModal } from "@/components/CategoryPickerModal";
import {
  CategoryBadge,
  ChevronIcon,
  CloseIcon,
  PillButton,
  SearchIcon,
  SectionLabel,
  SegmentedControl,
  StatusDot,
  StatusPill,
  SurfaceCard,
  TopBar,
  type SegmentOption,
} from "@/components/ui";
import type { CategoryRecord } from "@/data/db/types";
import type {
  LearnedRecipientSummary,
  UncategorizedRecipientSummary,
} from "@/data/repositories/recipientRepository";
import {
  buildCategoryUsageMap,
  formatCategoryDeleteMessage,
  formatCategoryUsageSubtitle,
} from "@/features/categorization/categorySuggestions";
import type { CashflowDirection } from "@/features/parser/types";
import { useTransactionStore } from "@/store/useTransactionStore";
import { FONT_FAMILY, useTheme } from "@/theme";
import { formatMaskedCurrency, formatMinorCurrency } from "@/utils/formatters";

type CategoriesTab = "rules" | "manage";

type PickerTarget =
  | { kind: "pending"; recipient: UncategorizedRecipientSummary }
  | { kind: "learned"; rule: LearnedRecipientSummary };

function getPickerTargetDirection(target: PickerTarget): CashflowDirection {
  return target.kind === "pending"
    ? target.recipient.direction
    : target.rule.direction;
}

function getPickerTargetRecipientId(target: PickerTarget): number {
  return target.kind === "pending" ? target.recipient.id : target.rule.id;
}

function DirectionTag({ direction }: { direction: CashflowDirection }) {
  const { colors, radii } = useTheme();
  const isCredit = direction === "credit";

  return (
    <View
      style={[
        styles.directionTag,
        {
          backgroundColor: isCredit ? colors.successSoft : colors.surface,
          borderRadius: radii.pill,
        },
      ]}
    >
      <Text
        style={[
          styles.directionTagText,
          { color: isCredit ? colors.success : colors.textSecondary },
        ]}
      >
        {isCredit ? "Income" : "Expense"}
      </Text>
    </View>
  );
}

type CategoryListItem =
  | { kind: "section"; key: string; title: string; tight: boolean }
  | {
      kind: "pending";
      key: string;
      recipient: UncategorizedRecipientSummary;
      isFirst: boolean;
      isLast: boolean;
    }
  | { kind: "emptyLearned"; key: string }
  | { kind: "emptySearch"; key: string }
  | {
      kind: "learned";
      key: string;
      rule: LearnedRecipientSummary;
      isFirst: boolean;
      isLast: boolean;
    }
  | { kind: "emptyCategories"; key: string }
  | {
      kind: "category";
      key: string;
      category: CategoryRecord;
      isFirst: boolean;
      isLast: boolean;
    };

function buildCardSliceStyle(
  isFirst: boolean,
  isLast: boolean,
  cardColor: string,
  separatorColor: string,
  cardRadius: number,
  horizontalPadding: number,
  bottomMargin: number
): ViewStyle {
  return {
    backgroundColor: cardColor,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderColor: separatorColor,
    paddingHorizontal: horizontalPadding,
    ...((isFirst || isLast) && {
      borderCurve: "continuous",
    }),
    ...(isFirst && {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopLeftRadius: cardRadius,
      borderTopRightRadius: cardRadius,
      paddingTop: 14,
    }),
    ...(isLast && {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomLeftRadius: cardRadius,
      borderBottomRightRadius: cardRadius,
      paddingBottom: 14,
      marginBottom: bottomMargin,
    }),
  };
}

const PendingRecipientRow = memo(function PendingRecipientRow({
  recipient,
  isFirst,
  isLast,
  hideAmounts = false,
  onPress,
}: {
  recipient: UncategorizedRecipientSummary;
  isFirst: boolean;
  isLast: boolean;
  hideAmounts?: boolean;
  onPress: (recipient: UncategorizedRecipientSummary) => void;
}) {
  const { colors, radii, spacing, typography } = useTheme();
  const sliceStyle = buildCardSliceStyle(
    isFirst,
    isLast,
    colors.card,
    colors.warningBorder,
    radii.card,
    spacing.lg,
    spacing.md
  );

  const handlePress = useCallback(() => {
    onPress(recipient);
  }, [onPress, recipient]);

  const txLabel = `${recipient.transactionCount} tx`;
  const amountLabel = formatMaskedCurrency(
    formatMinorCurrency(recipient.totalAmountMinor),
    hideAmounts
  );

  return (
    <View style={sliceStyle}>
      <Pressable
        onPress={handlePress}
        accessibilityRole="button"
        accessibilityLabel={`Choose category for ${recipient.displayName}, ${txLabel}, ${amountLabel}`}
        style={({ pressed }) => [
          styles.pendingRow,
          !isFirst && {
            borderTopWidth: StyleSheet.hairlineWidth,
            borderTopColor: colors.separator,
          },
          isFirst && styles.firstRow,
          isLast && styles.lastRow,
          pressed && styles.rowPressed,
        ]}
      >
        <View style={styles.pendingRowMain}>
          <View style={styles.pendingDotWrap}>
            <StatusDot size={7} tone="warning" />
          </View>
          <View style={styles.listRowLeft}>
            <View style={styles.ruleTitleRow}>
              <Text
                style={[
                  typography.rowTitle,
                  styles.ruleTitleText,
                  { color: colors.text },
                ]}
                numberOfLines={1}
              >
                {recipient.displayName}
              </Text>
              <DirectionTag direction={recipient.direction} />
            </View>
            <Text
              style={[
                typography.rowSub,
                styles.rowSubGap,
                { color: colors.textSecondary },
              ]}
            >
              {txLabel} · {amountLabel}
            </Text>
          </View>
        </View>

        <View
          style={[
            styles.chooseTrigger,
            {
              backgroundColor: colors.surface,
              borderColor: colors.separator,
              borderRadius: radii.pill,
            },
          ]}
        >
          <Text style={[styles.chooseTriggerText, { color: colors.text }]}>
            Choose
          </Text>
          <ChevronIcon
            size={11}
            color={colors.textSecondary}
            direction="right"
          />
        </View>
      </Pressable>
    </View>
  );
});

const LearnedRuleRow = memo(function LearnedRuleRow({
  rule,
  isFirst,
  isLast,
  onEdit,
  onDelete,
}: {
  rule: LearnedRecipientSummary;
  isFirst: boolean;
  isLast: boolean;
  onEdit: (rule: LearnedRecipientSummary) => void;
  onDelete: (rule: LearnedRecipientSummary) => void;
}) {
  const { colors, radii, spacing, typography } = useTheme();
  const sliceStyle = buildCardSliceStyle(
    isFirst,
    isLast,
    colors.card,
    colors.separator,
    radii.card,
    spacing.lg,
    spacing.md
  );

  return (
    <View style={sliceStyle}>
      <View
        style={[
          styles.listRowWrapper,
          !isFirst && {
            borderTopWidth: StyleSheet.hairlineWidth,
            borderTopColor: colors.separator,
          },
          isFirst && styles.firstRow,
          isLast && styles.lastRow,
        ]}
      >
        <View style={styles.listRow}>
          <View style={styles.listRowMain}>
            <CategoryBadge
              icon={rule.categoryIcon}
              color={rule.categoryColor ?? colors.success}
              size={36}
            />
            <View style={styles.listRowLeft}>
              <View style={styles.ruleTitleRow}>
                <Text
                  style={[
                    typography.rowTitle,
                    styles.ruleTitleText,
                    { color: colors.text },
                  ]}
                  numberOfLines={1}
                >
                  {rule.displayName}
                </Text>
                <DirectionTag direction={rule.direction} />
              </View>
              <Text
                style={[
                  typography.rowSub,
                  styles.rowSubGap,
                  { color: colors.textSecondary },
                ]}
              >
                {rule.categoryName} · {rule.transactionCount}{" "}
                {rule.transactionCount === 1 ? "entry" : "entries"}
              </Text>
            </View>
          </View>

          <View style={styles.catActions}>
            <PillButton
              label="Edit"
              variant="secondary"
              size="sm"
              onPress={() => onEdit(rule)}
            />
            <PillButton
              label="Delete"
              variant="danger"
              size="sm"
              onPress={() => onDelete(rule)}
            />
          </View>
        </View>
      </View>
    </View>
  );
});

const ManageCategoryRow = memo(function ManageCategoryRow({
  category,
  entryCount,
  ruleCount,
  isFirst,
  isLast,
  onEdit,
  onDelete,
}: {
  category: CategoryRecord;
  entryCount: number;
  ruleCount: number;
  isFirst: boolean;
  isLast: boolean;
  onEdit: (category: CategoryRecord) => void;
  onDelete: (category: CategoryRecord) => void;
}) {
  const { colors, radii, spacing, typography } = useTheme();
  const isUnused = entryCount === 0 && ruleCount === 0;
  const usageSubtitle = formatCategoryUsageSubtitle(entryCount, ruleCount);
  const sliceStyle = buildCardSliceStyle(
    isFirst,
    isLast,
    colors.card,
    colors.separator,
    radii.card,
    spacing.lg,
    spacing.md
  );

  return (
    <View style={sliceStyle}>
      <View
        style={[
          styles.listRow,
          styles.listRowWrapper,
          !isFirst && {
            borderTopWidth: StyleSheet.hairlineWidth,
            borderTopColor: colors.separator,
          },
          isFirst && styles.firstRow,
          isLast && styles.lastRow,
        ]}
      >
        <View style={styles.listRowMain}>
          <CategoryBadge
            icon={category.icon}
            color={category.color}
            size={36}
          />
          <View style={styles.listRowLeft}>
            <Text
              style={[typography.rowTitle, { color: colors.text }]}
              numberOfLines={1}
            >
              {category.name}
            </Text>
            <Text
              style={[
                typography.rowSub,
                styles.rowSubGap,
                { color: isUnused ? colors.textTertiary : colors.textSecondary },
              ]}
              numberOfLines={1}
            >
              {usageSubtitle}
            </Text>
          </View>
        </View>

        <View style={styles.catActions}>
          <PillButton
            label="Edit"
            variant="secondary"
            size="sm"
            onPress={() => onEdit(category)}
          />
          <PillButton
            label="Delete"
            variant="danger"
            size="sm"
            onPress={() => onDelete(category)}
          />
        </View>
      </View>
    </View>
  );
});

export default function CategoriesScreen() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const { colors, radii, spacing, typography } = useTheme();

  const transactions = useTransactionStore((s) => s.transactions);
  const categories = useTransactionStore((s) => s.categories);
  const hideAmounts = useTransactionStore((s) => s.hideAmounts);
  const uncategorizedRecipients = useTransactionStore(
    (s) => s.uncategorizedRecipients
  );
  const learnedRecipients = useTransactionStore((s) => s.learnedRecipients);
  const assignCategoryToRecipient = useTransactionStore(
    (s) => s.assignCategoryToRecipient
  );
  const clearLearnedRecipientCategory = useTransactionStore(
    (s) => s.clearLearnedRecipientCategory
  );
  const addCategory = useTransactionStore((s) => s.addCategory);
  const editCategory = useTransactionStore((s) => s.editCategory);
  const removeCategory = useTransactionStore((s) => s.removeCategory);
  const refresh = useTransactionStore((s) => s.refresh);
  const dismissToast = useTransactionStore((s) => s.dismissToast);

  const [activeTab, setActiveTab] = useState<CategoriesTab>(
    params.tab === "manage" ? "manage" : "rules"
  );
  const [manageDirection, setManageDirection] =
    useState<CashflowDirection>("debit");
  const [ruleSearchQuery, setRuleSearchQuery] = useState("");
  const deferredRuleSearch = useDeferredValue(ruleSearchQuery);

  const [pickerVisible, setPickerVisible] = useState(false);
  const [pickerTarget, setPickerTarget] = useState<PickerTarget | null>(null);
  const pendingCreateFromPickerRef = useRef<{
    target: PickerTarget;
    initialName: string;
  } | null>(null);
  const autoAssignTargetRef = useRef<PickerTarget | null>(null);

  const [sheetVisible, setSheetVisible] = useState(false);
  const [editingCategory, setEditingCategory] =
    useState<CategoryRecord | null>(null);
  const [sheetInitialDirection, setSheetInitialDirection] =
    useState<CashflowDirection>("debit");
  const [sheetInitialName, setSheetInitialName] = useState("");
  const [sheetLockDirection, setSheetLockDirection] = useState(false);
  const editingCategoryIdRef = useRef<number | null>(null);
  editingCategoryIdRef.current = editingCategory?.id ?? null;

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

  useEffect(() => {
    if (params.tab === "manage") {
      setActiveTab("manage");
    } else if (params.tab === "rules") {
      setActiveTab("rules");
    }
  }, [params.tab]);

  const closeSheet = useCallback(() => {
    Keyboard.dismiss();
    setSheetVisible(false);
  }, []);

  const handleSheetDismissed = useCallback(() => {
    setEditingCategory(null);
    setSheetInitialName("");
    setSheetLockDirection(false);
    autoAssignTargetRef.current = null;
  }, []);

  const handleOpenCreate = useCallback(
    (initialDirection?: CashflowDirection) => {
      autoAssignTargetRef.current = null;
      setEditingCategory(null);
      setSheetInitialDirection(
        initialDirection ?? (activeTab === "manage" ? manageDirection : "debit")
      );
      setSheetInitialName("");
      setSheetLockDirection(false);
      setSheetVisible(true);
    },
    [activeTab, manageDirection]
  );

  const handleOpenEdit = useCallback((cat: CategoryRecord) => {
    autoAssignTargetRef.current = null;
    setEditingCategory(cat);
    setSheetInitialDirection(cat.direction);
    setSheetInitialName("");
    setSheetLockDirection(false);
    setSheetVisible(true);
  }, []);

  const handleOpenPendingPicker = useCallback(
    (recipient: UncategorizedRecipientSummary) => {
      Keyboard.dismiss();
      pendingCreateFromPickerRef.current = null;
      setPickerTarget({ kind: "pending", recipient });
      setPickerVisible(true);
    },
    []
  );

  const handleOpenLearnedPicker = useCallback(
    (rule: LearnedRecipientSummary) => {
      Keyboard.dismiss();
      pendingCreateFromPickerRef.current = null;
      setPickerTarget({ kind: "learned", rule });
      setPickerVisible(true);
    },
    []
  );

  const handleClosePicker = useCallback(() => {
    Keyboard.dismiss();
    setPickerVisible(false);
  }, []);

  const handlePickerSelect = useCallback(
    (categoryId: number | null) => {
      if (categoryId !== null && pickerTarget) {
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
        pendingCreateFromPickerRef.current = {
          target: pickerTarget,
          initialName,
        };
      }
      setPickerVisible(false);
    },
    [pickerTarget]
  );

  const handlePickerDismissed = useCallback(() => {
    const pendingCreate = pendingCreateFromPickerRef.current;
    pendingCreateFromPickerRef.current = null;
    setPickerTarget(null);

    if (pendingCreate) {
      autoAssignTargetRef.current = pendingCreate.target;
      setEditingCategory(null);
      setSheetInitialDirection(getPickerTargetDirection(pendingCreate.target));
      setSheetInitialName(pendingCreate.initialName);
      setSheetLockDirection(true);
      setSheetVisible(true);
    }
  }, []);

  const handleSubmitCategory = useCallback(
    (payload: CategoryEditorSheetSubmitPayload): string | null => {
      const trimmed = payload.name.trim();
      if (!trimmed) {
        return "Category name cannot be empty.";
      }

      const currentCategories = useTransactionStore.getState().categories;
      const lower = trimmed.toLocaleLowerCase();
      const isDuplicate = currentCategories.some(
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
        if (activeTab === "manage") {
          setManageDirection(payload.direction);
        }
        return null;
      }

      const message =
        useTransactionStore.getState().toast?.message ??
        "Could not save category.";
      dismissToast();
      return message;
    },
    [activeTab, addCategory, editCategory, assignCategoryToRecipient, dismissToast]
  );

  const handleConfirmDelete = useCallback(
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
                closeSheet();
              }
            },
          },
        ]
      );
    },
    [creditUsageMap, debitUsageMap, ruleCountByCategoryId, removeCategory, closeSheet]
  );

  const handleDeleteRule = useCallback(
    (rule: LearnedRecipientSummary) => {
      const directionWord = rule.direction === "credit" ? "income" : "expense";
      Alert.alert(
        "Remove learned rule?",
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

  const tabOptions = useMemo<readonly SegmentOption<CategoriesTab>[]>(
    () => [
      {
        value: "rules",
        label: "Queue & Rules",
        dotTone: uncategorizedRecipients.length > 0 ? "warning" : undefined,
      },
      {
        value: "manage",
        label: `All Categories (${categories.length})`,
      },
    ],
    [uncategorizedRecipients.length, categories.length]
  );

  const manageDirectionOptions = useMemo<
    readonly SegmentOption<CashflowDirection>[]
  >(
    () => [
      { value: "debit", label: `Expense (${debitCategories.length})` },
      { value: "credit", label: `Income (${creditCategories.length})` },
    ],
    [debitCategories.length, creditCategories.length]
  );

  const trimmedRuleSearch = deferredRuleSearch.trim().toLowerCase();

  const filteredPending = useMemo(() => {
    if (!trimmedRuleSearch) {
      return uncategorizedRecipients;
    }
    return uncategorizedRecipients.filter(
      (r) =>
        r.displayName.toLowerCase().includes(trimmedRuleSearch) ||
        r.normalizedName.includes(trimmedRuleSearch)
    );
  }, [uncategorizedRecipients, trimmedRuleSearch]);

  const filteredLearned = useMemo(() => {
    if (!trimmedRuleSearch) {
      return learnedRecipients;
    }
    return learnedRecipients.filter(
      (rule) =>
        rule.displayName.toLowerCase().includes(trimmedRuleSearch) ||
        rule.normalizedName.includes(trimmedRuleSearch) ||
        rule.categoryName.toLowerCase().includes(trimmedRuleSearch)
    );
  }, [learnedRecipients, trimmedRuleSearch]);

  const listItems = useMemo<CategoryListItem[]>(() => {
    if (activeTab === "rules") {
      if (
        trimmedRuleSearch &&
        filteredPending.length === 0 &&
        filteredLearned.length === 0
      ) {
        return [{ kind: "emptySearch", key: "empty-search" }];
      }

      const items: CategoryListItem[] = [];
      if (filteredPending.length > 0) {
        items.push({
          kind: "section",
          key: "sec-pending",
          title: "Needs Category",
          tight: true,
        });
        const pendingLen = filteredPending.length;
        for (let i = 0; i < pendingLen; i += 1) {
          const r = filteredPending[i];
          items.push({
            kind: "pending",
            key: `pending-${r.id}-${r.direction}`,
            recipient: r,
            isFirst: i === 0,
            isLast: i === pendingLen - 1,
          });
        }
      }

      if (!trimmedRuleSearch || filteredLearned.length > 0) {
        items.push({
          kind: "section",
          key: "sec-learned",
          title: "Learned Rules",
          tight: filteredPending.length === 0,
        });

        if (filteredLearned.length === 0) {
          items.push({ kind: "emptyLearned", key: "empty-learned" });
        } else {
          const len = filteredLearned.length;
          for (let i = 0; i < len; i += 1) {
            const rule = filteredLearned[i];
            items.push({
              kind: "learned",
              key: `learned-${rule.id}-${rule.direction}`,
              rule,
              isFirst: i === 0,
              isLast: i === len - 1,
            });
          }
        }
      }
      return items;
    }

    const manageCategories =
      manageDirection === "credit" ? creditCategories : debitCategories;

    if (manageCategories.length === 0) {
      return [{ kind: "emptyCategories", key: "empty-categories" }];
    }

    return manageCategories.map((cat, idx) => ({
      kind: "category",
      key: `cat-${cat.id}`,
      category: cat,
      isFirst: idx === 0,
      isLast: idx === manageCategories.length - 1,
    }));
  }, [
    activeTab,
    trimmedRuleSearch,
    filteredPending,
    filteredLearned,
    manageDirection,
    debitCategories,
    creditCategories,
  ]);

  const keyExtractor = useCallback((item: CategoryListItem) => item.key, []);

  const renderItem = useCallback(
    ({ item }: ListRenderItemInfo<CategoryListItem>) => {
      switch (item.kind) {
        case "section":
          return <SectionLabel tight={item.tight}>{item.title}</SectionLabel>;
        case "pending":
          return (
            <PendingRecipientRow
              recipient={item.recipient}
              isFirst={item.isFirst}
              isLast={item.isLast}
              hideAmounts={hideAmounts}
              onPress={handleOpenPendingPicker}
            />
          );
        case "emptySearch":
          return (
            <SurfaceCard style={styles.emptySearchCard}>
              <Text style={[typography.rowTitle, { color: colors.text }]}>
                No matching rules
              </Text>
              <Text
                style={[
                  typography.body,
                  styles.emptySearchBody,
                  { color: colors.textSecondary },
                ]}
              >
                No pending recipients or learned rules matched your search.
              </Text>
              <PillButton
                label="Clear search"
                variant="secondary"
                size="md"
                onPress={() => setRuleSearchQuery("")}
              />
            </SurfaceCard>
          );
        case "emptyLearned":
          return (
            <SurfaceCard>
              <Text style={[typography.body, { color: colors.textSecondary }]}>
                No learned rules yet. Assign a category above or in a
                transaction to auto-categorize future payments offline.
              </Text>
            </SurfaceCard>
          );
        case "learned":
          return (
            <LearnedRuleRow
              rule={item.rule}
              isFirst={item.isFirst}
              isLast={item.isLast}
              onEdit={handleOpenLearnedPicker}
              onDelete={handleDeleteRule}
            />
          );
        case "emptyCategories":
          return (
            <SurfaceCard style={styles.emptyCategoriesCard}>
              <Text style={[typography.body, { color: colors.textSecondary }]}>
                No {manageDirection === "credit" ? "income" : "expense"}{" "}
                categories yet. Create your first{" "}
                {manageDirection === "credit" ? "income" : "expense"} category
                to start organizing transactions.
              </Text>
              <PillButton
                label="+ New Category"
                variant="primary"
                size="md"
                onPress={() => handleOpenCreate(manageDirection)}
              />
            </SurfaceCard>
          );
        case "category": {
          const entryCount =
            item.category.direction === "credit"
              ? (creditUsageMap.get(item.category.id) ?? 0)
              : (debitUsageMap.get(item.category.id) ?? 0);
          const ruleCount = ruleCountByCategoryId.get(item.category.id) ?? 0;
          return (
            <ManageCategoryRow
              category={item.category}
              entryCount={entryCount}
              ruleCount={ruleCount}
              isFirst={item.isFirst}
              isLast={item.isLast}
              onEdit={handleOpenEdit}
              onDelete={handleConfirmDelete}
            />
          );
        }
      }
    },
    [
      manageDirection,
      creditUsageMap,
      debitUsageMap,
      ruleCountByCategoryId,
      colors.text,
      colors.textSecondary,
      handleConfirmDelete,
      handleDeleteRule,
      handleOpenCreate,
      handleOpenEdit,
      handleOpenLearnedPicker,
      handleOpenPendingPicker,
      hideAmounts,
      typography.body,
      typography.rowTitle,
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
      ? pickerTarget.recipient.displayName
      : pickerTarget.rule.displayName
    : null;
  const pickerSelectedCategoryId =
    pickerTarget?.kind === "learned"
      ? pickerTarget.rule.learnedCategoryId
      : null;
  const pickerSubtitle = pickerTarget
    ? pickerTarget.kind === "pending"
      ? `${pickerTarget.recipient.displayName} · ${pickerTarget.recipient.transactionCount} tx · ${formatMaskedCurrency(
          formatMinorCurrency(pickerTarget.recipient.totalAmountMinor),
          hideAmounts
        )}`
      : `${pickerTarget.rule.displayName} · ${pickerTarget.rule.categoryName}`
    : null;

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.bg }]}
      edges={["top", "bottom"]}
    >
      <TopBar
        variant="back"
        onBack={() => {
          if (router.canGoBack()) {
            router.back();
          } else {
            router.replace("/");
          }
        }}
        right={
          <>
            {uncategorizedRecipients.length > 0 ? (
              <StatusPill
                label={`${uncategorizedRecipients.length} pending`}
                tone="warning"
              />
            ) : null}
            <PillButton
              label="+ New"
              variant="primary"
              size="sm"
              onPress={() => handleOpenCreate()}
            />
          </>
        }
      />

      <View
        style={[
          styles.headerControls,
          { paddingHorizontal: spacing.screenX },
        ]}
      >
        <Text
          style={[
            typography.heroTitle,
            styles.heroTitle,
            { color: colors.text },
          ]}
        >
          Categories
        </Text>

        <SegmentedControl
          options={tabOptions}
          value={activeTab}
          onChange={setActiveTab}
          style={styles.tabSegment}
        />

        {activeTab === "rules" &&
        (uncategorizedRecipients.length > 0 ||
          learnedRecipients.length > 0 ||
          ruleSearchQuery.length > 0) ? (
          <View
            style={[
              styles.ruleSearchBox,
              {
                backgroundColor: colors.surface,
                borderRadius: radii.sm,
                borderCurve: "continuous",
              },
            ]}
          >
            <SearchIcon size={15} color={colors.textTertiary} />
            <TextInput
              value={ruleSearchQuery}
              onChangeText={setRuleSearchQuery}
              placeholder="Search merchant or category"
              placeholderTextColor={colors.textTertiary}
              returnKeyType="search"
              style={[styles.ruleSearchInput, { color: colors.text }]}
            />
            {ruleSearchQuery.length > 0 ? (
              <Pressable
                onPress={() => setRuleSearchQuery("")}
                accessibilityRole="button"
                accessibilityLabel="Clear search"
                hitSlop={8}
              >
                <CloseIcon size={14} color={colors.textSecondary} />
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {activeTab === "manage" ? (
          <SegmentedControl
            options={manageDirectionOptions}
            value={manageDirection}
            onChange={setManageDirection}
            style={styles.directionSegment}
          />
        ) : null}
      </View>

      <FlatList
        data={listItems}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        initialNumToRender={14}
        maxToRenderPerBatch={12}
        windowSize={7}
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
      />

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
        visible={sheetVisible}
        editingCategory={editingCategory}
        initialDirection={sheetInitialDirection}
        initialName={sheetInitialName}
        lockDirection={sheetLockDirection}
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
        onClose={closeSheet}
        onDismissed={handleSheetDismissed}
        onSubmit={handleSubmitCategory}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  headerControls: {
    paddingTop: 4,
  },
  listContent: {
    paddingTop: 2,
  },
  heroTitle: {
    marginBottom: 12,
  },
  tabSegment: {
    marginBottom: 14,
  },
  directionSegment: {
    marginBottom: 14,
  },
  directionTag: {
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  directionTagText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 11,
    lineHeight: 15,
  },
  ruleTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  ruleTitleText: {
    flexShrink: 1,
  },
  pendingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 12,
  },
  pendingRowMain: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  pendingDotWrap: {
    marginTop: 7,
  },
  rowPressed: {
    opacity: 0.72,
  },
  chooseTrigger: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chooseTriggerText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 12,
    lineHeight: 16,
  },
  listRowWrapper: {
    paddingVertical: 12,
  },
  firstRow: {
    paddingTop: 2,
  },
  lastRow: {
    paddingBottom: 2,
  },
  listRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  listRowMain: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
    minWidth: 0,
  },
  listRowLeft: {
    flex: 1,
    minWidth: 0,
  },
  rowSubGap: {
    marginTop: 2,
  },
  catActions: {
    flexDirection: "row",
    gap: 6,
  },
  emptyCategoriesCard: {
    gap: 12,
    alignItems: "flex-start",
  },
  ruleSearchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 12,
    marginBottom: 12,
  },
  ruleSearchInput: {
    flex: 1,
    height: 44,
    fontFamily: FONT_FAMILY.regular,
    fontSize: 15,
    lineHeight: 20,
    paddingVertical: 0,
    textAlignVertical: "center",
  },
  emptySearchCard: {
    alignItems: "center",
    paddingVertical: 22,
    gap: 8,
  },
  emptySearchBody: {
    textAlign: "center",
    marginBottom: 4,
  },
});
