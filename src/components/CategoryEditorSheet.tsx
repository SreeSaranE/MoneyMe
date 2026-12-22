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
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useReanimatedKeyboardAnimation } from "react-native-keyboard-controller";
import Reanimated, {
  useAnimatedStyle,
  useDerivedValue,
  withSpring,
} from "react-native-reanimated";

import {
  BottomSheetModal,
  CategoryBadge,
  CategoryIcon,
  CloseIcon,
} from "@/components/ui";
import type { CategoryRecord } from "@/data/db/types";
import {
  DEFAULT_CATEGORY_ICON,
  getCategoryBadgePalette,
  getCategoryIconColor,
  getCategoryIconOption,
  getGroupedCategoryIcons,
  getSuggestedCategoryIcons,
  resolveCategoryIconKey,
  type CategoryIconGroup,
  type CategoryIconKey,
  type CategoryIconOption,
} from "@/features/categorization/categoryIcons";
import {
  formatCategoryUsageSubtitle,
  formatDirectionFlipWarning,
} from "@/features/categorization/categorySuggestions";
import type { CashflowDirection } from "@/features/parser/types";
import { useReduceMotion } from "@/hooks/useReduceMotion";
import { FONT_FAMILY, useTheme } from "@/theme";

const SHEET_DIRECTION_OPTIONS: readonly {
  value: CashflowDirection;
  label: string;
}[] = [
  { value: "debit", label: "Expense" },
  { value: "credit", label: "Income" },
];

const ICON_GRID_COLUMNS = 6;

function chunkIntoRows<T>(items: readonly T[], size: number): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    rows.push(items.slice(i, i + size));
  }
  return rows;
}

interface ChunkedCategoryIconGroup {
  group: CategoryIconGroup;
  rows: readonly (readonly CategoryIconOption[])[];
}

export interface CategoryEditorSheetSubmitPayload {
  editingCategoryId: number | null;
  name: string;
  direction: CashflowDirection;
  color: string;
  icon: CategoryIconKey;
}

export interface CategoryEditorSheetProps {
  visible: boolean;
  editingCategory: CategoryRecord | null;
  initialDirection: CashflowDirection;
  initialName?: string;
  lockDirection?: boolean;
  affectedEntryCount?: number;
  affectedRuleCount?: number;
  onClose: () => void;
  onDismissed: () => void;
  onSubmit: (payload: CategoryEditorSheetSubmitPayload) => string | null;
  onDelete?: (category: CategoryRecord) => void;
}

const IconOptionCell = memo(function IconOptionCell({
  option,
  selected,
  onSelect,
}: {
  option: CategoryIconOption;
  selected: boolean;
  onSelect: (key: CategoryIconKey) => void;
}) {
  const { colors, isDark, radii } = useTheme();
  const handlePress = useCallback(() => {
    onSelect(option.key);
  }, [onSelect, option.key]);
  const palette = selected
    ? getCategoryBadgePalette(option.color, isDark, colors.text, colors.surface)
    : null;
  const activeBg = palette ? palette.bg : colors.surface;
  const iconColor = palette
    ? palette.fg
    : isDark
      ? "#D4D4D8"
      : "#3F3F46";

  return (
    <View style={styles.iconSlot}>
      <Pressable
        onPress={handlePress}
        accessibilityRole="button"
        accessibilityLabel={option.label}
        accessibilityState={{ selected }}
        style={({ pressed }) => [
          styles.iconCell,
          {
            borderRadius: radii.pill,
            backgroundColor: activeBg,
            borderColor: palette ? palette.fg : "transparent",
            borderWidth: selected ? 1.5 : 0,
            opacity: pressed ? 0.72 : 1,
          },
        ]}
      >
        <CategoryIcon
          name={option.key}
          size={19}
          strokeWidth={1.9}
          color={iconColor}
        />
      </Pressable>
    </View>
  );
});

const IconOptionRow = memo(function IconOptionRow({
  row,
  rowKey,
  selectedIcon,
  onSelect,
}: {
  row: readonly CategoryIconOption[];
  rowKey: string;
  selectedIcon: CategoryIconKey;
  onSelect: (key: CategoryIconKey) => void;
}) {
  const missing = ICON_GRID_COLUMNS - row.length;

  return (
    <View style={styles.iconRow}>
      {row.map((opt) => (
        <IconOptionCell
          key={opt.key}
          option={opt}
          selected={opt.key === selectedIcon}
          onSelect={onSelect}
        />
      ))}
      {missing > 0
        ? Array.from({ length: missing }).map((_, idx) => (
            <View key={`${rowKey}-spacer-${idx}`} style={styles.iconSlot} />
          ))
        : null}
    </View>
  );
});

