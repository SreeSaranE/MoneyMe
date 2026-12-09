import { StyleSheet, Text, View } from "react-native";

import { SurfaceCard } from "@/components/ui";
import type { Last7DaysSummary } from "@/features/analytics/summaryService";
import { useTheme } from "@/theme";
import { formatCompactInr } from "@/utils/formatters";

export interface SevenDayChartProps {
  summary: Last7DaysSummary;
}

export function SevenDayChart({ summary }: SevenDayChartProps) {
  const { colors, typography } = useTheme();

  const peakLabel =
    summary.peakMinor > 0
      ? `Peak ${formatCompactInr(summary.peakMinor, {
          compactThresholdRupees: 100000,
        })}`
      : "No spend";

  return (
    <SurfaceCard>
      <View style={styles.header}>
        <Text style={[typography.bentoTitle, { color: colors.text }]}>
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
          const height = hasSpend
            ? Math.max(
                8,
                Math.round((day.amountMinor / summary.peakMinor) * 72)
              )
            : 4;

          const backgroundColor = hasSpend
            ? day.isToday
              ? colors.warning
              : colors.accent
            : day.isToday
              ? colors.warning
              : colors.separator;

          const opacity = hasSpend
            ? day.isToday
              ? 1
              : 0.4 + 0.6 * (day.amountMinor / summary.peakMinor)
            : day.isToday
              ? 0.5
              : 0.6;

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
                fontWeight: day.isToday ? "600" : "400",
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
    marginBottom: 12,
  },
  peakText: {
    fontSize: 12,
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
    borderTopWidth: 1,
    borderStyle: "dashed",
  },
  baseline: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 1,
  },
  barCol: {
    flex: 1,
    height: "100%",
    alignItems: "center",
    justifyContent: "flex-end",
  },
  bar: {
    width: 24,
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
    fontSize: 10,
  },
});
