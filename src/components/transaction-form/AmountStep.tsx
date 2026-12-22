import { memo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import type { PendingShareFallback } from "@/store/useTransactionStore";
import { FONT_FAMILY, useTheme } from "@/theme";
import {
  NUMPAD_KEYS,
  QUICK_AMOUNT_PRESETS,
  formatNumpadBuffer,
} from "@/utils/numpadUtils";
import { FallbackPreviewCard, sharedStyles } from "./shared";

interface AmountStepProps {
  fallback: PendingShareFallback | null;
  fallbackQueueCount?: number;
  amountPrefix: string;
  amountBuf: string;
  isCredit: boolean;
  isStepAmountValid: boolean;
  validationError: string | null;
  onKeyPress: (key: string) => void;
  onQuickPresetPress: (addRupees: number) => void;
  onBackspaceLongPress: () => void;
  onNext: () => void;
}

export const AmountStep = memo(function AmountStep({
  fallback,
  fallbackQueueCount,
  amountPrefix,
  amountBuf,
  isCredit,
  isStepAmountValid,
  validationError,
  onKeyPress,
  onQuickPresetPress,
  onBackspaceLongPress,
  onNext,
}: AmountStepProps) {
  const { colors, isDark, radii } = useTheme();
  const cardShadow = isDark ? undefined : sharedStyles.lightCardShadow;

  return (
    <View style={[sharedStyles.stepContainer, styles.root]}>
      <FallbackPreviewCard
        fallback={fallback}
        compact
        remainingCount={fallbackQueueCount}
      />

      <View style={styles.amountStepCenter}>
        <Text style={[styles.stepEyebrow, { color: colors.textSecondary }]}>
          Enter amount
        </Text>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.55}
          style={[
            styles.amountStepDisplay,
            { color: isCredit ? colors.accentGreen : colors.text },
          ]}
        >
          {amountPrefix}
          {formatNumpadBuffer(amountBuf)}
        </Text>
        {validationError ? (
          <Text style={[sharedStyles.errorText, { color: colors.danger }]}>
            {validationError}
          </Text>
        ) : null}
      </View>

      <View style={styles.numpadBottom}>
        <View style={styles.presetRow}>
          {QUICK_AMOUNT_PRESETS.map((preset) => (
            <Pressable
              key={preset}
              onPress={() => onQuickPresetPress(preset)}
              accessibilityRole="button"
              accessibilityLabel={`Add ${preset}`}
              style={({ pressed }) => [
                styles.presetPill,
                cardShadow,
                {
                  backgroundColor: pressed ? colors.surface : colors.card,
                  borderColor: colors.cardBorderSoft,
                  borderRadius: radii.pill,
                },
              ]}
            >
              <Text style={[styles.presetText, { color: colors.text }]}>
                +{preset}
              </Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.numpadGrid}>
          {NUMPAD_KEYS.map((k) => (
            <Pressable
              key={k}
              onPress={() => onKeyPress(k)}
              onLongPress={k === "⌫" ? onBackspaceLongPress : undefined}
              style={({ pressed }) => [
                styles.numpadKey,
                cardShadow,
                {
                  backgroundColor: pressed ? colors.surface : colors.card,
                  borderColor: colors.cardBorderSoft,
                },
              ]}
            >
              <Text style={[styles.numpadKeyText, { color: colors.text }]}>
                {k}
              </Text>
            </Pressable>
          ))}
        </View>

        <Pressable
          onPress={onNext}
          disabled={!isStepAmountValid}
          accessibilityRole="button"
          accessibilityLabel="Next"
          accessibilityState={{ disabled: !isStepAmountValid }}
          style={({ pressed }) => [
            sharedStyles.primaryBtn,
            {
              backgroundColor: colors.inkIsland,
              borderColor: colors.inkIslandBorder,
              borderWidth: isDark ? 1 : 0,
              borderRadius: radii.pill,
              opacity: !isStepAmountValid ? 0.4 : pressed ? 0.82 : 1,
            },
          ]}
        >
          <Text
            style={[
              sharedStyles.primaryBtnText,
              { color: colors.inkIslandText },
            ]}
          >
            Next
          </Text>
        </Pressable>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  root: {
    paddingHorizontal: 18,
  },
  amountStepCenter: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingBottom: 16,
  },
  stepEyebrow: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13.5,
    lineHeight: 18,
    marginBottom: 6,
  },
  amountStepDisplay: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 48,
    letterSpacing: -1.6,
    lineHeight: 54,
    fontVariant: ["tabular-nums"],
  },
  numpadBottom: {
    gap: 10,
  },
  presetRow: {
    flexDirection: "row",
    gap: 8,
  },
  presetPill: {
    flex: 1,
    height: 36,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  presetText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 13,
    fontVariant: ["tabular-nums"],
  },
  numpadGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 8,
  },
  numpadKey: {
    width: "31.8%",
    height: 52,
    borderRadius: 16,
    borderCurve: "continuous",
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  numpadKeyText: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 21,
    fontVariant: ["tabular-nums"],
  },
});
