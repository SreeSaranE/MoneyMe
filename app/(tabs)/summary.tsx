import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AppState,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useIsFocused } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { getFloatingNavBottomPadding } from "@/components/BottomNav";
import { useTabsHeaderHeight } from "@/components/TabsTopBar";

import {
  CategoryBadge,
  KeyValueRow,
  SectionLabel,
  SegmentedControl,
  SurfaceCard,
  type SegmentOption,
} from "@/components/ui";
import {
  computeMonthlySummary,
  getAvailableMonths,
} from "@/features/analytics/summaryService";
import type { CashflowDirection } from "@/features/parser/types";
import { useTransactionStore } from "@/store/useTransactionStore";
import { FONT_FAMILY, useTheme } from "@/theme";
import {
  formatCompactInr,
  formatMaskedCurrency,
  formatMinorCurrency,
} from "@/utils/formatters";

const BREAKDOWN_OPTIONS: readonly SegmentOption<CashflowDirection>[] = [
  { value: "debit", label: "Spending" },
  { value: "credit", label: "Income" },
];

export default function SummaryScreen() {
  const { colors, isDark, radii, spacing, typography } = useTheme();
  const insets = useSafeAreaInsets();
  const headerHeight = useTabsHeaderHeight();
  const transactions = useTransactionStore((s) => s.transactions);
  const hideAmounts = useTransactionStore((s) => s.hideAmounts);
  const refresh = useTransactionStore((s) => s.refresh);

  const [clockTick, setClockTick] = useState(() => Date.now());

  useEffect(() => {
    const sub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        setClockTick(Date.now());
      }
    });
    return () => sub.remove();
  }, []);

  const handleRefresh = useCallback(() => {
    setClockTick(Date.now());
    refresh();
  }, [refresh]);

  const months = useMemo(
    () => getAvailableMonths(transactions, clockTick),
    [transactions, clockTick]
  );

  const [selectedKey, setSelectedKey] = useState<string>(
    () => months[0]?.key ?? ""
  );
  const [scrollResetKey, setScrollResetKey] = useState(0);
  const [breakdownDirection, setBreakdownDirection] =
    useState<CashflowDirection>("debit");

  const isFocused = useIsFocused();
  const latestMonthKeyRef = useRef(months[0]?.key ?? "");
  latestMonthKeyRef.current = months[0]?.key ?? "";

  useEffect(() => {
    if (!isFocused) {
      return;
    }
    if (latestMonthKeyRef.current) {
      setSelectedKey(latestMonthKeyRef.current);
    }
    setScrollResetKey((k) => k + 1);
  }, [isFocused]);

  useEffect(() => {
    if (months.length > 0 && !months.some((m) => m.key === selectedKey)) {
      setSelectedKey(months[0].key);
    }
  }, [months, selectedKey]);

  const monthOptions = useMemo<readonly SegmentOption<string>[]>(
    () => [...months].reverse().map((m) => ({ value: m.key, label: m.label })),
    [months]
  );

  const activeMonth = useMemo(
    () => months.find((m) => m.key === selectedKey) ?? months[0],
    [months, selectedKey]
  );

  const summary = useMemo(
    () => computeMonthlySummary(transactions, activeMonth),
    [transactions, activeMonth]
  );

  const isIncomeBreakdown = breakdownDirection === "credit";
  const activeBreakdown = isIncomeBreakdown
    ? summary.incomeCategoryBreakdown
    : summary.categoryBreakdown;

  return (
    <View
      style={[
        styles.safeArea,
        { backgroundColor: colors.bg, paddingTop: headerHeight },
      ]}
    >
      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingHorizontal: spacing.screenX,
            paddingBottom: Math.max(
              spacing.screenBottom,
              getFloatingNavBottomPadding(insets.bottom)
            ),
          },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={false}
            onRefresh={handleRefresh}
            tintColor={colors.textSecondary}
            colors={[colors.accent]}
            progressBackgroundColor={colors.card}
          />
        }
      >
        <SegmentedControl
          options={monthOptions}
          value={activeMonth.key}
          onChange={setSelectedKey}
          scrollable={months.length > 3}
          initialScrollPosition="end"
          scrollResetKey={scrollResetKey}
          style={styles.monthSegment}
        />

        <View style={styles.bentoRow}>
          <View
            style={[
              styles.bentoTile,
              !isDark && styles.tileShadow,
              {
                backgroundColor: colors.card,
                borderColor: colors.separator,
                borderRadius: radii.card,
              },
            ]}
          >
            <Text
              style={[typography.bentoTitle, { color: colors.textSecondary }]}
            >
              Spent
            </Text>
            <View>
              <Text
                style={[typography.bentoValue, { color: colors.text }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.85}
              >
                {formatMaskedCurrency(
                  formatCompactInr(summary.totalDebitMinor, {
                    compactThresholdRupees: 100000,
                  }),
                  hideAmounts
                )}
              </Text>
              <Text
                style={[
                  typography.bentoCaption,
                  styles.bentoCaption,
                  { color: colors.textTertiary },
                ]}
              >
                {summary.debitCount}{" "}
                {summary.debitCount === 1 ? "debit" : "debits"}
              </Text>
            </View>
          </View>

          <View
            style={[
              styles.bentoTile,
              !isDark && styles.tileShadow,
              {
                backgroundColor: colors.card,
                borderColor: colors.separator,
                borderRadius: radii.card,
              },
            ]}
          >
            <Text
              style={[typography.bentoTitle, { color: colors.textSecondary }]}
            >
              Received
            </Text>
            <View>
              <Text
                style={[typography.bentoValue, { color: colors.success }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.85}
              >
                {formatMaskedCurrency(
                  formatCompactInr(summary.totalCreditMinor, {
                    compactThresholdRupees: 1000,
                  }),
                  hideAmounts
                )}
              </Text>
              <Text
                style={[
                  typography.bentoCaption,
                  styles.bentoCaption,
                  { color: colors.textTertiary },
                ]}
              >
                {summary.creditCount}{" "}
                {summary.creditCount === 1 ? "credit" : "credits"}
              </Text>
            </View>
          </View>
        </View>

        <SurfaceCard>
          <KeyValueRow
            label="Net Cash Flow"
            value={formatMaskedCurrency(
              `${summary.netMinor > 0 ? "+" : ""}${formatMinorCurrency(
                summary.netMinor
              )}`,
              hideAmounts
            )}
            valueColor={
              hideAmounts
                ? colors.textSecondary
                : summary.netMinor > 0
                  ? colors.success
                  : summary.netMinor < 0
                    ? colors.danger
                    : colors.textSecondary
            }
            isFirst
          />
          <KeyValueRow
            label="Avg. Spend / Entry"
            value={formatMaskedCurrency(
              formatMinorCurrency(summary.avgDebitMinor),
              hideAmounts
            )}
            showTopDivider
            isLast
          />
        </SurfaceCard>

        <SectionLabel>
          {isIncomeBreakdown ? "Income by Category" : "Spending by Category"}
        </SectionLabel>

        <SegmentedControl
          options={BREAKDOWN_OPTIONS}
          value={breakdownDirection}
          onChange={setBreakdownDirection}
          style={styles.breakdownSegment}
        />

        {activeBreakdown.length === 0 ? (
          <SurfaceCard style={styles.emptyCard}>
            <Text style={[typography.rowTitle, { color: colors.text }]}>
              {isIncomeBreakdown ? "No income recorded" : "No spending recorded"}
            </Text>
            <Text
              style={[
                typography.body,
                styles.emptyBody,
                { color: colors.textSecondary },
              ]}
            >
              No {isIncomeBreakdown ? "incoming" : "outgoing"} transactions found
              for {summary.month.label}.
            </Text>
          </SurfaceCard>
        ) : (
          <SurfaceCard>
            {activeBreakdown.map((item, idx) => {
              const isUncat = item.categoryId === null;
              const barColor = isUncat ? colors.warning : item.categoryColor;
              const isFirst = idx === 0;
              const isLast = idx === activeBreakdown.length - 1;

              return (
                <View
                  key={`${breakdownDirection}-${item.categoryId ?? "uncategorized"}`}
                  style={[
                    styles.breakdownRow,
                    idx > 0 && {
                      borderTopWidth: StyleSheet.hairlineWidth,
                      borderTopColor: colors.separator,
                    },
                    isFirst && styles.firstBreakdownRow,
                    isLast && styles.lastBreakdownRow,
                  ]}
                >
                  <View style={styles.breakdownHeader}>
                    <View style={styles.breakdownTitleRow}>
                      <CategoryBadge
                        icon={item.categoryIcon}
                        color={item.categoryColor}
                        size={28}
                        uncategorized={isUncat}
                      />
                      <Text
                        style={[
                          styles.categoryTitle,
                          { color: colors.text },
                        ]}
                        numberOfLines={1}
                      >
                        {item.categoryName}{" "}
                        <Text
                          style={[
                            styles.categoryCount,
                            { color: colors.textTertiary },
                          ]}
                        >
                          ({item.transactionCount})
                        </Text>
                      </Text>
                    </View>

                    <Text
                      style={[
                        styles.categoryAmount,
                        { color: isIncomeBreakdown ? colors.success : colors.text },
                      ]}
                    >
                      {formatMaskedCurrency(
                        formatMinorCurrency(item.amountMinor),
                        hideAmounts
                      )}{" "}
                      <Text
                        style={[
                          styles.categoryPct,
                          {
                            color: isUncat
                              ? colors.warning
                              : colors.textSecondary,
                            fontFamily: isUncat
                              ? FONT_FAMILY.medium
                              : FONT_FAMILY.regular,
                          },
                        ]}
                      >
                        {Math.round(item.percentage)}%
                      </Text>
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.barTrack,
                      {
                        backgroundColor: colors.surface,
                        borderRadius: radii.pill,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.barFill,
                        {
                          width: `${Math.min(100, Math.max(4, item.percentage))}%`,
                          backgroundColor: barColor,
                          borderRadius: radii.pill,
                        },
                      ]}
                    />
                  </View>
                </View>
              );
            })}
          </SurfaceCard>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  content: {
    paddingTop: 4,
  },
  monthSegment: {
    marginTop: 4,
    marginBottom: 14,
  },
  bentoRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 12,
  },
  bentoTile: {
    flex: 1,
    borderWidth: StyleSheet.hairlineWidth,
    borderCurve: "continuous",
    paddingVertical: 14,
    paddingHorizontal: 16,
    minHeight: 102,
    justifyContent: "space-between",
  },
  tileShadow: {
    boxShadow: "0px 1px 3px rgba(0, 0, 0, 0.04)",
  },
  bentoCaption: {
    marginTop: 2,
  },
  breakdownSegment: {
    marginBottom: 12,
  },
  emptyCard: {
    alignItems: "center",
    paddingVertical: 22,
    gap: 6,
  },
  emptyBody: {
    textAlign: "center",
  },
  breakdownRow: {
    paddingVertical: 14,
  },
  firstBreakdownRow: {
    paddingTop: 0,
  },
  lastBreakdownRow: {
    paddingBottom: 0,
  },
  breakdownHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  breakdownTitleRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minWidth: 0,
  },
  categoryTitle: {
    flexShrink: 1,
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 14.5,
    lineHeight: 20,
  },
  categoryCount: {
    fontFamily: FONT_FAMILY.regular,
  },
  categoryAmount: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 14.5,
    lineHeight: 20,
    fontVariant: ["tabular-nums"],
  },
  categoryPct: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  barTrack: {
    height: 6,
    overflow: "hidden",
    marginTop: 8,
  },
  barFill: {
    height: "100%",
  },
});
