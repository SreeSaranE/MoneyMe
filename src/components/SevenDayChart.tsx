import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { ChevronIcon, SurfaceCard } from "@/components/ui";
import type { Last7DaysSummary } from "@/features/analytics/summaryService";
import { FONT_FAMILY, useTheme } from "@/theme";
import {
  MASKED_AMOUNT_TEXT,
  formatCompactInr,
  formatDateKeyShort,
  formatMaskedCurrency,
  formatMinorCurrency,
} from "@/utils/formatters";

export interface SevenDayChartProps {
  summary: Last7DaysSummary;
  hideAmounts?: boolean;
  onInspectDay?: (dateKey: string) => void;
}

export function SevenDayChart({
  summary,
  hideAmounts = false,
  onInspectDay,
}: SevenDayChartProps) {
  const { colors, radii } = useTheme();
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);

  const selectedDay = selectedDateKey
    ? (summary.days.find((d) => d.dateKey === selectedDateKey) ?? null)
    : null;

  const totalFormatted = formatCompactInr(summary.totalMinor, {
    compactThresholdRupees: 100000,
  });
  const peakFormatted = formatCompactInr(summary.peakMinor, {
    compactThresholdRupees: 100000,
  });

  const summaryText =
    summary.totalMinor > 0
      ? `Total ${formatMaskedCurrency(totalFormatted, hideAmounts)} · Peak ${formatMaskedCurrency(peakFormatted, hideAmounts)}`
      : "No spend";

  const headerAccessibilityLabel = hideAmounts
    ? "Last 7 days spend. Amounts hidden"
    : summary.totalMinor > 0
      ? `Last 7 days spend. Total ${totalFormatted}, Peak ${peakFormatted}`
      : "Last 7 days spend. No spend";

  const selectedPrefix = selectedDay
    ? selectedDay.isToday
      ? "Today"
      : formatDateKeyShort(selectedDay.dateKey)
    : "";
  const selectedValue = selectedDay
    ? selectedDay.amountMinor > 0
      ? formatMaskedCurrency(
          formatMinorCurrency(selectedDay.amountMinor),
          hideAmounts
        )
      : hideAmounts
        ? MASKED_AMOUNT_TEXT
        : "₹0"
    : "";

  const canInspectSelected = Boolean(
    onInspectDay && selectedDay && selectedDay.amountMinor > 0
  );

  return (
    <SurfaceCard>
      <View>
        <View style={styles.titleRow}>
          <View accessible accessibilityLabel={headerAccessibilityLabel}>
            <Text style={[styles.chartTitle, { color: colors.text }]}>
              Last 7 Days Spend
            </Text>
          </View>
          {selectedDay ? (
            canInspectSelected && onInspectDay ? (
              <Pressable
                onPress={() => onInspectDay(selectedDay.dateKey)}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={`${selectedPrefix}, ${
                  hideAmounts ? "amount hidden" : selectedValue
                }. View transactions for this day`}
                style={({ pressed }) => [
                  styles.selectedPill,
                  styles.selectedPillInteractive,
                  {
                    backgroundColor: colors.accentSoft,
                    borderRadius: radii.pill,
                    opacity: pressed ? 0.72 : 1,
                  },
                ]}
              >
                <Text
                  style={[styles.selectedPillText, { color: colors.accent }]}
                  numberOfLines={1}
                >
                  {`${selectedPrefix} · ${selectedValue}`}
                </Text>
                <ChevronIcon size={10} color={colors.accent} direction="right" />
              </Pressable>
            ) : (
              <View
                style={[
                  styles.selectedPill,
                  {
                    backgroundColor: colors.accentSoft,
                    borderRadius: radii.pill,
                  },
                ]}
              >
                <Text
                  style={[styles.selectedPillText, { color: colors.accent }]}
                  numberOfLines={1}
                >
                  {`${selectedPrefix} · ${selectedValue}`}
                </Text>
              </View>
            )
          ) : null}
        </View>

        <Text
          accessibilityElementsHidden
          importantForAccessibility="no"
          style={[styles.summaryText, { color: colors.textSecondary }]}
        >
          {summaryText}
        </Text>
      </View>

      <View style={styles.plotContainer}>
        <View
          pointerEvents="none"
          style={[
            styles.dashedGuide,
            { top: 22, borderColor: colors.separator },
          ]}
        />
        <View
          pointerEvents="none"
          style={[
            styles.dashedGuide,
            { top: 56, borderColor: colors.separator },
          ]}
        />
        <View
          pointerEvents="none"
          style={[
            styles.baseline,
            { top: 90, backgroundColor: colors.separator },
          ]}
        />

        {summary.days.map((day) => {
          const isSelected = selectedDay?.dateKey === day.dateKey;
          const hasSelection = selectedDay !== null;
          const hasSpend = summary.peakMinor > 0 && day.amountMinor > 0;
          const ratio = hasSpend
            ? Math.min(1, Math.max(0, day.amountMinor / summary.peakMinor))
            : 0;
          const height = hasSpend
            ? Math.max(8, Math.round(ratio * 72))
            : 4;

          const backgroundColor = hasSelection
            ? isSelected
              ? hasSpend
                ? colors.accent
                : colors.textSecondary
              : hasSpend
                ? colors.accent
                : colors.separator
            : hasSpend
              ? colors.accent
              : colors.separator;

          const opacity = hasSelection
            ? isSelected
              ? 1
              : 0.25
            : hasSpend
              ? 0.4 + 0.6 * ratio
              : 0.55;

          const labelColor = isSelected
            ? colors.accent
            : day.isToday
              ? colors.text
              : colors.textTertiary;

          const labelFontFamily = isSelected
            ? FONT_FAMILY.semiBold
            : day.isToday
              ? FONT_FAMILY.medium
              : FONT_FAMILY.regular;

          const dayName = day.isToday
            ? "Today"
            : formatDateKeyShort(day.dateKey);
          const dayAmountLabel = hideAmounts
            ? "amount hidden"
            : day.amountMinor > 0
              ? formatMinorCurrency(day.amountMinor)
              : "no spend";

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
              accessibilityLabel={`${dayName}, ${dayAmountLabel}`}
              style={styles.barCol}
            >
              <View style={styles.barSlot}>
                <View
                  style={[
                    styles.bar,
                    {
                      height,
                      backgroundColor,
                      opacity,
                    },
                  ]}
                />
              </View>
              <Text
                style={[
                  styles.dayLabel,
                  {
                    color: labelColor,
                    fontFamily: labelFontFamily,
                  },
                ]}
              >
                {day.dayLabel}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </SurfaceCard>
  );
}

const styles = StyleSheet.create({
  titleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    minHeight: 24,
    gap: 8,
  },
  chartTitle: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 14.5,
    lineHeight: 20,
  },
  selectedPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    flexShrink: 1,
  },
  selectedPillInteractive: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  selectedPillText: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 12,
    lineHeight: 16,
    fontVariant: ["tabular-nums"],
  },
  summaryText: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 2,
    marginBottom: 10,
    fontVariant: ["tabular-nums"],
  },
  plotContainer: {
    position: "relative",
    flexDirection: "row",
    paddingHorizontal: 6,
  },
  dashedGuide: {
    position: "absolute",
    left: 0,
    right: 0,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderStyle: "dashed",
  },
  baseline: {
    position: "absolute",
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth,
  },
  barCol: {
    flex: 1,
    alignItems: "center",
  },
  barSlot: {
    height: 90,
    width: "100%",
    alignItems: "center",
    justifyContent: "flex-end",
  },
  bar: {
    width: "58%",
    maxWidth: 26,
    minWidth: 12,
    borderRadius: 6,
  },
  dayLabel: {
    textAlign: "center",
    marginTop: 6,
    fontSize: 11,
    lineHeight: 15,
  },
});
