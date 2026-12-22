import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  AccountLogo,
  BottomSheetModal,
  CategoryIcon,
  CloseIcon,
  PillButton,
  SectionLabel,
  StatusDot,
} from "@/components/ui";
import type { CategoryRecord } from "@/data/db/types";
import type { MonthBucket } from "@/features/analytics/summaryService";
import type {
  CategoryFilter,
  DirectionFilter,
} from "@/features/analytics/transactionFilter";
import { getContrastingIconColor } from "@/features/categorization/categoryIcons";
import { FONT_FAMILY, useTheme } from "@/theme";

export interface TransactionFilterDraft {
  account: string | null;
  category: CategoryFilter | null;
  month: string | null;
}

export interface TransactionFilterModalProps {
  visible: boolean;
  accounts: readonly string[];
  categories: readonly CategoryRecord[];
  months: readonly MonthBucket[];
  directionFilter: DirectionFilter;
  initialAccount: string | null;
  initialCategory: CategoryFilter | null;
  initialMonth: string | null;
  onApply: (next: TransactionFilterDraft) => void;
  onClose: () => void;
}

function isSameCategoryFilter(
  a: CategoryFilter | null,
  b: CategoryFilter
): boolean {
  if (!a || a.kind !== b.kind) {
    return false;
  }
  return a.kind === "uncategorized"
    ? true
    : b.kind === "id" && a.categoryId === b.categoryId;
}

