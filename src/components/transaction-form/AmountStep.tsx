import { memo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { CalculatorKeypad } from "@/components/ui";
import type { PendingShareFallback } from "@/store/useTransactionStore";
import { FONT_FAMILY, useTheme } from "@/theme";
import {
  QUICK_AMOUNT_PRESETS,
  formatCalculatorExpression,
  formatNumpadBuffer,
  hasCalculatorExpression,
  minorToNumpadBuffer,
  previewCalculatorExpression,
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
  const chipBg = isDark ? colors.surface : colors.separator;

  const isExpression = hasCalculatorExpression(amountBuf);
  const preview = previewCalculatorExpression(amountBuf);
  const formattedDisplay = formatCalculatorExpression(amountBuf);
  const actionDisabled = !isExpression && !isStepAmountValid;

  const baseSymbol = amountPrefix.startsWith("+")
    ? amountPrefix.slice(1)
    : amountPrefix;

  let previewLabel: string | null = null;
  if (preview.kind === "value") {
    const absText = formatNumpadBuffer(
      minorToNumpadBuffer(Math.abs(preview.signedMinor))
    );
    const previewPrefix = preview.isNegative
      ? `−${baseSymbol}`
      : preview.signedMinor === 0
        ? baseSymbol
        : amountPrefix;
    previewLabel = `= ${previewPrefix}${absText}`;
  }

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
          minimumFontScale={0.42}
          style={[
            styles.amountStepDisplay,
            { color: isCredit ? colors.accentGreen : colors.text },
          ]}
        >
          {amountPrefix}
          {formattedDisplay}
        </Text>
        <View style={styles.secondarySlot}>
          {validationError ? (
            <Text style={[styles.errorText, { color: colors.danger }]}>
              {validationError}
            </Text>
          ) : preview.kind === "error" ? (
            <Text style={[styles.errorText, { color: colors.danger }]}>
              {preview.message}
            </Text>
          ) : previewLabel ? (
            <Text
              numberOfLines={1}
              style={[styles.previewText, { color: colors.textSecondary }]}
            >
              {previewLabel}
            </Text>
          ) : null}
        </View>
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
                  backgroundColor: pressed ? colors.borderStrong : chipBg,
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

        <CalculatorKeypad
          onKeyPress={onKeyPress}
          onBackspaceLongPress={onBackspaceLongPress}
        />

        <Pressable
          onPress={onNext}
          disabled={actionDisabled}
          accessibilityRole="button"
          accessibilityLabel={isExpression ? "Equals" : "OK"}
          accessibilityState={{ disabled: actionDisabled }}
          style={({ pressed }) => [
            styles.actionBtn,
            {
              backgroundColor: colors.inkIsland,
              opacity: actionDisabled ? 0.35 : pressed ? 0.82 : 1,
            },
          ]}
        >
          <Text
            style={[
              isExpression ? styles.actionBtnEqualsText : styles.actionBtnText,
              { color: colors.inkIslandText },
            ]}
          >
            {isExpression ? "=" : "OK"}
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
    paddingBottom: 12,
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
  secondarySlot: {
    minHeight: 24,
    marginTop: 6,
    justifyContent: "center",
    alignItems: "center",
  },
  previewText: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 16,
    lineHeight: 22,
    fontVariant: ["tabular-nums"],
  },
  errorText: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 13,
    lineHeight: 18,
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
    height: 34,
    alignItems: "center",
    justifyContent: "center",
  },
  presetText: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 13,
    fontVariant: ["tabular-nums"],
  },
  actionBtn: {
    height: 50,
    width: "100%",
    borderRadius: 14,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  actionBtnText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 15.5,
    lineHeight: 20,
  },
  actionBtnEqualsText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 22,
    lineHeight: 26,
  },
});