const SuggestedIconsSection = memo(function SuggestedIconsSection({
  suggestedIcons,
  selectedIcon,
  onSelect,
}: {
  suggestedIcons: readonly CategoryIconOption[];
  selectedIcon: CategoryIconKey;
  onSelect: (key: CategoryIconKey) => void;
}) {
  const { colors } = useTheme();
  const rows = useMemo(
    () => chunkIntoRows(suggestedIcons, ICON_GRID_COLUMNS),
    [suggestedIcons]
  );

  if (suggestedIcons.length === 0) {
    return null;
  }

  return (
    <View
      style={[
        styles.suggestedSection,
        { borderBottomColor: colors.separator },
      ]}
    >
      <Text style={[styles.suggestedGroupTitle, { color: colors.text }]}>
        Suggested
      </Text>
      <View style={styles.iconRowsStack}>
        {rows.map((row, idx) => (
          <IconOptionRow
            key={`suggested-row-${idx}`}
            row={row}
            rowKey={`suggested-row-${idx}`}
            selectedIcon={selectedIcon}
            onSelect={onSelect}
          />
        ))}
      </View>
    </View>
  );
});

const AllCategoryIconsGrid = memo(function AllCategoryIconsGrid({
  chunkedGroups,
  selectedIcon,
  onSelect,
}: {
  chunkedGroups: readonly ChunkedCategoryIconGroup[];
  selectedIcon: CategoryIconKey;
  onSelect: (key: CategoryIconKey) => void;
}) {
  const { colors } = useTheme();

  return (
    <>
      {chunkedGroups.map(({ group, rows }, groupIdx) => (
        <View
          key={group.key}
          style={[
            styles.iconGroupBlock,
            groupIdx === chunkedGroups.length - 1 && styles.iconGroupLast,
          ]}
        >
          <Text
            style={[styles.iconGroupTitle, { color: colors.textSecondary }]}
          >
            {group.label}
          </Text>
          <View style={styles.iconRowsStack}>
            {rows.map((row, rowIdx) => (
              <IconOptionRow
                key={`${group.key}-row-${rowIdx}`}
                row={row}
                rowKey={`${group.key}-row-${rowIdx}`}
                selectedIcon={selectedIcon}
                onSelect={onSelect}
              />
            ))}
          </View>
        </View>
      ))}
    </>
  );
});

const CollapsibleDeleteAction = memo(function CollapsibleDeleteAction({
  category,
  onDelete,
}: {
  category: CategoryRecord;
  onDelete: (category: CategoryRecord) => void;
}) {
  const { colors, radii } = useTheme();
  const reduceMotion = useReduceMotion();
  const { progress: kbProgress } = useReanimatedKeyboardAnimation();

  const smoothProgress = useDerivedValue(() => {
    const target = Math.min(1, Math.max(0, kbProgress.value));
    return reduceMotion
      ? target
      : withSpring(target, {
          damping: 26,
          stiffness: 260,
          mass: 0.85,
          overshootClamping: true,
        });
  }, [reduceMotion]);

  const animatedStyle = useAnimatedStyle(() => {
    const p = Math.min(1, Math.max(0, smoothProgress.value));
    return {
      height: 46 * (1 - p),
      opacity: 1 - p,
      overflow: "hidden",
    };
  }, []);

  return (
    <Reanimated.View style={animatedStyle}>
      <Pressable
        onPress={() => onDelete(category)}
        accessibilityRole="button"
        accessibilityLabel={`Delete ${category.name}`}
        style={({ pressed }) => [
          styles.deleteBtn,
          {
            borderRadius: radii.pill,
            backgroundColor: pressed ? colors.dangerSoft : "transparent",
          },
        ]}
      >
        <Text style={[styles.deleteBtnText, { color: colors.danger }]}>
          Delete category
        </Text>
      </Pressable>
    </Reanimated.View>
  );
});

