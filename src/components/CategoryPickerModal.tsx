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
  CategoryBadge,
  CategoryIcon,
  CloseIcon,
  PillButton,
  PlusIcon,
  SearchIcon,
} from "@/components/ui";
import type { CategoryRecord } from "@/data/db/types";
import { getContrastingIconColor } from "@/features/categorization/categoryIcons";
import {
  filterCategoriesByQuery,
  getSuggestedCategoriesForMerchant,
  rankCategoriesForMerchant,
} from "@/features/categorization/categorySuggestions";
import type { CashflowDirection } from "@/features/parser/types";
import { useAndroidKeyboardOverlap } from "@/hooks/useAndroidKeyboardOverlap";
import { FONT_FAMILY, useTheme } from "@/theme";

export interface CategoryPickerModalProps {
  visible: boolean;
  title?: string;
  subtitle?: string | null;
  direction: CashflowDirection;
  categories: readonly CategoryRecord[];
  selectedCategoryId?: number | null;
  merchantName?: string | null;
  usageByCategoryId?: ReadonlyMap<number, number>;
  allowUncategorized?: boolean;
  onSelect: (categoryId: number | null) => void;
  onRequestCreate?: (initialName: string) => void;
  onClose: () => void;
  onDismissed?: () => void;
}

type GridItem =
  | { kind: "uncategorized"; key: string }
  | { kind: "category"; key: string; category: CategoryRecord }
  | { kind: "create"; key: string };

const GRID_COLUMNS = 3;

function chunkIntoRows<T>(items: readonly T[], size: number): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    rows.push(items.slice(i, i + size));
  }
  return rows;
}

const CategoryGridTile = memo(function CategoryGridTile({
  category,
  selected,
  onPress,
}: {
  category: CategoryRecord;
  selected: boolean;
  onPress: (categoryId: number) => void;
}) {
  const { colors, radii } = useTheme();
  const handlePress = useCallback(() => {
    onPress(category.id);
  }, [onPress, category.id]);

  return (
    <Pressable
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={category.name}
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.gridTile,
        {
          borderRadius: radii.md,
          borderColor: selected ? colors.text : colors.separator,
          borderWidth: selected ? 1.5 : StyleSheet.hairlineWidth,
          backgroundColor: selected
            ? colors.surface
            : pressed
              ? colors.surface
              : colors.card,
        },
      ]}
    >
      <CategoryBadge icon={category.icon} color={category.color} size={36} />
      <Text
        style={[
          styles.gridTileLabel,
          {
            color: colors.text,
            fontFamily: selected ? FONT_FAMILY.semiBold : FONT_FAMILY.medium,
          },
        ]}
        numberOfLines={1}
      >
        {category.name}
      </Text>
    </Pressable>
  );
});

