import {
  memo,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
} from "react";
import {
  Alert,
  FlatList,
  Keyboard,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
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
  BottomSheetModal,
  CategoryBadge,
  CategoryIcon,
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
  DEFAULT_CATEGORY_ICON,
  getCategoryBadgePalette,
  getContrastingIconColor,
  getGroupedCategoryIcons,
  getSuggestedCategoryIcons,
  resolveCategoryIconKey,
  type CategoryIconKey,
  type CategoryIconOption,
  type GroupedCategoryIcons,
} from "@/features/categorization/categoryIcons";
import type { CashflowDirection } from "@/features/parser/types";
import { useAndroidKeyboardOverlap } from "@/hooks/useAndroidKeyboardOverlap";
import { useTransactionStore } from "@/store/useTransactionStore";
import { FONT_FAMILY, useTheme } from "@/theme";
import {
  formatMaskedCurrency,
  formatMinorCurrency,
} from "@/utils/formatters";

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

const SHEET_DIRECTION_OPTIONS: readonly SegmentOption<CashflowDirection>[] =
  [
    { value: "debit", label: "Expense" },
    { value: "credit", label: "Income" },
  ];

function getRuleKey(
  recipientId: number,
  direction: CashflowDirection
): string {
  return `${recipientId}:${direction}`;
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
  | { kind: "pending"; key: string; recipient: UncategorizedRecipientSummary }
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

const CategoryAssignChip = memo(function CategoryAssignChip({
  recipientId,
  direction,
  category,
  selected = false,
  onAssign,
}: {
  recipientId: number;
  direction: CashflowDirection;
  category: CategoryRecord;
  selected?: boolean;
  onAssign: (
    recipientId: number,
    categoryId: number,
    direction: CashflowDirection
  ) => void;
}) {
  const { colors, isDark } = useTheme();
  const handlePress = useCallback(() => {
    onAssign(recipientId, category.id, direction);
  }, [onAssign, recipientId, category.id, direction]);

  return (
    <PillButton
      label={category.name}
      variant={selected ? "primary" : "secondary"}
      size="sm"
      leading={
        <CategoryIcon
          name={category.icon}
          size={16}
          color={
            selected
              ? colors.bg
              : getContrastingIconColor(category.color, isDark, colors.text)
          }
        />
      }
      onPress={handlePress}
    />
  );
});

const IconOptionCell = memo(function IconOptionCell({
  option,
  selected,
  accentColor,
  onSelect,
}: {
  option: CategoryIconOption;
  selected: boolean;
  accentColor?: string;
  onSelect: (key: CategoryIconKey) => void;
}) {
  const { colors, isDark } = useTheme();
  const handlePress = useCallback(() => {
    onSelect(option.key);
  }, [onSelect, option.key]);
  const isTinted = selected && Boolean(accentColor);
  const palette = isTinted
    ? getCategoryBadgePalette(accentColor, isDark, colors.text, colors.surface)
    : null;
  const activeBg = palette ? palette.bg : colors.surface;
  const activeBorder = palette ? palette.fg : colors.separator;
  const iconColor = palette
    ? palette.fg
    : isDark
      ? "#D4D4D8"
      : "#3F3F46";

  return (
    <Pressable
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={option.label}
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.iconCell,
        {
          backgroundColor: activeBg,
          borderColor: activeBorder,
          borderWidth: isTinted ? 1.5 : StyleSheet.hairlineWidth,
          opacity: pressed ? 0.72 : 1,
        },
      ]}
    >
      <CategoryIcon
        name={option.key}
        size={20}
        strokeWidth={1.9}
        color={iconColor}
      />
    </Pressable>
  );
});