export const CategoryEditorSheet = memo(function CategoryEditorSheet({
  visible,
  editingCategory,
  initialDirection,
  initialName = "",
  lockDirection = false,
  affectedEntryCount = 0,
  affectedRuleCount = 0,
  onClose,
  onDismissed,
  onSubmit,
  onDelete,
}: CategoryEditorSheetProps) {
  const { colors, isDark, radii } = useTheme();

  const [selectedDirection, setSelectedDirection] =
    useState<CashflowDirection>(initialDirection);
  const [nameInput, setNameInput] = useState("");
  const [manualSelectedIcon, setManualSelectedIcon] =
    useState<CategoryIconKey | null>(null);
  const [sheetError, setSheetError] = useState<string | null>(null);

  const sheetScrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const prevVisibleRef = useRef(false);
  const prevSuggestedCountRef = useRef(0);

  useEffect(() => {
    const opening = visible && !prevVisibleRef.current;
    prevVisibleRef.current = visible;
    if (!opening) {
      return;
    }
    if (editingCategory) {
      setSelectedDirection(editingCategory.direction);
      setNameInput(editingCategory.name);
      setManualSelectedIcon(resolveCategoryIconKey(editingCategory.icon));
    } else {
      setSelectedDirection(initialDirection);
      setNameInput(initialName.trim());
      setManualSelectedIcon(null);
    }
    setSheetError(null);
    prevSuggestedCountRef.current = 0;
  }, [visible, editingCategory, initialDirection, initialName]);

  const chunkedGroups = useMemo<readonly ChunkedCategoryIconGroup[]>(
    () =>
      getGroupedCategoryIcons().map(({ group, icons }) => ({
        group,
        rows: chunkIntoRows(icons, ICON_GRID_COLUMNS),
      })),
    []
  );
  const deferredNameInput = useDeferredValue(nameInput);
  const suggestedIcons = useMemo(
    () => getSuggestedCategoryIcons(deferredNameInput, ICON_GRID_COLUMNS),
    [deferredNameInput]
  );
  const effectiveSelectedIcon: CategoryIconKey =
    manualSelectedIcon ?? suggestedIcons[0]?.key ?? DEFAULT_CATEGORY_ICON;
  const effectiveIconColor = getCategoryIconColor(effectiveSelectedIcon);
  const effectiveIconLabel =
    getCategoryIconOption(effectiveSelectedIcon)?.label ?? "Tag";

  useEffect(() => {
    const suggestionsJustAppeared =
      visible &&
      prevSuggestedCountRef.current === 0 &&
      suggestedIcons.length > 0;

    prevSuggestedCountRef.current = suggestedIcons.length;

    if (suggestionsJustAppeared) {
      sheetScrollRef.current?.scrollTo({ y: 0, animated: false });
    }
  }, [visible, suggestedIcons.length]);

  const handleClose = useCallback(() => {
    Keyboard.dismiss();
    onClose();
  }, [onClose]);

  const handleSelectIcon = useCallback((key: CategoryIconKey) => {
    setManualSelectedIcon(key);
  }, []);

  const handleDismissed = useCallback(() => {
    setSelectedDirection("debit");
    setNameInput("");
    setManualSelectedIcon(null);
    setSheetError(null);
    prevSuggestedCountRef.current = 0;
    onDismissed();
  }, [onDismissed]);

  const handleSave = useCallback(() => {
    Keyboard.dismiss();
    const error = onSubmit({
      editingCategoryId: editingCategory?.id ?? null,
      name: nameInput,
      direction: selectedDirection,
      color: getCategoryIconColor(effectiveSelectedIcon),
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
    effectiveSelectedIcon,
    onClose,
  ]);

  const showDirectionToggle = !lockDirection || editingCategory !== null;
  const headerSubtitle =
    editingCategory !== null
      ? formatCategoryUsageSubtitle(affectedEntryCount, affectedRuleCount)
      : !showDirectionToggle
        ? selectedDirection === "credit"
          ? "Income category"
          : "Expense category"
        : null;
  const directionFlipWarning =
    editingCategory !== null && selectedDirection !== editingCategory.direction
      ? formatDirectionFlipWarning(
          selectedDirection,
          affectedEntryCount,
          affectedRuleCount
        )
      : null;
  const canSave = nameInput.trim().length > 0;
  const cardShadow = isDark ? undefined : styles.lightCardShadow;

  return (
    <BottomSheetModal
      visible={visible}
      onClose={handleClose}
      onDismissed={handleDismissed}
      backdropAccessibilityLabel="Close category sheet"
      avoidKeyboard
      sheetStyle={[
        styles.sheetPanel,
        {
          backgroundColor: colors.canvas,
          borderTopWidth: isDark ? StyleSheet.hairlineWidth : 0,
          borderTopColor: colors.separator,
        },
      ]}
    >
      <View
        style={[
          styles.sheetHandle,
          {
            backgroundColor: colors.borderStrong,
            borderRadius: radii.pill,
          },
        ]}
      />

      <View style={styles.headerRow}>
        <View style={styles.headerSpacer} />
        <View style={styles.headerCenter}>
          <Text
            style={[styles.sheetTitle, { color: colors.text }]}
            numberOfLines={1}
          >
            {editingCategory ? "Edit category" : "New category"}
          </Text>
          {headerSubtitle ? (
            <Text
              style={[styles.sheetSubtitle, { color: colors.textSecondary }]}
              numberOfLines={1}
            >
              {headerSubtitle}
            </Text>
          ) : null}
        </View>
        <Pressable
          onPress={handleClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
          hitSlop={6}
          style={({ pressed }) => [
            styles.closeBtn,
            {
              backgroundColor: colors.card,
              borderColor: colors.cardBorderSoft,
              borderRadius: radii.pill,
              opacity: pressed ? 0.72 : 1,
            },
          ]}
        >
          <CloseIcon size={12} color={colors.textSecondary} />
        </Pressable>
      </View>

      {/* Identity Card */}
      <View
        style={[
          styles.identityCard,
          cardShadow,
          {
            backgroundColor: colors.card,
            borderColor: sheetError ? colors.danger : colors.cardBorderSoft,
          },
        ]}
      >
        <View style={styles.identityRow}>
          <CategoryBadge
            icon={effectiveSelectedIcon}
            color={effectiveIconColor}
            size={44}
          />
          <View
            style={[
              styles.inputTray,
              {
                backgroundColor: colors.surface,
                paddingRight: nameInput.length > 0 ? 8 : 14,
              },
            ]}
          >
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
              style={[styles.textInput, { color: colors.text }]}
            />
            {nameInput.length > 0 ? (
              <Pressable
                onPress={() => {
                  setNameInput("");
                  if (sheetError) {
                    setSheetError(null);
                  }
                }}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel="Clear category name"
                style={({ pressed }) => [
                  styles.clearInputBtn,
                  {
                    backgroundColor: colors.borderStrong,
                    borderRadius: radii.pill,
                    opacity: pressed ? 0.7 : 0.85,
                  },
                ]}
              >
                <CloseIcon size={10} color={colors.card} strokeWidth={2.2} />
              </Pressable>
            ) : null}
          </View>
        </View>

        {sheetError ? (
          <Text style={[styles.sheetError, { color: colors.danger }]}>
            {sheetError}
          </Text>
        ) : null}

        {showDirectionToggle ? (
          <View
            style={[
              styles.dirTrack,
              {
                backgroundColor: colors.surface,
                borderRadius: radii.pill,
              },
            ]}
          >
            {SHEET_DIRECTION_OPTIONS.map((opt) => {
              const active = selectedDirection === opt.value;
              return (
                <Pressable
                  key={opt.value}
                  onPress={() => {
                    setSelectedDirection(opt.value);
                    if (sheetError) {
                      setSheetError(null);
                    }
                  }}
                  accessibilityRole="tab"
                  accessibilityLabel={opt.label}
                  accessibilityState={{ selected: active }}
                  style={({ pressed }) => [
                    styles.dirPill,
                    {
                      borderRadius: radii.pill,
                      backgroundColor: active
                        ? colors.inkIsland
                        : "transparent",
                      borderWidth: active && isDark ? 1 : 0,
                      borderColor: colors.inkIslandBorder,
                      opacity: pressed ? 0.8 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.dirPillText,
                      {
                        color: active
                          ? colors.inkIslandText
                          : colors.textSecondary,
                        fontFamily: active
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
          </View>
        ) : null}

        {directionFlipWarning ? (
          <View
            style={[
              styles.directionWarningBox,
              {
                backgroundColor: colors.warningSoft,
                borderColor: colors.warningBorder,
              },
            ]}
          >
            <Text
              style={[styles.directionWarningText, { color: colors.warning }]}
            >
              {directionFlipWarning}
            </Text>
          </View>
        ) : null}
      </View>

      {/* Icon Picker Card */}
      <View
        style={[
          styles.iconCard,
          cardShadow,
          {
            backgroundColor: colors.card,
            borderColor: colors.cardBorderSoft,
          },
        ]}
      >
        <View
          style={[
            styles.iconCardHeader,
            { borderBottomColor: colors.separator },
          ]}
        >
          <Text style={[styles.iconCardTitle, { color: colors.text }]}>
            Icon
          </Text>
          <Text
            style={[styles.iconCardMeta, { color: colors.textSecondary }]}
            numberOfLines={1}
          >
            {effectiveIconLabel}
          </Text>
        </View>

        <ScrollView
          ref={sheetScrollRef}
          style={styles.sheetScroll}
          contentContainerStyle={styles.iconScrollContent}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          <SuggestedIconsSection
            suggestedIcons={suggestedIcons}
            selectedIcon={effectiveSelectedIcon}
            onSelect={handleSelectIcon}
          />
          <AllCategoryIconsGrid
            chunkedGroups={chunkedGroups}
            selectedIcon={effectiveSelectedIcon}
            onSelect={handleSelectIcon}
          />
        </ScrollView>
      </View>

      {/* Footer Actions */}
      <Pressable
        onPress={handleSave}
        disabled={!canSave}
        accessibilityRole="button"
        accessibilityLabel={editingCategory ? "Save changes" : "Create category"}
        accessibilityState={{ disabled: !canSave }}
        style={({ pressed }) => [
          styles.primaryBtn,
          {
            backgroundColor: colors.inkIsland,
            borderRadius: radii.pill,
            borderWidth: isDark ? 1 : 0,
            borderColor: colors.inkIslandBorder,
            opacity: !canSave ? 0.4 : pressed ? 0.82 : 1,
          },
        ]}
      >
        <Text
          style={[styles.primaryBtnText, { color: colors.inkIslandText }]}
        >
          {editingCategory ? "Save changes" : "Create category"}
        </Text>
      </Pressable>

      {editingCategory && onDelete ? (
        <CollapsibleDeleteAction
          category={editingCategory}
          onDelete={onDelete}
        />
      ) : null}
    </BottomSheetModal>
  );
});

const styles = StyleSheet.create({
  lightCardShadow: {
    boxShadow: "0px 1px 2px rgba(10, 10, 11, 0.03)",
  },
  sheetPanel: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderCurve: "continuous",
    paddingTop: 10,
    paddingHorizontal: 18,
  },
  sheetHandle: {
    alignSelf: "center",
    width: 36,
    height: 4,
    opacity: 0.65,
    marginBottom: 10,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 14,
  },
  headerSpacer: {
    width: 32,
    height: 32,
    flexShrink: 0,
  },
  headerCenter: {
    flex: 1,
    alignItems: "center",
    minWidth: 0,
  },
  sheetTitle: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 17,
    lineHeight: 22,
    letterSpacing: -0.3,
  },
  sheetSubtitle: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12.5,
    lineHeight: 16,
    marginTop: 2,
    fontVariant: ["tabular-nums"],
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  identityCard: {
    borderRadius: 24,
    borderWidth: 1,
    borderCurve: "continuous",
    padding: 14,
    marginBottom: 12,
    gap: 12,
  },
  identityRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  inputTray: {
    flex: 1,
    minHeight: 44,
    borderRadius: 14,
    borderCurve: "continuous",
    paddingLeft: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  textInput: {
    flex: 1,
    minHeight: 44,
    paddingVertical: 0,
    fontFamily: FONT_FAMILY.medium,
    fontSize: 15,
    lineHeight: 20,
    textAlignVertical: "center",
  },
  clearInputBtn: {
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  sheetError: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 12.5,
    lineHeight: 17,
    marginTop: -4,
  },
  dirTrack: {
    flexDirection: "row",
    alignItems: "center",
    padding: 3,
    gap: 3,
  },
  dirPill: {
    flex: 1,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
  },
  dirPillText: {
    fontSize: 13,
    lineHeight: 17,
  },
  directionWarningBox: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    borderCurve: "continuous",
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  directionWarningText: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 12,
    lineHeight: 17,
  },
  iconCard: {
    borderRadius: 24,
    borderWidth: 1,
    borderCurve: "continuous",
    overflow: "hidden",
    flexShrink: 1,
    marginBottom: 14,
  },
  iconCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  iconCardTitle: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 14.5,
    lineHeight: 20,
    letterSpacing: -0.15,
  },
  iconCardMeta: {
    flexShrink: 1,
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12.5,
    lineHeight: 16,
    textAlign: "right",
  },
  sheetScroll: {
    flexShrink: 1,
    maxHeight: 340,
  },
  iconScrollContent: {
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 16,
  },
  suggestedSection: {
    paddingBottom: 14,
    marginBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  suggestedGroupTitle: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 12.5,
    lineHeight: 17,
    marginBottom: 8,
    paddingHorizontal: 2,
  },
  iconGroupBlock: {
    marginBottom: 16,
  },
  iconGroupLast: {
    marginBottom: 0,
  },
  iconGroupTitle: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 12.5,
    lineHeight: 17,
    marginBottom: 8,
    paddingHorizontal: 2,
  },
  iconRowsStack: {
    gap: 8,
  },
  iconRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  iconSlot: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  iconCell: {
    width: 42,
    height: 42,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtn: {
    height: 48,
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 15,
    lineHeight: 20,
  },
  deleteBtn: {
    alignSelf: "center",
    height: 40,
    paddingHorizontal: 18,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 6,
  },
  deleteBtnText: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 14,
    lineHeight: 18,
  },
});
