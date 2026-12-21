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
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  BottomSheetModal,
  CategoryIcon,
  CloseIcon,
  PillButton,
  SectionLabel,
  SegmentedControl,
  type SegmentOption,
} from "@/components/ui";
import type { CategoryRecord } from "@/data/db/types";
import {
  DEFAULT_CATEGORY_ICON,
  getCategoryBadgePalette,
  getGroupedCategoryIcons,
  getSuggestedCategoryIcons,
  resolveCategoryIconKey,
  type CategoryIconKey,
  type CategoryIconOption,
  type GroupedCategoryIcons,
} from "@/features/categorization/categoryIcons";
import { formatDirectionFlipWarning } from "@/features/categorization/categorySuggestions";
import type { CashflowDirection } from "@/features/parser/types";
import { useAndroidKeyboardOverlap } from "@/hooks/useAndroidKeyboardOverlap";
import { FONT_FAMILY, useTheme } from "@/theme";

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

const SHEET_DIRECTION_OPTIONS: readonly SegmentOption<CashflowDirection>[] = [
  { value: "debit", label: "Expense" },
  { value: "credit", label: "Income" },
];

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
}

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
}: CategoryEditorSheetProps) {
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
      setNameInput(initialName.trim());
      setSelectedColor(COLOR_SWATCHES[0]);
      setManualSelectedIcon(null);
    }
    setSheetError(null);
    prevKeyboardVisibleRef.current = false;
    prevSuggestedCountRef.current = 0;
  }, [visible, editingCategory, initialDirection, initialName]);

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

  const showDirectionToggle = !lockDirection || editingCategory !== null;
  const directionFlipWarning =
    editingCategory !== null && selectedDirection !== editingCategory.direction
      ? formatDirectionFlipWarning(
          selectedDirection,
          affectedEntryCount,
          affectedRuleCount
        )
      : null;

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
        {!showDirectionToggle ? (
          <Text style={[styles.sheetSubtitle, { color: colors.textSecondary }]}>
            {selectedDirection === "credit"
              ? "Income category"
              : "Expense category"}
          </Text>
        ) : null}
      </View>

      {showDirectionToggle ? (
        <>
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
          {directionFlipWarning ? (
            <View
              style={[
                styles.directionWarningBox,
                {
                  backgroundColor: colors.warningSoft,
                  borderColor: colors.warningBorder,
                  borderRadius: radii.sm,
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
        </>
      ) : null}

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

const styles = StyleSheet.create({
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
  sheetSubtitle: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12.5,
    lineHeight: 17,
    marginTop: 2,
  },
  sheetDirectionSegment: {
    marginBottom: 12,
  },
  directionWarningBox: {
    borderWidth: StyleSheet.hairlineWidth,
    borderCurve: "continuous",
    paddingHorizontal: 11,
    paddingVertical: 8,
    marginBottom: 12,
  },
  directionWarningText: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 12,
    lineHeight: 17,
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
});
