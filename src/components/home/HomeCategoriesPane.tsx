import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import {
  CategoryBadge,
  ChevronIcon,
  CloseIcon,
  PlusIcon,
} from "@/components/ui";
import type { CategoryRecord } from "@/data/db/types";
import type {
  LearnedRecipientSummary,
  UncategorizedRecipientSummary,
} from "@/data/repositories/recipientRepository";
import { formatCategoryUsageSubtitle } from "@/features/categorization/categorySuggestions";
import type { CashflowDirection } from "@/features/parser/types";
import { FONT_FAMILY, useTheme } from "@/theme";
import {
  formatMaskedCurrency,
  formatTrimmedCurrency,
} from "@/utils/formatters";

export interface HomeCategoriesPaneProps {
  uncategorizedRecipients: readonly UncategorizedRecipientSummary[];
  learnedRecipients: readonly LearnedRecipientSummary[];
  debitCategories: readonly CategoryRecord[];
  creditCategories: readonly CategoryRecord[];
  debitUsageMap: ReadonlyMap<number, number>;
  creditUsageMap: ReadonlyMap<number, number>;
  ruleCountByCategoryId: ReadonlyMap<number, number>;
  selectedDirection: CashflowDirection;
  onSelectDirection: (direction: CashflowDirection) => void;
  pendingRecipientCount: number;
  hideAmounts: boolean;
  autoCatExpandSignal?: number;
  onChooseRecipientCategory: (item: UncategorizedRecipientSummary) => void;
  onCreateCategory: (direction: CashflowDirection) => void;
  onEditCategory: (category: CategoryRecord) => void;
  onEditLearnedRule: (rule: LearnedRecipientSummary) => void;
  onRemoveLearnedRule: (rule: LearnedRecipientSummary) => void;
}

const DIRECTION_OPTIONS: readonly {
  key: CashflowDirection;
  label: string;
}[] = [
  { key: "debit", label: "Expense" },
  { key: "credit", label: "Income" },
];