const PendingRecipientCard = memo(function PendingRecipientCard({
  recipient,
  categories,
  hideAmounts = false,
  onAssign,
  onCreateCategory,
}: {
  recipient: UncategorizedRecipientSummary;
  categories: readonly CategoryRecord[];
  hideAmounts?: boolean;
  onAssign: (
    recipientId: number,
    categoryId: number,
    direction: CashflowDirection
  ) => void;
  onCreateCategory: (direction: CashflowDirection) => void;
}) {
  const { colors } = useTheme();
  const isCredit = recipient.direction === "credit";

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
        <DirectionTag direction={recipient.direction} />
      </View>
      <Text style={[styles.pendingSub, { color: colors.textSecondary }]}>
        {recipient.transactionCount}{" "}
        {recipient.transactionCount === 1 ? "transaction" : "transactions"} ·{" "}
        {formatMaskedCurrency(
          formatMinorCurrency(recipient.totalAmountMinor),
          hideAmounts
        )}
      </Text>

      {categories.length === 0 ? (
        <View style={styles.emptyActionWrap}>
          <Text style={[styles.emptyHint, { color: colors.textSecondary }]}>
            No {isCredit ? "income" : "expense"} categories yet. Create one to
            categorize this {isCredit ? "sender" : "recipient"}.
          </Text>
          <PillButton
            label="+ New Category"
            variant="primary"
            size="sm"
            onPress={() => onCreateCategory(recipient.direction)}
          />
        </View>
      ) : (
        <View style={styles.chipWrap}>
          {categories.map((cat) => (
            <CategoryAssignChip
              key={cat.id}
              recipientId={recipient.id}
              direction={recipient.direction}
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
  onToggleEdit: (ruleKey: string) => void;
  onAssignAndClose: (
    recipientId: number,
    categoryId: number,
    direction: CashflowDirection
  ) => void;
  onDelete: (rule: LearnedRecipientSummary) => void;
}) {
  const { colors, radii, spacing, typography } = useTheme();
  const ruleKey = getRuleKey(rule.id, rule.direction);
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
              label={isExpanded ? "Done" : "Edit"}
              variant="secondary"
              size="sm"
              onPress={() => onToggleEdit(ruleKey)}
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
                  direction={rule.direction}
                  category={cat}
                  selected={cat.id === rule.learnedCategoryId}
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
            size={36}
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

const ColorSwatchesSection = memo(function ColorSwatchesSection({
  selectedColor,
  onSelectColor,
}: {
  selectedColor: string;
  onSelectColor: (hex: string) => void;
}) {
  const { colors, radii } = useTheme();

  return (
    <>
      <SectionLabel tight>Color</SectionLabel>
      <View style={styles.swatchRow}>
        {COLOR_SWATCHES.map((hex) => {
          const selected = hex === selectedColor;
          return (
            <Pressable
              key={hex}
              onPress={() => onSelectColor(hex)}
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
    </>
  );
});

const SuggestedIconsSection = memo(function SuggestedIconsSection({
  suggestedIcons,
  selectedIcon,
  selectedColor,
  onSelect,
}: {
  suggestedIcons: readonly CategoryIconOption[];
  selectedIcon: CategoryIconKey;
  selectedColor: string;
  onSelect: (key: CategoryIconKey) => void;
}) {
  const { colors } = useTheme();

  if (suggestedIcons.length === 0) {
    return null;
  }

  return (
    <View style={styles.iconGroupBlock}>
      <Text style={[styles.iconGroupTitle, { color: colors.accent }]}>
        Suggested
      </Text>
      <View style={styles.iconGrid}>
        {suggestedIcons.map((opt) => {
          const isSelected = opt.key === selectedIcon;
          return (
            <IconOptionCell
              key={`suggested-${opt.key}`}
              option={opt}
              selected={isSelected}
              accentColor={isSelected ? selectedColor : undefined}
              onSelect={onSelect}
            />
          );
        })}
      </View>
    </View>
  );
});

const AllCategoryIconsGrid = memo(function AllCategoryIconsGrid({
  groupedIcons,
  selectedIcon,
  selectedColor,
  onSelect,
}: {
  groupedIcons: readonly GroupedCategoryIcons[];
  selectedIcon: CategoryIconKey;
  selectedColor: string;
  onSelect: (key: CategoryIconKey) => void;
}) {
  const { colors } = useTheme();

  return (
    <>
      {groupedIcons.map(({ group, icons }) => (
        <View key={group.key} style={styles.iconGroupBlock}>
          <Text
            style={[styles.iconGroupTitle, { color: colors.textSecondary }]}
          >
            {group.label}
          </Text>
          <View style={styles.iconGrid}>
            {icons.map((opt) => {
              const isSelected = opt.key === selectedIcon;
              return (
                <IconOptionCell
                  key={opt.key}
                  option={opt}
                  selected={isSelected}
                  accentColor={isSelected ? selectedColor : undefined}
                  onSelect={onSelect}
                />
              );
            })}
          </View>
        </View>
      ))}
    </>
  );
});

interface CategoryEditorSheetSubmitPayload {
  editingCategoryId: number | null;
  name: string;
  direction: CashflowDirection;
  color: string;
  icon: CategoryIconKey;
}

const CategoryEditorSheet = memo(function CategoryEditorSheet({
  visible,
  editingCategory,
  initialDirection,
  onClose,
  onDismissed,
  onSubmit,
}: {
  visible: boolean;
  editingCategory: CategoryRecord | null;
  initialDirection: CashflowDirection;
  onClose: () => void;
  onDismissed: () => void;
  onSubmit: (payload: CategoryEditorSheetSubmitPayload) => string | null;
}) {
  const { colors, radii } = useTheme();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();

  const [selectedDirection, setSelectedDirection] =
    useState<CashflowDirection>(initialDirection);
  const [nameInput, setNameInput] = useState("");
  const [selectedColor, setSelectedColor] = useState<string>(COLOR_SWATCHES[0]);
  const [manualSelectedIcon, setManualSelectedIcon] =
    useState<CategoryIconKey | null>(null);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [backdropHeight, setBackdropHeight] = useState(0);

  const sheetBackdropRef = useRef<ComponentRef<typeof View>>(null);
  const sheetScrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const prevVisibleRef = useRef(false);
  const prevKeyboardVisibleRef = useRef(false);
  const prevSuggestedCountRef = useRef(0);

  const {
    overlap: sheetKeyboardOverlap,
    keyboardVisible: sheetKeyboardVisible,
    onLayout: handleSheetKeyboardLayout,
  } = useAndroidKeyboardOverlap(sheetBackdropRef, visible);

  useEffect(() => {
    const opening = visible && !prevVisibleRef.current;
    prevVisibleRef.current = visible;
    if (!opening) {
      return;
    }
    if (editingCategory) {
      setSelectedDirection(editingCategory.direction);
      setNameInput(editingCategory.name);
      setSelectedColor(editingCategory.color ?? COLOR_SWATCHES[9]);
      setManualSelectedIcon(resolveCategoryIconKey(editingCategory.icon));
    } else {
      setSelectedDirection(initialDirection);
      setNameInput("");
      setSelectedColor(COLOR_SWATCHES[0]);
      setManualSelectedIcon(null);
    }
    setSheetError(null);
    prevKeyboardVisibleRef.current = false;
    prevSuggestedCountRef.current = 0;
  }, [visible, editingCategory, initialDirection]);

  const groupedIcons = useMemo(() => getGroupedCategoryIcons(), []);
  const deferredNameInput = useDeferredValue(nameInput);
  const suggestedIcons = useMemo(
    () => getSuggestedCategoryIcons(deferredNameInput, 8),
    [deferredNameInput]
  );
  const effectiveSelectedIcon: CategoryIconKey =
    manualSelectedIcon ?? suggestedIcons[0]?.key ?? DEFAULT_CATEGORY_ICON;

  useEffect(() => {
    const kbJustOpened =
      visible && sheetKeyboardVisible && !prevKeyboardVisibleRef.current;
    const suggestionsJustAppeared =
      visible &&
      sheetKeyboardVisible &&
      prevSuggestedCountRef.current === 0 &&
      suggestedIcons.length > 0;

    prevKeyboardVisibleRef.current = visible && sheetKeyboardVisible;
    prevSuggestedCountRef.current = suggestedIcons.length;

    if (kbJustOpened || suggestionsJustAppeared) {
      sheetScrollRef.current?.scrollTo({ y: 0, animated: false });
    }
  }, [visible, sheetKeyboardVisible, suggestedIcons.length]);

  const effectiveAndroidKeyboardInset =
    Platform.OS === "android" ? sheetKeyboardOverlap : 0;

  const availableSheetViewport =
    backdropHeight > 0 ? backdropHeight : windowHeight;
  const usableSheetViewport = Math.max(
    240,
    availableSheetViewport - effectiveAndroidKeyboardInset
  );
  const topSheetGuard =
    Platform.OS === "ios"
      ? Math.max(insets.top, 20)
      : Math.max(insets.top, 16);
  const sheetMaxHeight = Math.max(
    280,
    availableSheetViewport - topSheetGuard
  );
  const sheetBottomPadding = sheetKeyboardVisible
    ? effectiveAndroidKeyboardInset + 14
    : Math.max(insets.bottom, 22);
  const scrollMaxHeight = sheetKeyboardVisible
    ? Math.max(156, Math.round(usableSheetViewport * 0.44))
    : Math.min(360, Math.round(availableSheetViewport * 0.44));

  const handleSelectIcon = useCallback((key: CategoryIconKey) => {
    setManualSelectedIcon(key);
  }, []);

  const handleSelectColor = useCallback((hex: string) => {
    setSelectedColor(hex);
  }, []);

  const handleDismissed = useCallback(() => {
    setBackdropHeight(0);
    setSelectedDirection("debit");
    setNameInput("");
    setSelectedColor(COLOR_SWATCHES[0]);
    setManualSelectedIcon(null);
    setSheetError(null);
    prevKeyboardVisibleRef.current = false;
    prevSuggestedCountRef.current = 0;
    onDismissed();
  }, [onDismissed]);

  const handleSave = useCallback(() => {
    const error = onSubmit({
      editingCategoryId: editingCategory?.id ?? null,
      name: nameInput,
      direction: selectedDirection,
      color: selectedColor,
      icon: effectiveSelectedIcon,
    });
    if (error) {
      setSheetError(error);
    } else {
      onClose();
    }
  }, [
    onSubmit,
    editingCategory,
    nameInput,
    selectedDirection,
    selectedColor,
    effectiveSelectedIcon,
    onClose,
  ]);

  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      onDismissed={handleDismissed}
      backdropAccessibilityLabel="Close category sheet"
      backdropRef={sheetBackdropRef}
      onBackdropLayout={(e) => {
        setBackdropHeight(e.nativeEvent.layout.height);
        handleSheetKeyboardLayout();
      }}
      avoidKeyboardOnIos
      sheetStyle={[
        styles.sheetPanel,
        {
          backgroundColor: colors.card,
          borderTopLeftRadius: radii.sheet,
          borderTopRightRadius: radii.sheet,
          maxHeight: sheetMaxHeight,
          paddingBottom: sheetBottomPadding,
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
          onPress={onClose}
          accessibilityLabel="Close"
          style={({ pressed }) => [
            styles.sheetClose,
            {
              backgroundColor: pressed ? colors.borderStrong : colors.surface,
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

      <SectionLabel tight>Type</SectionLabel>
      <SegmentedControl
        options={SHEET_DIRECTION_OPTIONS}
        value={selectedDirection}
        onChange={(dir) => {
          setSelectedDirection(dir);
          if (sheetError) {
            setSheetError(null);
          }
        }}
        style={styles.sheetDirectionSegment}
      />

      <SectionLabel tight>Name</SectionLabel>
      <TextInput
        value={nameInput}
        onChangeText={(text) => {
          setNameInput(text);
          if (sheetError) {
            setSheetError(null);
          }
        }}
        placeholder={
          selectedDirection === "credit"
            ? "e.g. Salary, Dividend"
            : "e.g. Subscriptions, Fuel"
        }
        placeholderTextColor={colors.textTertiary}
        returnKeyType="done"
        onSubmitEditing={handleSave}
        style={[
          styles.textInput,
          styles.nameInputSpacing,
          {
            backgroundColor: colors.surface,
            borderColor: sheetError ? colors.danger : colors.separator,
            borderRadius: radii.sm,
            color: colors.text,
          },
        ]}
      />

      <ScrollView
        ref={sheetScrollRef}
        style={[
          styles.sheetScroll,
          {
            maxHeight: scrollMaxHeight,
            minHeight: sheetKeyboardVisible ? 120 : undefined,
          },
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
      >
        <View style={sheetKeyboardVisible ? styles.hiddenSection : undefined}>
          <ColorSwatchesSection
            selectedColor={selectedColor}
            onSelectColor={handleSelectColor}
          />
        </View>

        <View>
          <SectionLabel tight>Icon</SectionLabel>
          <SuggestedIconsSection
            suggestedIcons={suggestedIcons}
            selectedIcon={effectiveSelectedIcon}
            selectedColor={selectedColor}
            onSelect={handleSelectIcon}
          />
          <AllCategoryIconsGrid
            groupedIcons={groupedIcons}
            selectedIcon={effectiveSelectedIcon}
            selectedColor={selectedColor}
            onSelect={handleSelectIcon}
          />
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
        onPress={handleSave}
      />
    </BottomSheetModal>
  );
});

export default function CategoriesScreen() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const { colors, radii, spacing, typography } = useTheme();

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
  const [editingRuleKey, setEditingRuleKey] = useState<string | null>(null);
  const [ruleSearchQuery, setRuleSearchQuery] = useState("");
  const deferredRuleSearch = useDeferredValue(ruleSearchQuery);

  const [sheetVisible, setSheetVisible] = useState(false);
  const [editingCategory, setEditingCategory] =
    useState<CategoryRecord | null>(null);
  const [sheetInitialDirection, setSheetInitialDirection] =
    useState<CashflowDirection>("debit");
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

  useEffect(() => {
    if (params.tab === "manage") {
      setActiveTab("manage");
    } else if (params.tab === "rules") {
      setActiveTab("rules");
    }
  }, [params.tab]);

  useEffect(() => {
    if (
      editingRuleKey !== null &&
      (activeTab !== "rules" ||
        !learnedRecipients.some(
          (r) => getRuleKey(r.id, r.direction) === editingRuleKey
        ))
    ) {
      setEditingRuleKey(null);
    }
  }, [activeTab, learnedRecipients, editingRuleKey]);

  const closeSheet = useCallback(() => {
    Keyboard.dismiss();
    setSheetVisible(false);
  }, []);

  const handleSheetDismissed = useCallback(() => {
    setEditingCategory(null);
  }, []);

  const handleOpenCreate = useCallback(
    (initialDirection?: CashflowDirection) => {
      setEditingCategory(null);
      setSheetInitialDirection(
        initialDirection ?? (activeTab === "manage" ? manageDirection : "debit")
      );
      setSheetVisible(true);
    },
    [activeTab, manageDirection]
  );

  const handleOpenEdit = useCallback((cat: CategoryRecord) => {
    setEditingCategory(cat);
    setSheetInitialDirection(cat.direction);
    setSheetVisible(true);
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
    [activeTab, addCategory, editCategory, dismissToast]
  );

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
    (
      recipientId: number,
      categoryId: number,
      direction: CashflowDirection
    ) => {
      assignCategoryToRecipient(recipientId, categoryId, direction);
    },
    [assignCategoryToRecipient]
  );

  const handleToggleRuleEdit = useCallback((ruleKey: string) => {
    setEditingRuleKey((prev) => (prev === ruleKey ? null : ruleKey));
  }, []);

  const handleAssignRuleAndClose = useCallback(
    (
      recipientId: number,
      categoryId: number,
      direction: CashflowDirection
    ) => {
      assignCategoryToRecipient(recipientId, categoryId, direction);
      setEditingRuleKey(null);
    },
    [assignCategoryToRecipient]
  );

  const handleDeleteRule = useCallback(
    (rule: LearnedRecipientSummary) => {
      const directionWord = rule.direction === "credit" ? "income" : "expense";
      const targetKey = getRuleKey(rule.id, rule.direction);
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
              setEditingRuleKey((prev) => (prev === targetKey ? null : prev));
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
        for (const r of filteredPending) {
          items.push({
            kind: "pending",
            key: `pending-${r.id}-${r.direction}`,
            recipient: r,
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
            <PendingRecipientCard
              recipient={item.recipient}
              categories={
                item.recipient.direction === "credit"
                  ? creditCategories
                  : debitCategories
              }
              hideAmounts={hideAmounts}
              onAssign={handleAssign}
              onCreateCategory={handleOpenCreate}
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
              categories={
                item.rule.direction === "credit"
                  ? creditCategories
                  : debitCategories
              }
              isFirst={item.isFirst}
              isLast={item.isLast}
              isExpanded={
                editingRuleKey === getRuleKey(item.rule.id, item.rule.direction)
              }
              onToggleEdit={handleToggleRuleEdit}
              onAssignAndClose={handleAssignRuleAndClose}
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
      debitCategories,
      creditCategories,
      manageDirection,
      colors.textSecondary,
      editingRuleKey,
      handleAssign,
      handleAssignRuleAndClose,
      handleConfirmDelete,
      handleDeleteRule,
      handleOpenCreate,
      handleOpenEdit,
      handleToggleRuleEdit,
      hideAmounts,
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
        extraData={editingRuleKey}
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

      <CategoryEditorSheet
        visible={sheetVisible}
        editingCategory={editingCategory}
        initialDirection={sheetInitialDirection}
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
  sheetDirectionSegment: {
    marginBottom: 12,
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
  nameInputSpacing: {
    marginBottom: 12,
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
    flexShrink: 1,
    marginBottom: 8,
  },
  hiddenSection: {
    display: "none",
  },
  iconGroupBlock: {
    marginBottom: 20,
  },
  iconGroupTitle: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 6,
  },
  iconGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  iconCell: {
    width: 45,
    height: 45,
    borderRadius: 22,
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
