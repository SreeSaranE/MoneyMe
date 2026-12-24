import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BottomSheetModal, CalculatorKeypad } from "@/components/ui";
import type { TransactionDirection } from "@/features/parser/types";
import { FONT_FAMILY, useTheme } from "@/theme";
import {
  applyCalculatorKey,
  evaluateCalculatorExpression,
  formatCalculatorExpression,
  formatNumpadBuffer,
  hasCalculatorExpression,
  minorToNumpadBuffer,
  parseNumpadBufferToMinor,
  previewCalculatorExpression,
} from "@/utils/numpadUtils";

export interface AmountNumpadModalProps {
  visible: boolean;
  initialAmountMinor: number;
  direction?: TransactionDirection;
  currency?: string;
  onApply: (amountMinor: number) => void;
  onClose: () => void;
}

function AmountNumpadContent({
  visible,
  initialAmountMinor,
  direction = "debit",
  currency = "INR",
  onApply,
  onClose,
}: AmountNumpadModalProps) {
  const { colors, isDark, radii } = useTheme();
  const cancelBg = isDark ? colors.surface : colors.separator;
  const [buf, setBuf] = useState<string>(() =>
    minorToNumpadBuffer(initialAmountMinor)
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const wasVisibleRef = useRef(visible);

  useEffect(() => {
    if (visible && !wasVisibleRef.current) {
      setBuf(minorToNumpadBuffer(initialAmountMinor));
      setErrorMsg(null);
    }
    wasVisibleRef.current = visible;
  }, [visible, initialAmountMinor]);

  const handleKey = useCallback((key: string) => {
    setErrorMsg(null);
    setBuf((prev) => applyCalculatorKey(prev, key));
  }, []);

  const handleClear = useCallback(() => {
    setErrorMsg(null);
    setBuf("");
  }, []);

  const isExpression = hasCalculatorExpression(buf);
  const preview = previewCalculatorExpression(buf);
  const isAmountValid = (parseNumpadBufferToMinor(buf) ?? 0) > 0;
  const actionDisabled = !isExpression && !isAmountValid;

  const handlePrimaryAction = () => {
    if (hasCalculatorExpression(buf)) {
      const evaluated = evaluateCalculatorExpression(buf);
      if (!evaluated.ok) {
        setErrorMsg(evaluated.message);
        return;
      }
      setErrorMsg(null);
      setBuf(evaluated.formattedBuffer);
      return;
    }

    const parsed = parseNumpadBufferToMinor(buf);
    if (parsed !== null && parsed > 0) {
      onApply(parsed);
    }
  };

  const symbol = currency === "INR" ? "₹" : `${currency} `;
  const prefix = direction === "credit" ? `+${symbol}` : symbol;

  let previewLabel: string | null = null;
  if (preview.kind === "value") {
    const absText = formatNumpadBuffer(
      minorToNumpadBuffer(Math.abs(preview.signedMinor))
    );
    const previewPrefix = preview.isNegative
      ? `−${symbol}`
      : preview.signedMinor === 0
        ? symbol
        : prefix;
    previewLabel = `= ${previewPrefix}${absText}`;
  }

  return (
    <>
      <View
        style={[
          styles.handle,
          {
            backgroundColor: colors.borderStrong,
            borderRadius: radii.pill,
          },
        ]}
      />

      <View style={styles.headerBlock}>
        <View style={styles.header}>
          <Text style={[styles.headerLabel, { color: colors.textTertiary }]}>
            Enter Amount
          </Text>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.45}
            style={[
              styles.display,
              {
                color:
                  direction === "credit" ? colors.accentGreen : colors.text,
              },
            ]}
          >
            {prefix}
            {formatCalculatorExpression(buf)}
          </Text>
        </View>

        <View style={styles.previewSlot}>
          {errorMsg ? (
            <Text style={[styles.errorText, { color: colors.danger }]}>
              {errorMsg}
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

      <View style={styles.keypadWrap}>
        <CalculatorKeypad
          compact
          onKeyPress={handleKey}
          onBackspaceLongPress={handleClear}
        />
      </View>

      <View style={styles.actions}>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Cancel"
          style={({ pressed }) => [
            styles.cancelBtn,
            {
              backgroundColor: pressed ? colors.borderStrong : cancelBg,
            },
          ]}
        >
          <Text style={[styles.cancelText, { color: colors.textSecondary }]}>
            Cancel
          </Text>
        </Pressable>
        <Pressable
          onPress={handlePrimaryAction}
          disabled={actionDisabled}
          accessibilityRole="button"
          accessibilityLabel={isExpression ? "Equals" : "OK"}
          accessibilityState={{ disabled: actionDisabled }}
          style={({ pressed }) => [
            styles.okBtn,
            {
              backgroundColor: colors.inkIsland,
              opacity: actionDisabled ? 0.35 : pressed ? 0.82 : 1,
            },
          ]}
        >
          <Text
            style={[
              isExpression ? styles.okEqualsText : styles.okText,
              { color: colors.inkIslandText },
            ]}
          >
            {isExpression ? "=" : "OK"}
          </Text>
        </Pressable>
      </View>
    </>
  );
}

export function AmountNumpadModal({
  visible,
  initialAmountMinor,
  direction = "debit",
  currency = "INR",
  onApply,
  onClose,
}: AmountNumpadModalProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      backdropAccessibilityLabel="Close amount pad"
      sheetStyle={[
        styles.panel,
        {
          backgroundColor: colors.card,
          borderTopColor: colors.separator,
          paddingBottom: Math.max(insets.bottom, 22),
        },
      ]}
    >
      <AmountNumpadContent
        visible={visible}
        initialAmountMinor={initialAmountMinor}
        direction={direction}
        currency={currency}
        onApply={onApply}
        onClose={onClose}
      />
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  panel: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderTopWidth: 1,
    paddingTop: 12,
    paddingHorizontal: 18,
  },
  handle: {
    width: 36,
    height: 4,
    alignSelf: "center",
    marginBottom: 10,
  },
  headerBlock: {
    marginBottom: 8,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  headerLabel: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 11,
    textTransform: "uppercase",
    letterSpacing: 0.5,
    flexShrink: 0,
  },
  display: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 30,
    letterSpacing: -1,
    fontVariant: ["tabular-nums"],
    flexShrink: 1,
    textAlign: "right",
  },
  previewSlot: {
    minHeight: 20,
    marginTop: 2,
    alignItems: "flex-end",
    justifyContent: "center",
  },
  previewText: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 14,
    lineHeight: 18,
    fontVariant: ["tabular-nums"],
  },
  errorText: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 12.5,
    lineHeight: 16,
  },
  keypadWrap: {
    marginBottom: 12,
  },
  actions: {
    flexDirection: "row",
    gap: 8,
  },
  cancelBtn: {
    flex: 1,
    height: 46,
    borderRadius: 14,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  cancelText: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 15,
  },
  okBtn: {
    flex: 2,
    height: 46,
    borderRadius: 14,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  okText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 15.5,
  },
  okEqualsText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 22,
  },
});
