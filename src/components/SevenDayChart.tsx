import { StyleSheet, Text, View } from "react-native";

import { SurfaceCard } from "@/components/ui";
import type { Last7DaysSummary } from "@/features/analytics/summaryService";
import { FONT_FAMILY, useTheme } from "@/theme";
import { formatCompactInr, formatMaskedCurrency } from "@/utils/formatters";

export interface SevenDayChartProps {
  summary: Last7DaysSummary;
  hideAmounts?: boolean;
}

export function SevenDayChart({
  summary,
  hideAmounts = false,
}: SevenDayChartProps) {
  const { colors } = useTheme();

  const peakLabel =
    summary.peakMinor > 0
      ? `Peak ${formatMaskedCurrency(
          formatCompactInr(summary.peakMinor, {
            compactThresholdRupees: 100000,
          }),
          hideAmounts
        )}`
      : "No spend";

  return (
    <SurfaceCard>
      <View style={styles.header}>
        <Text style={[styles.chartTitle, { color: colors.text }]}>
          Last 7 Days
        </Text>
        <Text style={[styles.peakText, { color: colors.textSecondary }]}>
          {peakLabel}
        </Text>
      </View>

      <View style={styles.plot}>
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
          style={[styles.baseline, { backgroundColor: colors.separator }]}
        />

        {summary.days.map((day) => {
          const hasSpend = summary.peakMinor > 0 && day.amountMinor > 0;
          const ratio = hasSpend
            ? Math.min(1, Math.max(0, day.amountMinor / summary.peakMinor))
            : 0;
          const height = hasSpend
            ? Math.max(8, Math.round(ratio * 72))
            : 4;

          const backgroundColor = hasSpend ? colors.accent : colors.separator;

          const opacity = hasSpend ? 0.4 + 0.6 * ratio : 0.55;

          return (
            <View key={day.dateKey} style={styles.barCol}>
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
          );
        })}
      </View>

      <View style={styles.labelsRow}>
        {summary.days.map((day) => (
          <Text
            key={day.dateKey}
            style={[
              styles.dayLabel,
              {
                color: day.isToday ? colors.text : colors.textTertiary,
                fontFamily: day.isToday
                  ? FONT_FAMILY.medium
                  : FONT_FAMILY.regular,
              },
            ]}
          >
            {day.dayLabel}
          </Text>
        ))}
      </View>
    </SurfaceCard>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    marginBottom: 10,
  },
  chartTitle: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 14.5,
    lineHeight: 20,
  },
  peakText: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12.5,
    lineHeight: 18,
    fontVariant: ["tabular-nums"],
  },
  plot: {
    height: 90,
    position: "relative",
    flexDirection: "row",
    alignItems: "flex-end",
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
    bottom: 0,
    height: StyleSheet.hairlineWidth,
  },
  barCol: {
    flex: 1,
    height: "100%",
    alignItems: "center",
    justifyContent: "flex-end",
  },
  bar: {
    width: "58%",
    maxWidth: 26,
    minWidth: 12,
    borderRadius: 6,
  },
  labelsRow: {
    flexDirection: "row",
    paddingHorizontal: 6,
    marginTop: 6,
  },
  dayLabel: {
    flex: 1,
    textAlign: "center",
    fontSize: 11,
    lineHeight: 15,
  },
});
