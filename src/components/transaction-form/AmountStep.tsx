import { memo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { PillButton } from "@/components/ui";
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
  const { colors, radii, spacing } = useTheme();

  return (
    <View
      style={[
        sharedStyles.stepContainer,
        { paddingHorizontal: spacing.screenX },
      ]}
    >
      <FallbackPreviewCard
        fallback={fallback}
        compact
        remainingCount={fallbackQueueCount}
      />

      <View style={styles.amountStepCenter}>
        <Text style={[styles.stepEyebrow, { color: colors.textTertiary }]}>
          Enter Amount
        </Text>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.55}
          style={[
            styles.amountStepDisplay,
            { color: isCredit ? colors.success : colors.text },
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
                {
                  backgroundColor: pressed
                    ? colors.borderStrong
                    : colors.surface,
                  borderColor: colors.separator,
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
                {
                  backgroundColor: pressed ? colors.borderStrong : colors.card,
                  borderColor: colors.separator,
                  borderRadius: radii.md,
                },
              ]}
            >
              <Text style={[styles.numpadKeyText, { color: colors.text }]}>
                {k}
              </Text>
            </Pressable>
          ))}
        </View>
        <PillButton
          label="Next"
          variant="primary"
          size="lg"
          fullWidth
          disabled={!isStepAmountValid}
          onPress={onNext}
        />
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  amountStepCenter: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingBottom: 16,
  },
  stepEyebrow: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 11,
    textTransform: "uppercase",
    letterSpacing: 0.7,
    marginBottom: 8,
  },
  amountStepDisplay: {
    fontFamily: FONT_FAMILY.semiBold,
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
    height: 50,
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