const SuggestedCategoryChip = memo(function SuggestedCategoryChip({
  category,
  selected,
  onPress,
}: {
  category: CategoryRecord;
  selected: boolean;
  onPress: (categoryId: number) => void;
}) {
  const { colors, isDark } = useTheme();
  const handlePress = useCallback(() => {
    onPress(category.id);
  }, [onPress, category.id]);

  return (
    <PillButton
      label={category.name}
      variant={selected ? "primary" : "secondary"}
      size="sm"
      leading={
        <CategoryIcon
          name={category.icon}
          size={15}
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

export function CategoryPickerModal({
  visible,
  title = "Choose Category",
  subtitle = null,
  direction,
  categories,
  selectedCategoryId = null,
  merchantName = null,
  usageByCategoryId,
  allowUncategorized = false,
  onSelect,
  onRequestCreate,
  onClose,
  onDismissed,
}: CategoryPickerModalProps) {
  const { colors, radii } = useTheme();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const backdropRef = useRef<ComponentRef<typeof View>>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [backdropHeight, setBackdropHeight] = useState(0);
  const [keepActive, setKeepActive] = useState(visible);
  const isActive = visible || keepActive;

  const {
    overlap: keyboardOverlap,
    keyboardVisible,
    onLayout: handleKeyboardLayout,
  } = useAndroidKeyboardOverlap(backdropRef, isActive);

  useEffect(() => {
    if (visible) {
      setKeepActive(true);
      setSearchQuery("");
    }
  }, [visible]);

  const handleDismissed = useCallback(() => {
    setKeepActive(false);
    setBackdropHeight(0);
    setSearchQuery("");
    onDismissed?.();
  }, [onDismissed]);

  const handleClose = useCallback(() => {
    Keyboard.dismiss();
    onClose();
  }, [onClose]);

  const handleSelectCategory = useCallback(
    (categoryId: number) => {
      Keyboard.dismiss();
      onSelect(categoryId);
    },
    [onSelect]
  );

  const handleSelectUncategorized = useCallback(() => {
    Keyboard.dismiss();
    onSelect(null);
  }, [onSelect]);

  const handleRequestCreate = useCallback(
    (initialName: string) => {
      Keyboard.dismiss();
      onRequestCreate?.(initialName);
    },
    [onRequestCreate]
  );

  const deferredQuery = useDeferredValue(searchQuery);
  const trimmedQuery = deferredQuery.trim();
  const showSearch = categories.length > 8 || searchQuery.length > 0;

  const rankedCategories = useMemo(() => {
    if (!isActive) {
      return [];
    }
    return rankCategoriesForMerchant({
      categories,
      merchantName,
      usageByCategoryId,
    });
  }, [isActive, categories, merchantName, usageByCategoryId]);

  const suggestedCategories = useMemo(() => {
    if (!isActive || trimmedQuery.length > 0) {
      return [];
    }
    return getSuggestedCategoriesForMerchant({
      categories,
      merchantName,
      usageByCategoryId,
      limit: 2,
    });
  }, [isActive, trimmedQuery, categories, merchantName, usageByCategoryId]);

  const visibleCategories = useMemo(() => {
    if (!isActive) {
      return [];
    }
    return filterCategoriesByQuery(
      rankedCategories.map((entry) => entry.category),
      deferredQuery
    );
  }, [isActive, rankedCategories, deferredQuery]);

  const gridRows = useMemo(() => {
    if (!isActive) {
      return [];
    }
    const items: GridItem[] = [];
    if (allowUncategorized && !trimmedQuery) {
      items.push({ kind: "uncategorized", key: "uncategorized" });
    }
    for (const category of visibleCategories) {
      items.push({ kind: "category", key: `cat-${category.id}`, category });
    }
    if (onRequestCreate && (visibleCategories.length > 0 || !trimmedQuery)) {
      items.push({ kind: "create", key: "create" });
    }
    return chunkIntoRows(items, GRID_COLUMNS);
  }, [
    isActive,
    allowUncategorized,
    trimmedQuery,
    visibleCategories,
    onRequestCreate,
  ]);

  const effectiveAndroidKeyboardInset =
    Platform.OS === "android" ? keyboardOverlap : 0;
  const availableViewport =
    backdropHeight > 0 ? backdropHeight : windowHeight;
  const topGuard =
    Platform.OS === "ios"
      ? Math.max(insets.top, 20)
      : Math.max(insets.top, 16);
  const sheetMaxHeight = Math.max(280, availableViewport - topGuard);
  const sheetBottomPadding = keyboardVisible
    ? effectiveAndroidKeyboardInset + 14
    : Math.max(insets.bottom, 22);
  const scrollMaxHeight = keyboardVisible
    ? Math.max(160, Math.round((availableViewport - effectiveAndroidKeyboardInset) * 0.5))
    : Math.round(availableViewport * 0.56);

  const directionWord = direction === "credit" ? "income" : "expense";

  return (
    <BottomSheetModal
      visible={visible}
      onClose={handleClose}
      onDismissed={handleDismissed}
      backdropAccessibilityLabel="Close category picker"
      backdropRef={backdropRef}
      onBackdropLayout={(e) => {
        setBackdropHeight(e.nativeEvent.layout.height);
        handleKeyboardLayout();
      }}
      avoidKeyboardOnIos
      sheetStyle={[
        styles.sheetPanel,
        {
          backgroundColor: colors.card,
          borderTopLeftRadius: radii.sheet,
          borderTopRightRadius: radii.sheet,
          borderTopColor: colors.separator,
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
          onPress={handleClose}
          accessibilityRole="button"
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
        <Text style={[styles.sheetTitle, { color: colors.text }]}>{title}</Text>
        {subtitle ? (
          <Text
            style={[styles.sheetSubtitle, { color: colors.textSecondary }]}
            numberOfLines={1}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>

      {showSearch ? (
        <View
          style={[
            styles.searchBox,
            {
              backgroundColor: colors.surface,
              borderColor: colors.separator,
              borderRadius: radii.sm,
            },
          ]}
        >
          <SearchIcon size={15} color={colors.textTertiary} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search categories..."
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
              <CloseIcon size={13} color={colors.textSecondary} />
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <ScrollView
        style={[styles.sheetScroll, { maxHeight: scrollMaxHeight }]}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
      >
        {suggestedCategories.length > 0 ? (
          <View style={styles.suggestedSection}>
            <Text style={[styles.suggestedLabel, { color: colors.accent }]}>
              Suggested
            </Text>
            <View style={styles.suggestedRow}>
              {suggestedCategories.map((cat) => (
                <SuggestedCategoryChip
                  key={`sug-${cat.id}`}
                  category={cat}
                  selected={selectedCategoryId === cat.id}
                  onPress={handleSelectCategory}
                />
              ))}
            </View>
          </View>
        ) : null}

        {categories.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
              No {directionWord} categories yet.
            </Text>
            {onRequestCreate ? (
              <PillButton
                label="+ New Category"
                variant="primary"
                size="md"
                onPress={() => handleRequestCreate("")}
              />
            ) : null}
          </View>
        ) : trimmedQuery && visibleCategories.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
              No category matches &ldquo;{trimmedQuery}&rdquo;.
            </Text>
            {onRequestCreate ? (
              <PillButton
                label={`+ Create "${trimmedQuery}"`}
                variant="primary"
                size="md"
                onPress={() => handleRequestCreate(trimmedQuery)}
              />
            ) : null}
          </View>
        ) : (
          <View style={styles.gridContainer}>
            {gridRows.map((row, rowIdx) => {
              const missing = GRID_COLUMNS - row.length;
              return (
                <View key={`row-${rowIdx}`} style={styles.gridRow}>
                  {row.map((item) => {
                    if (item.kind === "uncategorized") {
                      const selected = selectedCategoryId === null;
                      return (
                        <Pressable
                          key={item.key}
                          onPress={handleSelectUncategorized}
                          accessibilityRole="button"
                          accessibilityLabel="Uncategorized"
                          accessibilityState={{ selected }}
                          style={({ pressed }) => [
                            styles.gridTile,
                            {
                              borderRadius: radii.md,
                              borderColor: selected
                                ? colors.text
                                : colors.separator,
                              borderWidth: selected
                                ? 1.5
                                : StyleSheet.hairlineWidth,
                              backgroundColor: selected
                                ? colors.surface
                                : pressed
                                  ? colors.surface
                                  : colors.card,
                            },
                          ]}
                        >
                          <CategoryBadge
                            icon={null}
                            size={36}
                            uncategorized
                          />
                          <Text
                            style={[
                              styles.gridTileLabel,
                              {
                                color: colors.text,
                                fontFamily: selected
                                  ? FONT_FAMILY.semiBold
                                  : FONT_FAMILY.medium,
                              },
                            ]}
                            numberOfLines={1}
                          >
                            None
                          </Text>
                        </Pressable>
                      );
                    }

                    if (item.kind === "create") {
                      return (
                        <Pressable
                          key={item.key}
                          onPress={() => handleRequestCreate(trimmedQuery)}
                          accessibilityRole="button"
                          accessibilityLabel="Create new category"
                          style={({ pressed }) => [
                            styles.gridTile,
                            styles.createTile,
                            {
                              borderRadius: radii.md,
                              borderColor: colors.borderStrong,
                              backgroundColor: pressed
                                ? colors.surface
                                : "transparent",
                            },
                          ]}
                        >
                          <View
                            style={[
                              styles.createBadge,
                              {
                                backgroundColor: colors.surface,
                                borderColor: colors.borderStrong,
                                borderRadius: radii.pill,
                              },
                            ]}
                          >
                            <PlusIcon
                              size={16}
                              color={colors.textSecondary}
                              strokeWidth={2}
                            />
                          </View>
                          <Text
                            style={[
                              styles.gridTileLabel,
                              {
                                color: colors.textSecondary,
                                fontFamily: FONT_FAMILY.semiBold,
                              },
                            ]}
                            numberOfLines={1}
                          >
                            + New
                          </Text>
                        </Pressable>
                      );
                    }

                    return (
                      <CategoryGridTile
                        key={item.key}
                        category={item.category}
                        selected={selectedCategoryId === item.category.id}
                        onPress={handleSelectCategory}
                      />
                    );
                  })}
                  {missing > 0
                    ? Array.from({ length: missing }).map((_, sIdx) => (
                        <View
                          key={`spacer-${rowIdx}-${sIdx}`}
                          style={styles.gridSpacer}
                        />
                      ))
                    : null}
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  sheetPanel: {
    paddingTop: 10,
    paddingHorizontal: 18,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  sheetTop: {
    position: "relative",
    alignItems: "center",
    marginBottom: 12,
    paddingHorizontal: 38,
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
    fontSize: 17,
    lineHeight: 22,
    marginTop: 2,
    textAlign: "center",
  },
  sheetSubtitle: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
    textAlign: "center",
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: 42,
    borderWidth: StyleSheet.hairlineWidth,
    borderCurve: "continuous",
    paddingHorizontal: 12,
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    height: 40,
    fontFamily: FONT_FAMILY.regular,
    fontSize: 14,
    lineHeight: 20,
    paddingVertical: 0,
    textAlignVertical: "center",
  },
  sheetScroll: {
    flexShrink: 1,
  },
  scrollContent: {
    paddingBottom: 6,
  },
  suggestedSection: {
    marginBottom: 12,
  },
  suggestedLabel: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 11,
    lineHeight: 15,
    letterSpacing: 0.4,
    textTransform: "uppercase",
    marginBottom: 6,
  },
  suggestedRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7,
  },
  gridContainer: {
    gap: 8,
  },
  gridRow: {
    flexDirection: "row",
    gap: 8,
  },
  gridTile: {
    flex: 1,
    minWidth: 0,
    minHeight: 78,
    paddingVertical: 11,
    paddingHorizontal: 6,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  createTile: {
    borderWidth: 1,
    borderStyle: "dashed",
  },
  createBadge: {
    width: 36,
    height: 36,
    borderWidth: 1,
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
  },
  gridTileLabel: {
    fontSize: 11.5,
    lineHeight: 15,
    textAlign: "center",
    maxWidth: "100%",
  },
  gridSpacer: {
    flex: 1,
  },
  emptyBox: {
    paddingVertical: 20,
    alignItems: "center",
    gap: 12,
  },
  emptyText: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13.5,
    lineHeight: 19,
    textAlign: "center",
  },
});
