import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Alert,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ListRenderItemInfo,
  type ViewStyle,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import {
  CategoryBadge,
  CategoryIcon,
  CloseIcon,
  PillButton,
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
  CATEGORY_ICON_OPTIONS,
  DEFAULT_CATEGORY_ICON,
  resolveCategoryIconKey,
  type CategoryIconKey,
} from "@/features/categorization/categoryIcons";
import { useTransactionStore } from "@/store/useTransactionStore";
import { FONT_FAMILY, useTheme } from "@/theme";
import { formatMinorCurrency } from "@/utils/formatters";

const COLOR_SWATCHES = [
  "#EA580C",
  "#16A34A",
  "#2563EB",
  "#9333EA",
  "#CA8A04",
  "#DC2626",
  "#DB2777",
  "#0891B2",
  "#4F46E5",
  "#64748B",
] as const;

type CategoriesTab = "rules" | "manage";

type CategoryListItem =
  | { kind: "section"; key: string; title: string; tight: boolean }
  | { kind: "pending"; key: string; recipient: UncategorizedRecipientSummary }
  | { kind: "emptyLearned"; key: string }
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

const CategoryAssignChip = memo(function CategoryAssignChip({
  recipientId,
  category,
  selected = false,
  onAssign,
}: {
  recipientId: number;
  category: CategoryRecord;
  selected?: boolean;
  onAssign: (recipientId: number, categoryId: number) => void;
}) {
  const { colors } = useTheme();
  const handlePress = useCallback(() => {
    onAssign(recipientId, category.id);
  }, [onAssign, recipientId, category.id]);

  return (
    <PillButton
      label={category.name}
      variant={selected ? "primary" : "secondary"}
      size="sm"
      leading={
        <CategoryIcon
          name={category.icon}
          size={14}
          color={selected ? colors.bg : (category.color ?? colors.textSecondary)}
        />
      }
      onPress={handlePress}
    />
  );
});

const PendingRecipientCard = memo(function PendingRecipientCard({
  recipient,
  categories,
  onAssign,
  onCreateCategory,
}: {
  recipient: UncategorizedRecipientSummary;
  categories: readonly CategoryRecord[];
  onAssign: (recipientId: number, categoryId: number) => void;
  onCreateCategory: () => void;
}) {
  const { colors } = useTheme();

  return (
    <SurfaceCard attention>
      <View style={styles.titleLine}>
        <StatusDot size={7} tone="warning" />
        <Text
          style={[styles.pendingTitle, { color: colors.text }]}
          numberOfLines={1}
        >
          {recipient.displayName}
        </Text>
      </View>
      <Text style={[styles.pendingSub, { color: colors.textSecondary }]}>
        {recipient.transactionCount}{" "}
        {recipient.transactionCount === 1 ? "transaction" : "transactions"} ·{" "}
        {formatMinorCurrency(recipient.totalAmountMinor)}
      </Text>

      {categories.length === 0 ? (
        <View style={styles.emptyActionWrap}>
          <Text style={[styles.emptyHint, { color: colors.textSecondary }]}>
            No categories yet. Create one to categorize this recipient.
          </Text>
          <PillButton
            label="+ New Category"
            variant="primary"
            size="sm"
            onPress={onCreateCategory}
          />
        </View>
      ) : (
        <View style={styles.chipWrap}>
          {categories.map((cat) => (
            <CategoryAssignChip
              key={cat.id}
              recipientId={recipient.id}
              category={cat}
              onAssign={onAssign}
            />
          ))}
        </View>
      )}
    </SurfaceCard>
  );
});