export function TransactionFilterModal({
  visible,
  accounts,
  categories,
  months,
  directionFilter,
  initialAccount,
  initialCategory,
  initialMonth,
  onApply,
  onClose,
}: TransactionFilterModalProps) {
  const { colors, isDark, radii } = useTheme();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();

  const [draftAccount, setDraftAccount] = useState<string | null>(
    initialAccount
  );
  const [draftCategory, setDraftCategory] = useState<CategoryFilter | null>(
    initialCategory
  );
  const [draftMonth, setDraftMonth] = useState<string | null>(initialMonth);

  useEffect(() => {
    if (visible) {
      setDraftAccount(initialAccount);
      setDraftCategory(initialCategory);
      setDraftMonth(initialMonth);
    }
  }, [visible, initialAccount, initialCategory, initialMonth]);

  const debitCategories = useMemo(
    () => categories.filter((c) => c.direction === "debit"),
    [categories]
  );
  const creditCategories = useMemo(
    () => categories.filter((c) => c.direction === "credit"),
    [categories]
  );

  const handleClose = useCallback(() => {
    Keyboard.dismiss();
    onClose();
  }, [onClose]);

  const handleClearAll = useCallback(() => {
    setDraftAccount(null);
    setDraftCategory(null);
    setDraftMonth(null);
  }, []);

  const handleApply = useCallback(() => {
    Keyboard.dismiss();
    onApply({
      account: draftAccount,
      category: draftCategory,
      month: draftMonth,
    });
    onClose();
  }, [draftAccount, draftCategory, draftMonth, onApply, onClose]);

  const hasAnyDraft = Boolean(draftAccount || draftCategory || draftMonth);
  const scrollMaxHeight = Math.round(windowHeight * 0.58);
  const showCategorySection = directionFilter !== "transfer";
  const showDebitGroup =
    directionFilter === "debit" ||
    (directionFilter === "all" && debitCategories.length > 0);
  const showCreditGroup =
    directionFilter === "credit" ||
    (directionFilter === "all" && creditCategories.length > 0);
  const showDirectionSublabels =
    directionFilter === "all" &&
    debitCategories.length > 0 &&
    creditCategories.length > 0;

  const renderCategoryChip = (cat: CategoryRecord) => {
    const target: CategoryFilter = { kind: "id", categoryId: cat.id };
    const selected = isSameCategoryFilter(draftCategory, target);
    return (
      <PillButton
        key={cat.id}
        label={cat.name}
        variant={selected ? "primary" : "secondary"}
        size="sm"
        leading={
          <CategoryIcon
            name={cat.icon}
            size={15}
            color={
              selected
                ? colors.bg
                : getContrastingIconColor(cat.color, isDark, colors.text)
            }
          />
        }
        onPress={() =>
          setDraftCategory((prev) =>
            isSameCategoryFilter(prev, target) ? null : target
          )
        }
      />
    );
  };

  return (
    <BottomSheetModal
      visible={visible}
      onClose={handleClose}
      backdropAccessibilityLabel="Close filter sheet"
      sheetStyle={[
        styles.sheetPanel,
        {
          backgroundColor: colors.card,
          borderTopLeftRadius: radii.sheet,
          borderTopRightRadius: radii.sheet,
          borderTopColor: colors.separator,
          paddingBottom: Math.max(insets.bottom, 22),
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
        <Text style={[styles.sheetTitle, { color: colors.text }]}>
          Filter Transactions
        </Text>
        <Text style={[styles.sheetSubtitle, { color: colors.textSecondary }]}>
          Narrow by account, category, or month
        </Text>
      </View>

      <ScrollView
        style={{ maxHeight: scrollMaxHeight }}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {accounts.length > 0 ? (
          <View style={styles.sectionBlock}>
            <SectionLabel tight>Account</SectionLabel>
            <View style={styles.chipWrap}>
              {accounts.map((acc) => {
                const selected =
                  draftAccount !== null &&
                  draftAccount.toLowerCase() === acc.toLowerCase();
                return (
                  <PillButton
                    key={acc}
                    label={acc}
                    variant={selected ? "primary" : "secondary"}
                    size="sm"
                    leading={
                      <AccountLogo
                        name={acc}
                        size={16}
                        shape="circle"
                        selected={selected}
                      />
                    }
                    onPress={() =>
                      setDraftAccount((prev) =>
                        prev !== null &&
                        prev.toLowerCase() === acc.toLowerCase()
                          ? null
                          : acc
                      )
                    }
                  />
                );
              })}
            </View>
          </View>
        ) : null}

        {showCategorySection ? (
          <View style={styles.sectionBlock}>
            <SectionLabel tight={accounts.length === 0}>Category</SectionLabel>
            <View style={styles.chipWrap}>
              <PillButton
                label="Uncategorized"
                variant={
                  draftCategory?.kind === "uncategorized"
                    ? "primary"
                    : "secondary"
                }
                size="sm"
                leading={
                  draftCategory?.kind === "uncategorized" ? undefined : (
                    <StatusDot size={6.5} tone="warning" />
                  )
                }
                onPress={() =>
                  setDraftCategory((prev) =>
                    prev?.kind === "uncategorized"
                      ? null
                      : { kind: "uncategorized" }
                  )
                }
              />
              {!showDirectionSublabels &&
                showDebitGroup &&
                debitCategories.map(renderCategoryChip)}
              {!showDirectionSublabels &&
                showCreditGroup &&
                creditCategories.map(renderCategoryChip)}
            </View>

            {showDirectionSublabels ? (
              <>
                <Text
                  style={[styles.groupLabel, { color: colors.textTertiary }]}
                >
                  Expense
                </Text>
                <View style={styles.chipWrap}>
                  {debitCategories.map(renderCategoryChip)}
                </View>

                <Text
                  style={[styles.groupLabel, { color: colors.textTertiary }]}
                >
                  Income
                </Text>
                <View style={styles.chipWrap}>
                  {creditCategories.map(renderCategoryChip)}
                </View>
              </>
            ) : null}
          </View>
        ) : null}

        {months.length > 0 ? (
          <View style={styles.sectionBlock}>
            <SectionLabel
              tight={accounts.length === 0 && !showCategorySection}
            >
              Month
            </SectionLabel>
            <View style={styles.chipWrap}>
              {months.map((m) => {
                const selected = draftMonth === m.key;
                return (
                  <PillButton
                    key={m.key}
                    label={m.label}
                    variant={selected ? "primary" : "secondary"}
                    size="sm"
                    onPress={() =>
                      setDraftMonth((prev) => (prev === m.key ? null : m.key))
                    }
                  />
                );
              })}
            </View>
          </View>
        ) : null}
      </ScrollView>

      <View
        style={[
          styles.footerRow,
          { borderTopColor: colors.separator },
        ]}
      >
        <View style={styles.clearBtnWrap}>
          <PillButton
            label="Clear All"
            variant="secondary"
            size="md"
            fullWidth
            disabled={!hasAnyDraft}
            onPress={handleClearAll}
          />
        </View>
        <View style={styles.applyBtnWrap}>
          <PillButton
            label="Apply Filters"
            variant="primary"
            size="md"
            fullWidth
            onPress={handleApply}
          />
        </View>
      </View>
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
  scrollContent: {
    paddingBottom: 12,
  },
  sectionBlock: {
    marginBottom: 6,
  },
  groupLabel: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 11.5,
    lineHeight: 16,
    marginTop: 10,
    marginBottom: 6,
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7,
  },
  footerRow: {
    flexDirection: "row",
    gap: 10,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  clearBtnWrap: {
    flex: 1,
  },
  applyBtnWrap: {
    flex: 1.6,
  },
});
