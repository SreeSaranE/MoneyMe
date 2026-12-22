import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { CategoryIcon, ChevronIcon } from "@/components/ui";
import type {
  Last7DaysSummary,
  MonthBucket,
  MonthlySummary,
} from "@/features/analytics/summaryService";
import type { CashflowDirection } from "@/features/parser/types";
import { FONT_FAMILY, useTheme } from "@/theme";
import {
  formatDateKeyShort,
  formatMaskedCurrency,
  formatTrimmedCurrency,
} from "@/utils/formatters";

export interface HomeInsightsPaneProps {
  months: readonly MonthBucket[];
  activeMonth: MonthBucket;
  monthSummary: MonthlySummary;
  isCurrentMonth: boolean;
  last7Days: Last7DaysSummary;
  hideAmounts: boolean;
  onSelectMonthKey: (monthKey: string) => void;
  onInspectDay: (dateKey: string) => void;
  onOpenCategory: (
    categoryId: number | null,
    monthKey: string,
    direction: CashflowDirection
  ) => void;
}

const BREAKDOWN_OPTIONS: readonly {
  key: CashflowDirection;
  label: string;
}[] = [
  { key: "debit", label: "Spending" },
  { key: "credit", label: "Income" },
];

export function HomeInsightsPane({
  months,
  activeMonth,
  monthSummary,
  isCurrentMonth,
  last7Days,
  hideAmounts,
  onSelectMonthKey,
  onInspectDay,
  onOpenCategory,
}: HomeInsightsPaneProps) {
  const { colors, isDark, radii } = useTheme();
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);
  const [breakdownDirection, setBreakdownDirection] =
    useState<CashflowDirection>("debit");

  const activeIdx = months.findIndex((m) => m.key === activeMonth.key);
  const canGoOlder = activeIdx >= 0 && activeIdx < months.length - 1;
  const canGoNewer = activeIdx > 0;

  const selectedDay = selectedDateKey
    ? (last7Days.days.find((d) => d.dateKey === selectedDateKey) ?? null)
    : null;

  const spentFormatted = formatTrimmedCurrency(monthSummary.totalDebitMinor);
  const receivedFormatted = formatTrimmedCurrency(
    monthSummary.totalCreditMinor
  );
  const netFormatted = formatTrimmedCurrency(monthSummary.netMinor, "INR", {
    signed: true,
  });
  const avgSpendFormatted = formatTrimmedCurrency(monthSummary.avgDebitMinor);

  const isIncome = breakdownDirection === "credit";
  const activeBreakdown = isIncome
    ? monthSummary.incomeCategoryBreakdown
    : monthSummary.categoryBreakdown;
  const breakdownTotalFormatted = formatTrimmedCurrency(
    isIncome ? monthSummary.totalCreditMinor : monthSummary.totalDebitMinor
  );
  const maxCategoryAmount = activeBreakdown[0]?.amountMinor ?? 0;

  const peakFormatted = formatTrimmedCurrency(last7Days.peakMinor);
  const selectedLabel = selectedDay
    ? selectedDay.isToday
      ? "Today"
      : formatDateKeyShort(selectedDay.dateKey)
    : "";
  const selectedAmount = selectedDay
    ? formatTrimmedCurrency(selectedDay.amountMinor)
    : "";

  const cardShadow = isDark ? undefined : styles.lightCardShadow;
  const entryWord = monthSummary.transactionCount === 1 ? "entry" : "entries";

  return (
    <View>
      {/* Monthly Summary Card */}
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
        <View style={styles.summaryHead}>
          <Text
            style={[styles.cardTitle, { color: colors.text }]}
            numberOfLines={1}
          >
            {activeMonth.label}
          </Text>
          <View style={styles.stepper}>
            <Pressable
              onPress={() => {
                if (canGoOlder) {
                  onSelectMonthKey(months[activeIdx + 1].key);
                }
              }}
              disabled={!canGoOlder}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="Previous month"
              accessibilityState={{ disabled: !canGoOlder }}
              style={({ pressed }) => [
                styles.stepBtn,
                {
                  backgroundColor: colors.surface,
                  borderRadius: radii.pill,
                  opacity: !canGoOlder ? 0.3 : pressed ? 0.72 : 1,
                },
              ]}
            >
              <ChevronIcon size={12} color={colors.text} direction="left" />
            </Pressable>
            <Pressable
              onPress={() => {
                if (canGoNewer) {
                  onSelectMonthKey(months[activeIdx - 1].key);
                }
              }}
              disabled={!canGoNewer}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="Next month"
              accessibilityState={{ disabled: !canGoNewer }}
              style={({ pressed }) => [
                styles.stepBtn,
                {
                  backgroundColor: colors.surface,
                  borderRadius: radii.pill,
                  opacity: !canGoNewer ? 0.3 : pressed ? 0.72 : 1,
                },
              ]}
            >
              <ChevronIcon size={12} color={colors.text} direction="right" />
            </Pressable>
          </View>
        </View>

        <View style={styles.statsRow}>
          <View style={styles.statCol}>
            <Text style={[styles.statLabel, { color: colors.textSecondary }]}>
              Spent
            </Text>
            <Text
              style={[styles.statValue, { color: colors.text }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
            >
              {formatMaskedCurrency(spentFormatted, hideAmounts)}
            </Text>
          </View>

          <View style={styles.statCol}>
            <Text style={[styles.statLabel, { color: colors.textSecondary }]}>
              Received
            </Text>
            <Text
              style={[
                styles.statValue,
                {
                  color: hideAmounts
                    ? colors.textSecondary
                    : colors.accentGreen,
                },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
            >
              {formatMaskedCurrency(receivedFormatted, hideAmounts)}
            </Text>
          </View>

          <View style={styles.statCol}>
            <Text style={[styles.statLabel, { color: colors.textSecondary }]}>
              Net
            </Text>
            <Text
              style={[
                styles.statValue,
                { color: hideAmounts ? colors.textSecondary : colors.text },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
            >
              {formatMaskedCurrency(netFormatted, hideAmounts)}
            </Text>
          </View>
        </View>

        {monthSummary.transactionCount > 0 ? (
          <View
            style={[
              styles.summaryFooter,
              { borderTopColor: colors.separator },
            ]}
          >
            <Text
              style={[styles.footerText, { color: colors.textSecondary }]}
              numberOfLines={1}
            >
              {monthSummary.debitCount > 0
                ? `Avg / spend · ${formatMaskedCurrency(
                    avgSpendFormatted,
                    hideAmounts
                  )}`
                : "No spend"}
            </Text>
            <Text
              style={[styles.footerText, { color: colors.textSecondary }]}
              numberOfLines={1}
            >
              {`${monthSummary.transactionCount} ${entryWord}`}
            </Text>
          </View>
        ) : null}
      </View>

      {/* Last 7 Days Card (current month only) */}
      {isCurrentMonth ? (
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
              Last 7 days
            </Text>
            {selectedDay ? (
              selectedDay.amountMinor > 0 ? (
                <Pressable
                  onPress={() => onInspectDay(selectedDay.dateKey)}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel={`${selectedLabel}, ${
                    hideAmounts ? "amount hidden" : selectedAmount
                  }. View day transactions`}
                  style={({ pressed }) => [
                    styles.selectedPill,
                    {
                      backgroundColor: colors.surface,
                      borderRadius: radii.pill,
                      opacity: pressed ? 0.72 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[styles.selectedPillText, { color: colors.text }]}
                    numberOfLines={1}
                  >
                    {`${selectedLabel} · ${formatMaskedCurrency(
                      selectedAmount,
                      hideAmounts
                    )}`}
                  </Text>
                  <ChevronIcon
                    size={10}
                    color={colors.text}
                    direction="right"
                  />
                </Pressable>
              ) : (
                <Text
                  style={[styles.cardMeta, { color: colors.textSecondary }]}
                >
                  {`${selectedLabel} · ${formatMaskedCurrency(
                    "₹0",
                    hideAmounts
                  )}`}
                </Text>
              )
            ) : (
              <Text style={[styles.cardMeta, { color: colors.textSecondary }]}>
                {last7Days.peakMinor > 0
                  ? `Peak ${formatMaskedCurrency(peakFormatted, hideAmounts)}`
                  : "No spend"}
              </Text>
            )}
          </View>

          <View style={styles.weekBars}>
            {last7Days.days.map((day) => {
              const hasSpend = last7Days.peakMinor > 0 && day.amountMinor > 0;
              const isPeak = hasSpend && day.amountMinor === last7Days.peakMinor;
              const isSelected = selectedDay?.dateKey === day.dateKey;
              const ratio = hasSpend
                ? Math.min(
                    1,
                    Math.max(0, day.amountMinor / last7Days.peakMinor)
                  )
                : 0;
              const barHeight = hasSpend
                ? Math.max(12, Math.round(ratio * 100))
                : 6;
              const emphasized = selectedDay ? isSelected : isPeak;
              const dimmed = selectedDay !== null && !isSelected;

              const dayName = day.isToday
                ? "Today"
                : formatDateKeyShort(day.dateKey);
              const dayAmt = formatTrimmedCurrency(day.amountMinor);

              return (
                <Pressable
                  key={day.dateKey}
                  onPress={() =>
                    setSelectedDateKey((prev) =>
                      prev === day.dateKey ? null : day.dateKey
                    )
                  }
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  accessibilityLabel={`${dayName}, ${
                    hideAmounts
                      ? "amount hidden"
                      : hasSpend
                        ? dayAmt
                        : "no spend"
                  }`}
                  style={styles.barCol}
                >
                  <View style={styles.barSlot}>
                    <View
                      style={[
                        styles.bar,
                        {
                          height: barHeight,
                          backgroundColor: emphasized
                            ? colors.inkIsland
                            : colors.surface,
                          borderWidth: emphasized && isDark ? 1 : 0,
                          borderColor: colors.inkIslandBorder,
                          opacity: dimmed ? 0.45 : 1,
                        },
                      ]}
                    />
                  </View>
                  <Text
                    style={[
                      styles.barLabel,
                      {
                        color: emphasized ? colors.text : colors.textSecondary,
                        fontFamily: emphasized
                          ? FONT_FAMILY.semiBold
                          : FONT_FAMILY.medium,
                      },
                    ]}
                  >
                    {day.dayLabel}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {/* Category Breakdown Card */}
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
        <View style={styles.breakdownHead}>
          <View
            style={[
              styles.dirToggle,
              {
                backgroundColor: colors.surface,
                borderRadius: radii.pill,
              },
            ]}
          >
            {BREAKDOWN_OPTIONS.map((opt) => {
              const active = breakdownDirection === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  onPress={() => setBreakdownDirection(opt.key)}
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

          <Text
            style={[styles.cardMeta, { color: colors.textSecondary }]}
            numberOfLines={1}
          >
            {formatMaskedCurrency(breakdownTotalFormatted, hideAmounts)}
          </Text>
        </View>

        {activeBreakdown.length === 0 ? (
          <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
            {isIncome
              ? `No income recorded for ${monthSummary.month.label}.`
              : `No spending recorded for ${monthSummary.month.label}.`}
          </Text>
        ) : (
          <View>
            {activeBreakdown.map((item, idx) => {
              const isUncat = item.categoryId === null;
              const amountFormatted = formatTrimmedCurrency(item.amountMinor);
              const pctRounded = Math.round(item.percentage);
              const widthPct =
                maxCategoryAmount > 0
                  ? Math.max(
                      6,
                      Math.round((item.amountMinor / maxCategoryAmount) * 100)
                    )
                  : 0;
              const countWord =
                item.transactionCount === 1 ? "entry" : "entries";

              return (
                <Pressable
                  key={`${breakdownDirection}-${item.categoryId ?? "uncategorized"}`}
                  onPress={() =>
                    onOpenCategory(
                      item.categoryId,
                      monthSummary.month.key,
                      breakdownDirection
                    )
                  }
                  accessibilityRole="button"
                  accessibilityLabel={`${item.categoryName}, ${item.transactionCount} ${countWord}, ${
                    hideAmounts
                      ? "amount hidden"
                      : `${amountFormatted}, ${pctRounded}%`
                  }. View transactions`}
                  style={({ pressed }) => [
                    styles.catRow,
                    idx > 0 && {
                      borderTopWidth: StyleSheet.hairlineWidth,
                      borderTopColor: colors.separator,
                    },
                    idx === 0 && styles.catRowFirst,
                    idx === activeBreakdown.length - 1 && styles.catRowLast,
                    pressed && { opacity: 0.72 },
                  ]}
                >
                  <View style={styles.catRowHead}>
                    <View style={styles.catNameWrap}>
                      <CategoryIcon
                        name={item.categoryIcon}
                        size={16}
                        color={isUncat ? colors.warning : colors.text}
                        strokeWidth={2}
                        uncategorized={isUncat}
                      />
                      <Text
                        style={[styles.catName, { color: colors.text }]}
                        numberOfLines={1}
                      >
                        {item.categoryName}{" "}
                        <Text
                          style={[
                            styles.catCount,
                            { color: colors.textTertiary },
                          ]}
                        >
                          ({item.transactionCount})
                        </Text>
                      </Text>
                    </View>
                    <View style={styles.catRight}>
                      <Text
                        style={[
                          styles.catAmount,
                          {
                            color: hideAmounts
                              ? colors.textSecondary
                              : isIncome
                                ? colors.accentGreen
                                : colors.text,
                          },
                        ]}
                        numberOfLines={1}
                      >
                        {formatMaskedCurrency(amountFormatted, hideAmounts)}
                      </Text>
                      <Text
                        style={[
                          styles.catPct,
                          {
                            color: isUncat
                              ? colors.warning
                              : colors.textSecondary,
                          },
                        ]}
                        numberOfLines={1}
                      >
                        {`${pctRounded}%`}
                      </Text>
                      <ChevronIcon
                        size={11}
                        color={colors.textTertiary}
                        direction="right"
                      />
                    </View>
                  </View>
                  <View
                    style={[
                      styles.track,
                      {
                        backgroundColor: colors.surface,
                        borderRadius: radii.pill,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.fill,
                        {
                          width: `${widthPct}%`,
                          backgroundColor: isUncat
                            ? colors.warning
                            : colors.inkIsland,
                          borderRadius: radii.pill,
                          borderWidth: !isUncat && isDark ? 0.5 : 0,
                          borderColor: "rgba(255, 255, 255, 0.2)",
                        },
                      ]}
                    />
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}
      </View>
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
    paddingVertical: 18,
    paddingHorizontal: 18,
    marginBottom: 12,
  },
  summaryHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 14,
  },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  stepBtn: {
    width: 30,
    height: 30,
    alignItems: "center",
    justifyContent: "center",
  },
  statsRow: {
    flexDirection: "row",
    gap: 10,
  },
  statCol: {
    flex: 1,
    minWidth: 0,
  },
  statLabel: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12,
    lineHeight: 16,
    marginBottom: 3,
  },
  statValue: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 17,
    lineHeight: 22,
    letterSpacing: -0.4,
    fontVariant: ["tabular-nums"],
  },
  summaryFooter: {
    marginTop: 14,
    paddingTop: 11,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  footerText: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12,
    lineHeight: 16,
    fontVariant: ["tabular-nums"],
  },
  cardHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    minHeight: 24,
    marginBottom: 16,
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
  selectedPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 3,
    flexShrink: 1,
  },
  selectedPillText: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 12,
    lineHeight: 16,
    fontVariant: ["tabular-nums"],
  },
  weekBars: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
  },
  barCol: {
    flex: 1,
    alignItems: "center",
    gap: 8,
  },
  barSlot: {
    height: 104,
    width: "100%",
    alignItems: "center",
    justifyContent: "flex-end",
  },
  bar: {
    width: "100%",
    maxWidth: 24,
    borderRadius: 8,
    borderCurve: "continuous",
  },
  barLabel: {
    fontSize: 11,
    lineHeight: 14,
  },
  breakdownHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 12,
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
  emptyText: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13.5,
    lineHeight: 19,
    paddingVertical: 6,
  },
  catRow: {
    paddingVertical: 11,
    gap: 8,
  },
  catRowFirst: {
    paddingTop: 4,
  },
  catRowLast: {
    paddingBottom: 2,
  },
  catRowHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  catNameWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
    minWidth: 0,
  },
  catName: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 14,
    lineHeight: 19,
    flexShrink: 1,
  },
  catCount: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12.5,
  },
  catRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexShrink: 0,
  },
  catAmount: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 14,
    lineHeight: 19,
    fontVariant: ["tabular-nums"],
  },
  catPct: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12,
    lineHeight: 16,
    minWidth: 28,
    textAlign: "right",
    fontVariant: ["tabular-nums"],
  },
  track: {
    height: 6,
    width: "100%",
    overflow: "hidden",
  },
  fill: {
    height: "100%",
  },
});