const LearnedRuleRow = memo(function LearnedRuleRow({
  rule,
  categories,
  isFirst,
  isLast,
  isExpanded,
  onToggleEdit,
  onAssignAndClose,
  onDelete,
}: {
  rule: LearnedRecipientSummary;
  categories: readonly CategoryRecord[];
  isFirst: boolean;
  isLast: boolean;
  isExpanded: boolean;
  onToggleEdit: (recipientId: number) => void;
  onAssignAndClose: (recipientId: number, categoryId: number) => void;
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
          isLast && !isExpanded && styles.lastRow,
        ]}
      >
        <View style={styles.listRow}>
          <View style={styles.listRowMain}>
            <CategoryBadge
              icon={rule.categoryIcon}
              color={rule.categoryColor ?? colors.success}
              size={32}
            />
            <View style={styles.listRowLeft}>
              <Text
                style={[typography.rowTitle, { color: colors.text }]}
                numberOfLines={1}
              >
                {rule.displayName}
              </Text>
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
              label={isExpanded ? "Done" : "Edit"}
              variant="secondary"
              size="sm"
              onPress={() => onToggleEdit(rule.id)}
            />
            <PillButton
              label="Delete"
              variant="danger"
              size="sm"
              onPress={() => onDelete(rule)}
            />
          </View>
        </View>

        {isExpanded ? (
          <View
            style={[styles.ruleDrawer, { borderTopColor: colors.separator }]}
          >
            <View style={styles.chipWrap}>
              {categories.map((cat) => (
                <CategoryAssignChip
                  key={cat.id}
                  recipientId={rule.id}
                  category={cat}
                  selected={cat.id === rule.categoryId}
                  onAssign={onAssignAndClose}
                />
              ))}
            </View>
          </View>
        ) : null}
      </View>
    </View>
  );
});