export function HomeCategoriesPane({
  uncategorizedRecipients,
  learnedRecipients,
  debitCategories,
  creditCategories,
  debitUsageMap,
  creditUsageMap,
  ruleCountByCategoryId,
  selectedDirection,
  onSelectDirection,
  pendingRecipientCount,
  hideAmounts,
  autoCatExpandSignal = 0,
  onChooseRecipientCategory,
  onCreateCategory,
  onEditCategory,
  onEditLearnedRule,
  onRemoveLearnedRule,
}: HomeCategoriesPaneProps) {
  const { colors, isDark, radii } = useTheme();
  const [autoCatExpanded, setAutoCatExpanded] = useState(
    () => autoCatExpandSignal > 0 && uncategorizedRecipients.length === 0
  );

  useEffect(() => {
    if (autoCatExpandSignal > 0 && uncategorizedRecipients.length === 0) {
      setAutoCatExpanded(true);
    }
  }, [autoCatExpandSignal, uncategorizedRecipients.length]);

  const activeCategories =
    selectedDirection === "credit" ? creditCategories : debitCategories;
  const activeUsageMap =
    selectedDirection === "credit" ? creditUsageMap : debitUsageMap;
  const cardShadow = isDark ? undefined : styles.lightCardShadow;

  return (
    <View>
      {/* Needs Category Card (hidden when caught up) */}
      {uncategorizedRecipients.length > 0 ? (
        <View
          style={[
            styles.card,
            cardShadow,
            {
              backgroundColor: colors.card,
              borderColor: colors.cardBorderSoft,
            },
          ]}
        >
          <View style={styles.cardHead}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>
              Needs category
            </Text>
            <Text style={[styles.cardMeta, { color: colors.textSecondary }]}>
              {`${pendingRecipientCount} pending`}
            </Text>
          </View>

          {uncategorizedRecipients.map((item, idx) => {
            const directionLabel =
              item.direction === "credit" ? "Income" : "Expense";
            const amountFormatted = formatTrimmedCurrency(item.totalAmountMinor);
            return (
              <View
                key={`${item.id}:${item.direction}`}
                style={[
                  styles.row,
                  idx > 0 && {
                    borderTopWidth: StyleSheet.hairlineWidth,
                    borderTopColor: colors.separator,
                  },
                  idx === 0 && styles.rowFirst,
                  idx === uncategorizedRecipients.length - 1 && styles.rowLast,
                ]}
              >
                <View style={styles.rowText}>
                  <Text
                    style={[styles.rowTitle, { color: colors.text }]}
                    numberOfLines={1}
                  >
                    {item.displayName}
                  </Text>
                  <Text
                    style={[styles.rowSub, { color: colors.textSecondary }]}
                    numberOfLines={1}
                  >
                    {`${directionLabel} · ${formatMaskedCurrency(
                      amountFormatted,
                      hideAmounts
                    )}`}
                  </Text>
                </View>
                <Pressable
                  onPress={() => onChooseRecipientCategory(item)}
                  accessibilityRole="button"
                  accessibilityLabel={`Choose category for ${item.displayName}`}
                  style={({ pressed }) => [
                    styles.chooseBtn,
                    {
                      backgroundColor: colors.inkIsland,
                      borderRadius: radii.pill,
                      borderWidth: isDark ? 1 : 0,
                      borderColor: colors.inkIslandBorder,
                      opacity: pressed ? 0.8 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.chooseBtnText,
                      { color: colors.inkIslandText },
                    ]}
                  >
                    Choose
                  </Text>
                </Pressable>
              </View>
            );
          })}
        </View>
      ) : null}

      {/* Categories Card */}
      <View
        style={[
          styles.card,
          cardShadow,
          {
            backgroundColor: colors.card,
            borderColor: colors.cardBorderSoft,
          },
        ]}
      >
        <View style={styles.catCardHead}>
          <View
            style={[
              styles.dirToggle,
              {
                backgroundColor: colors.surface,
                borderRadius: radii.pill,
              },
            ]}
          >
            {DIRECTION_OPTIONS.map((opt) => {
              const active = selectedDirection === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  onPress={() => onSelectDirection(opt.key)}
                  accessibilityRole="tab"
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
                      opacity: pressed ? 0.78 : 1,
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

          <Pressable
            onPress={() => onCreateCategory(selectedDirection)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="New category"
            style={({ pressed }) => [
              styles.addBtn,
              {
                backgroundColor: colors.surface,
                borderRadius: radii.pill,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <PlusIcon size={13} color={colors.text} strokeWidth={2.2} />
            <Text style={[styles.addBtnText, { color: colors.text }]}>Add</Text>
          </Pressable>
        </View>

        {activeCategories.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
              {`No ${
                selectedDirection === "credit" ? "income" : "expense"
              } categories yet.`}
            </Text>
            <Pressable
              onPress={() => onCreateCategory(selectedDirection)}
              accessibilityRole="button"
              accessibilityLabel="New Category"
              style={({ pressed }) => [
                styles.emptyCta,
                {
                  backgroundColor: colors.inkIsland,
                  borderRadius: radii.pill,
                  borderWidth: isDark ? 1 : 0,
                  borderColor: colors.inkIslandBorder,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              <Text
                style={[
                  styles.emptyCtaText,
                  { color: colors.inkIslandText },
                ]}
              >
                New Category
              </Text>
            </Pressable>
          </View>
        ) : (
          activeCategories.map((cat, idx) => {
            const entryCount = activeUsageMap.get(cat.id) ?? 0;
            const ruleCount = ruleCountByCategoryId.get(cat.id) ?? 0;
            const usageSubtitle = formatCategoryUsageSubtitle(
              entryCount,
              ruleCount
            );
            const isUnused = entryCount === 0 && ruleCount === 0;

            return (
              <Pressable
                key={cat.id}
                onPress={() => onEditCategory(cat)}
                accessibilityRole="button"
                accessibilityLabel={`Edit ${cat.name}, ${usageSubtitle}`}
                style={({ pressed }) => [
                  styles.row,
                  idx > 0 && {
                    borderTopWidth: StyleSheet.hairlineWidth,
                    borderTopColor: colors.separator,
                  },
                  idx === 0 && styles.rowFirst,
                  idx === activeCategories.length - 1 && styles.rowLast,
                  pressed && { opacity: 0.72 },
                ]}
              >
                <View style={styles.rowMain}>
                  <CategoryBadge icon={cat.icon} color={cat.color} size={34} />
                  <View style={styles.rowText}>
                    <Text
                      style={[styles.rowTitle, { color: colors.text }]}
                      numberOfLines={1}
                    >
                      {cat.name}
                    </Text>
                    <Text
                      style={[
                        styles.rowSub,
                        {
                          color: isUnused
                            ? colors.textTertiary
                            : colors.textSecondary,
                        },
                      ]}
                      numberOfLines={1}
                    >
                      {usageSubtitle}
                    </Text>
                  </View>
                </View>
                <ChevronIcon
                  size={13}
                  color={colors.textTertiary}
                  direction="right"
                />
              </Pressable>
            );
          })
        )}
      </View>

      {/* Collapsible Auto-Categorized Card (hidden when empty) */}
      {learnedRecipients.length > 0 ? (
        <View
          style={[
            styles.card,
            cardShadow,
            !autoCatExpanded && styles.collapsedCard,
            {
              backgroundColor: colors.card,
              borderColor: colors.cardBorderSoft,
            },
          ]}
        >
          <Pressable
            onPress={() => setAutoCatExpanded((prev) => !prev)}
            accessibilityRole="button"
            accessibilityState={{ expanded: autoCatExpanded }}
            accessibilityLabel={`Auto-categorized, ${learnedRecipients.length}`}
            style={({ pressed }) => [
              styles.collapsibleHead,
              autoCatExpanded && styles.collapsibleHeadOpen,
              pressed && { opacity: 0.72 },
            ]}
          >
            <Text style={[styles.cardTitle, { color: colors.text }]}>
              Auto-categorized
            </Text>
            <View style={styles.collapsibleRight}>
              <Text style={[styles.cardMeta, { color: colors.textSecondary }]}>
                {`${learnedRecipients.length}`}
              </Text>
              <View
                style={
                  autoCatExpanded
                    ? { transform: [{ rotate: "180deg" }] }
                    : undefined
                }
              >
                <ChevronIcon
                  size={13}
                  color={colors.textSecondary}
                  direction="down"
                />
              </View>
            </View>
          </Pressable>

          {autoCatExpanded
            ? learnedRecipients.map((rule, idx) => (
                <View
                  key={`learned-${rule.id}-${rule.direction}`}
                  style={[
                    styles.row,
                    {
                      borderTopWidth: StyleSheet.hairlineWidth,
                      borderTopColor: colors.separator,
                    },
                    idx === learnedRecipients.length - 1 && styles.rowLast,
                  ]}
                >
                  <Pressable
                    onPress={() => onEditLearnedRule(rule)}
                    accessibilityRole="button"
                    accessibilityLabel={`Change category for ${rule.displayName}, currently ${rule.categoryName}`}
                    style={({ pressed }) => [
                      styles.rowMain,
                      pressed && { opacity: 0.72 },
                    ]}
                  >
                    <CategoryBadge
                      icon={rule.categoryIcon}
                      color={rule.categoryColor ?? colors.accentGreen}
                      size={32}
                    />
                    <View style={styles.rowText}>
                      <Text
                        style={[styles.rowTitle, { color: colors.text }]}
                        numberOfLines={1}
                      >
                        {rule.displayName}
                      </Text>
                      <Text
                        style={[styles.rowSub, { color: colors.textSecondary }]}
                        numberOfLines={1}
                      >
                        {`${rule.categoryName} · ${
                          rule.direction === "credit" ? "Income" : "Expense"
                        }`}
                      </Text>
                    </View>
                  </Pressable>

                  <Pressable
                    onPress={() => onRemoveLearnedRule(rule)}
                    hitSlop={6}
                    accessibilityRole="button"
                    accessibilityLabel={`Remove auto-categorization for ${rule.displayName}`}
                    style={({ pressed }) => [
                      styles.removeRuleBtn,
                      {
                        borderRadius: radii.pill,
                        backgroundColor: pressed
                          ? colors.surface
                          : "transparent",
                      },
                    ]}
                  >
                    <CloseIcon size={12} color={colors.textTertiary} />
                  </Pressable>
                </View>
              ))
            : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  lightCardShadow: {
    boxShadow: "0px 1px 2px rgba(10, 10, 11, 0.03)",
  },
  card: {
    borderRadius: 24,
    borderWidth: 1,
    borderCurve: "continuous",
    paddingTop: 18,
    paddingHorizontal: 18,
    paddingBottom: 10,
    marginBottom: 12,
  },
  collapsedCard: {
    paddingTop: 16,
    paddingBottom: 16,
  },
  cardHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    minHeight: 24,
    marginBottom: 8,
  },
  cardTitle: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 15.5,
    lineHeight: 20,
    letterSpacing: -0.2,
  },
  cardMeta: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12.5,
    lineHeight: 16,
    fontVariant: ["tabular-nums"],
  },
  collapsibleHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    minHeight: 24,
  },
  collapsibleHeadOpen: {
    marginBottom: 10,
  },
  collapsibleRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  catCardHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 10,
  },
  dirToggle: {
    flexDirection: "row",
    alignItems: "center",
    padding: 3,
    gap: 2,
  },
  dirPill: {
    height: 28,
    paddingHorizontal: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  dirPillText: {
    fontSize: 12.5,
    lineHeight: 16,
  },
  addBtn: {
    height: 30,
    paddingHorizontal: 11,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  addBtnText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 12.5,
    lineHeight: 16,
  },
  emptyState: {
    alignItems: "center",
    paddingVertical: 18,
    gap: 10,
  },
  emptyText: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13.5,
    lineHeight: 19,
    textAlign: "center",
  },
  emptyCta: {
    height: 38,
    paddingHorizontal: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyCtaText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 13.5,
    lineHeight: 18,
  },
  row: {
    paddingVertical: 11,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  rowFirst: {
    paddingTop: 4,
  },
  rowLast: {
    paddingBottom: 6,
  },
  rowMain: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minWidth: 0,
  },
  rowText: {
    flex: 1,
    minWidth: 0,
  },
  rowTitle: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 14.5,
    lineHeight: 20,
    letterSpacing: -0.15,
  },
  rowSub: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12,
    lineHeight: 16,
    marginTop: 2,
    fontVariant: ["tabular-nums"],
  },
  chooseBtn: {
    height: 30,
    paddingHorizontal: 13,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  chooseBtnText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 12,
    lineHeight: 16,
  },
  removeRuleBtn: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
});