const ManageCategoryRow = memo(function ManageCategoryRow({
  category,
  isFirst,
  isLast,
  onEdit,
  onDelete,
}: {
  category: CategoryRecord;
  isFirst: boolean;
  isLast: boolean;
  onEdit: (category: CategoryRecord) => void;
  onDelete: (category: CategoryRecord) => void;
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
            size={32}
          />
          <View style={styles.listRowLeft}>
            <Text
              style={[typography.rowTitle, { color: colors.text }]}
              numberOfLines={1}
            >
              {category.name}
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
  const insets = useSafeAreaInsets();

  const categories = useTransactionStore((s) => s.categories);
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
  const [editingRuleId, setEditingRuleId] = useState<number | null>(null);

  const [sheetVisible, setSheetVisible] = useState(false);
  const [editingCategory, setEditingCategory] =
    useState<CategoryRecord | null>(null);
  const [nameInput, setNameInput] = useState("");
  const [selectedColor, setSelectedColor] = useState<string>(COLOR_SWATCHES[0]);
  const [selectedIcon, setSelectedIcon] = useState<CategoryIconKey>(
    DEFAULT_CATEGORY_ICON
  );
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [sheetKeyboardInset, setSheetKeyboardInset] = useState(0);
  const editingCategoryIdRef = useRef<number | null>(null);
  editingCategoryIdRef.current = editingCategory?.id ?? null;

  useEffect(() => {
    if (params.tab === "manage") {
      setActiveTab("manage");
    } else if (params.tab === "rules") {
      setActiveTab("rules");
    }
  }, [params.tab]);

  useEffect(() => {
    if (
      editingRuleId !== null &&
      (activeTab !== "rules" ||
        !learnedRecipients.some((r) => r.id === editingRuleId))
    ) {
      setEditingRuleId(null);
    }
  }, [activeTab, learnedRecipients, editingRuleId]);

  useEffect(() => {
    if (!sheetVisible) {
      setSheetKeyboardInset(0);
      return;
    }
    const showSub = Keyboard.addListener("keyboardDidShow", (e) => {
      setSheetKeyboardInset(e.endCoordinates.height);
    });
    const hideSub = Keyboard.addListener("keyboardDidHide", () => {
      setSheetKeyboardInset(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [sheetVisible]);

  const closeSheet = useCallback(() => {
    Keyboard.dismiss();
    setSheetVisible(false);
  }, []);

  useEffect(() => {
    if (sheetVisible) {
      return;
    }
    const timer = setTimeout(() => {
      setEditingCategory(null);
      setNameInput("");
      setSelectedColor(COLOR_SWATCHES[0]);
      setSelectedIcon(DEFAULT_CATEGORY_ICON);
      setSheetError(null);
    }, 220);
    return () => clearTimeout(timer);
  }, [sheetVisible]);

  const handleOpenCreate = useCallback(() => {
    setEditingCategory(null);
    setNameInput("");
    setSelectedColor(COLOR_SWATCHES[0]);
    setSelectedIcon(DEFAULT_CATEGORY_ICON);
    setSheetError(null);
    setSheetVisible(true);
  }, []);

  const handleOpenEdit = useCallback((cat: CategoryRecord) => {
    setEditingCategory(cat);
    setNameInput(cat.name);
    setSelectedColor(cat.color ?? COLOR_SWATCHES[9]);
    setSelectedIcon(resolveCategoryIconKey(cat.icon));
    setSheetError(null);
    setSheetVisible(true);
  }, []);

  const handleSaveCategory = () => {
    const trimmed = nameInput.trim();
    if (!trimmed) {
      setSheetError("Category name cannot be empty.");
      return;
    }

    const lower = trimmed.toLocaleLowerCase();
    const isDuplicate = categories.some(
      (c) =>
        c.name.trim().toLocaleLowerCase() === lower &&
        c.id !== editingCategory?.id
    );
    if (isDuplicate) {
      setSheetError(`Category "${trimmed}" already exists.`);
      return;
    }

    const ok = editingCategory
      ? editCategory(editingCategory.id, {
          name: trimmed,
          color: selectedColor,
          icon: selectedIcon,
        })
      : addCategory({
          name: trimmed,
          color: selectedColor,
          icon: selectedIcon,
        });

    if (ok) {
      closeSheet();
    } else {
      const message =
        useTransactionStore.getState().toast?.message ??
        "Could not save category.";
      dismissToast();
      setSheetError(message);
    }
  };

  const handleConfirmDelete = useCallback(
    (category: CategoryRecord) => {
      Alert.alert(
        `Delete "${category.name}"?`,
        "Existing transactions and learned recipients using this category will become Uncategorized.",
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
    [removeCategory, closeSheet]
  );

  const handleAssign = useCallback(
    (recipientId: number, categoryId: number) => {
      assignCategoryToRecipient(recipientId, categoryId);
    },
    [assignCategoryToRecipient]
  );

  const handleToggleRuleEdit = useCallback((recipientId: number) => {
    setEditingRuleId((prev) => (prev === recipientId ? null : recipientId));
  }, []);

  const handleAssignRuleAndClose = useCallback(
    (recipientId: number, categoryId: number) => {
      assignCategoryToRecipient(recipientId, categoryId);
      setEditingRuleId(null);
    },
    [assignCategoryToRecipient]
  );

  const handleDeleteRule = useCallback(
    (rule: LearnedRecipientSummary) => {
      Alert.alert(
        "Remove learned rule?",
        `Stop auto-categorizing future transactions for ${rule.displayName}? Past transactions will keep their category.`,
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Remove",
            style: "destructive",
            onPress: () => {
              clearLearnedRecipientCategory(rule.id);
              setEditingRuleId((prev) => (prev === rule.id ? null : prev));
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

  const listItems = useMemo<CategoryListItem[]>(() => {
    if (activeTab === "rules") {
      const items: CategoryListItem[] = [];
      if (uncategorizedRecipients.length > 0) {
        items.push({
          kind: "section",
          key: "sec-pending",
          title: "Needs Category",
          tight: true,
        });
        for (const r of uncategorizedRecipients) {
          items.push({
            kind: "pending",
            key: `pending-${r.id}`,
            recipient: r,
          });
        }
      }

      items.push({
        kind: "section",
        key: "sec-learned",
        title: "Learned Rules",
        tight: uncategorizedRecipients.length === 0,
      });

      if (learnedRecipients.length === 0) {
        items.push({ kind: "emptyLearned", key: "empty-learned" });
      } else {
        const len = learnedRecipients.length;
        for (let i = 0; i < len; i += 1) {
          const rule = learnedRecipients[i];
          items.push({
            kind: "learned",
            key: `learned-${rule.id}`,
            rule,
            isFirst: i === 0,
            isLast: i === len - 1,
          });
        }
      }
      return items;
    }

    if (categories.length === 0) {
      return [{ kind: "emptyCategories", key: "empty-categories" }];
    }

    return categories.map((cat, idx) => ({
      kind: "category",
      key: `cat-${cat.id}`,
      category: cat,
      isFirst: idx === 0,
      isLast: idx === categories.length - 1,
    }));
  }, [activeTab, uncategorizedRecipients, learnedRecipients, categories]);

  const keyExtractor = useCallback((item: CategoryListItem) => item.key, []);

  const renderItem = useCallback(
    ({ item }: ListRenderItemInfo<CategoryListItem>) => {
      switch (item.kind) {
        case "section":
          return <SectionLabel tight={item.tight}>{item.title}</SectionLabel>;
        case "pending":
          return (
            <PendingRecipientCard
              recipient={item.recipient}
              categories={categories}
              onAssign={handleAssign}
              onCreateCategory={handleOpenCreate}
            />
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
              categories={categories}
              isFirst={item.isFirst}
              isLast={item.isLast}
              isExpanded={editingRuleId === item.rule.id}
              onToggleEdit={handleToggleRuleEdit}
              onAssignAndClose={handleAssignRuleAndClose}
              onDelete={handleDeleteRule}
            />
          );
        case "emptyCategories":
          return (
            <SurfaceCard style={styles.emptyCategoriesCard}>
              <Text style={[typography.body, { color: colors.textSecondary }]}>
                No categories yet. Create your first category to start
                organizing transactions.
              </Text>
              <PillButton
                label="+ New Category"
                variant="primary"
                size="md"
                onPress={handleOpenCreate}
              />
            </SurfaceCard>
          );
        case "category":
          return (
            <ManageCategoryRow
              category={item.category}
              isFirst={item.isFirst}
              isLast={item.isLast}
              onEdit={handleOpenEdit}
              onDelete={handleConfirmDelete}
            />
          );
      }
    },
    [
      categories,
      colors.textSecondary,
      editingRuleId,
      handleAssign,
      handleAssignRuleAndClose,
      handleConfirmDelete,
      handleDeleteRule,
      handleOpenCreate,
      handleOpenEdit,
      handleToggleRuleEdit,
      typography.body,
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
              onPress={handleOpenCreate}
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
      </View>

      <FlatList
        data={listItems}
        extraData={editingRuleId}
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

      <Modal
        visible={sheetVisible}
        transparent
        animationType="fade"
        onRequestClose={closeSheet}
      >
        <View style={styles.backdrop}>
          <Pressable
            style={[StyleSheet.absoluteFill, { backgroundColor: colors.backdrop }]}
            onPress={closeSheet}
            accessibilityLabel="Close category sheet"
          />
          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : undefined}
            style={styles.sheetKav}
          >
            <View
              style={[
                styles.sheetPanel,
                {
                  backgroundColor: colors.card,
                  borderTopLeftRadius: radii.sheet,
                  borderTopRightRadius: radii.sheet,
                  paddingBottom:
                    Math.max(insets.bottom, 22) +
                    (Platform.OS === "android" ? sheetKeyboardInset : 0),
                },
              ]}
            >
              <View style={styles.sheetTop}>
                <View
                  style={[
                    styles.sheetHandle,
                    {
                      backgroundColor: colors.borderStrong,
                      borderRadius: radii.pill,
                    },
                  ]}
                />
                <Pressable
                  onPress={closeSheet}
                  accessibilityLabel="Close"
                  style={({ pressed }) => [
                    styles.sheetClose,
                    {
                      backgroundColor: pressed
                        ? colors.borderStrong
                        : colors.surface,
                      borderColor: colors.separator,
                      borderRadius: radii.pill,
                    },
                  ]}
                >
                  <CloseIcon size={12} color={colors.textSecondary} />
                </Pressable>
                <Text style={[styles.sheetTitle, { color: colors.text }]}>
                  {editingCategory ? "Edit Category" : "New Category"}
                </Text>
              </View>

              <ScrollView
                style={styles.sheetScroll}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                <SectionLabel tight>Name</SectionLabel>
                <TextInput
                  value={nameInput}
                  onChangeText={(text) => {
                    setNameInput(text);
                    if (sheetError) {
                      setSheetError(null);
                    }
                  }}
                  placeholder="e.g. Subscriptions, Fuel"
                  placeholderTextColor={colors.textTertiary}
                  returnKeyType="done"
                  onSubmitEditing={handleSaveCategory}
                  style={[
                    styles.textInput,
                    {
                      backgroundColor: colors.surface,
                      borderColor: sheetError ? colors.danger : colors.separator,
                      borderRadius: radii.sm,
                      color: colors.text,
                    },
                  ]}
                />

                <SectionLabel>Color</SectionLabel>
                <View style={styles.swatchRow}>
                  {COLOR_SWATCHES.map((hex) => {
                    const selected = hex === selectedColor;
                    return (
                      <Pressable
                        key={hex}
                        onPress={() => setSelectedColor(hex)}
                        accessibilityLabel={`Color ${hex}`}
                        style={[
                          styles.swatch,
                          {
                            backgroundColor: hex,
                            borderRadius: radii.pill,
                          },
                          selected && {
                            borderWidth: 2.5,
                            borderColor: colors.text,
                          },
                        ]}
                      />
                    );
                  })}
                </View>

                <SectionLabel tight>Icon</SectionLabel>
                <View style={styles.iconGrid}>
                  {CATEGORY_ICON_OPTIONS.map((opt) => {
                    const selected = opt.key === selectedIcon;
                    return (
                      <Pressable
                        key={opt.key}
                        onPress={() => setSelectedIcon(opt.key)}
                        accessibilityRole="button"
                        accessibilityLabel={opt.label}
                        accessibilityState={{ selected }}
                        style={({ pressed }) => [
                          styles.iconCell,
                          {
                            borderRadius: radii.sm,
                            backgroundColor: selected
                              ? selectedColor
                              : colors.surface,
                            borderColor: selected
                              ? selectedColor
                              : colors.separator,
                            opacity: pressed ? 0.72 : 1,
                          },
                        ]}
                      >
                        <CategoryIcon
                          name={opt.key}
                          size={18}
                          color={selected ? "#FFFFFF" : colors.textSecondary}
                        />
                      </Pressable>
                    );
                  })}
                </View>
              </ScrollView>

              {sheetError ? (
                <Text style={[styles.sheetError, { color: colors.danger }]}>
                  {sheetError}
                </Text>
              ) : null}

              <PillButton
                label={editingCategory ? "Save Changes" : "Create Category"}
                variant="primary"
                size="lg"
                fullWidth
                disabled={!nameInput.trim()}
                onPress={handleSaveCategory}
              />
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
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
  titleLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  pendingTitle: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 15.5,
    lineHeight: 22,
    flexShrink: 1,
  },
  pendingSub: {
    marginLeft: 15,
    marginTop: 2,
    marginBottom: 12,
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13,
    lineHeight: 18,
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7,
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
  ruleDrawer: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  catActions: {
    flexDirection: "row",
    gap: 6,
  },
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
  },
  sheetKav: {
    width: "100%",
  },
  sheetPanel: {
    paddingTop: 10,
    paddingHorizontal: 20,
  },
  sheetTop: {
    position: "relative",
    alignItems: "center",
    marginBottom: 10,
  },
  sheetHandle: {
    width: 36,
    height: 4,
    marginBottom: 10,
  },
  sheetClose: {
    position: "absolute",
    right: 0,
    top: 2,
    width: 30,
    height: 30,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetTitle: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 18,
    lineHeight: 24,
    marginTop: 2,
  },
  textInput: {
    width: "100%",
    height: 44,
    borderWidth: StyleSheet.hairlineWidth,
    borderCurve: "continuous",
    paddingHorizontal: 12,
    fontFamily: FONT_FAMILY.regular,
    fontSize: 15,
    lineHeight: 20,
    textAlignVertical: "center",
  },
  swatchRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginTop: 2,
    marginBottom: 14,
  },
  swatch: {
    width: 28,
    height: 28,
  },
  sheetScroll: {
    maxHeight: 360,
  },
  iconGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 2,
    marginBottom: 18,
  },
  iconCell: {
    width: 38,
    height: 38,
    borderWidth: StyleSheet.hairlineWidth,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  sheetError: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 10,
  },
  emptyHint: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13,
    lineHeight: 19,
  },
  emptyActionWrap: {
    gap: 10,
    alignItems: "flex-start",
  },
  emptyCategoriesCard: {
    gap: 12,
    alignItems: "flex-start",
  },
});
