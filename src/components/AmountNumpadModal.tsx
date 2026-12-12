import { useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { PillButton } from "@/components/ui";
import type { TransactionDirection } from "@/features/parser/types";
import { FONT_FAMILY, useTheme } from "@/theme";
import {
  NUMPAD_KEYS,
  applyNumpadKey,
  formatNumpadBuffer,
  minorToNumpadBuffer,
  parseNumpadBufferToMinor,
} from "@/utils/numpadUtils";

export {
  NUMPAD_KEYS,
  applyNumpadKey,
  formatNumpadBuffer,
  minorToNumpadBuffer,
  parseNumpadBufferToMinor,
};

export interface AmountNumpadModalProps {
  visible: boolean;
  initialAmountMinor: number;
  direction?: TransactionDirection;
  currency?: string;
  onApply: (amountMinor: number) => void;
  onClose: () => void;
}

export function AmountNumpadModal({
  visible,
  initialAmountMinor,
  direction = "debit",
  currency = "INR",
  onApply,
  onClose,
}: AmountNumpadModalProps) {
  const { colors, radii } = useTheme();
  const insets = useSafeAreaInsets();
  const [buf, setBuf] = useState<string>(() =>
    minorToNumpadBuffer(initialAmountMinor)
  );

  useEffect(() => {
    if (visible) {
      setBuf(minorToNumpadBuffer(initialAmountMinor));
    }
  }, [visible, initialAmountMinor]);

  const handleKey = (key: string) => {
    setBuf((prev) => applyNumpadKey(prev, key));
  };

  const handleDone = () => {
    const parsed = parseNumpadBufferToMinor(buf);
    if (parsed !== null && parsed > 0) {
      onApply(parsed);
    }
  };

  const isAmountValid = (parseNumpadBufferToMinor(buf) ?? 0) > 0;
  const keyBg = colors.surface;
  const keyPressedBg = colors.borderStrong;
  const symbol = currency === "INR" ? "₹" : `${currency} `;
  const prefix = direction === "credit" ? `+${symbol}` : symbol;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.backdrop }]}
          onPress={onClose}
          accessibilityLabel="Close amount pad"
        />
        <View
          style={[
            styles.panel,
            {
              backgroundColor: colors.card,
              borderTopColor: colors.separator,
              paddingBottom: Math.max(insets.bottom, 22),
            },
          ]}
        >
          <View
            style={[
              styles.handle,
              {
                backgroundColor: colors.borderStrong,
                borderRadius: radii.pill,
              },
            ]}
          />

          <View style={styles.header}>
            <Text style={[styles.headerLabel, { color: colors.textTertiary }]}>
              Enter Amount
            </Text>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.55}
              style={[
                styles.display,
                { color: direction === "credit" ? colors.success : colors.text },
              ]}
            >
              {prefix}
              {formatNumpadBuffer(buf)}
            </Text>
          </View>

          <View style={styles.grid}>
            {NUMPAD_KEYS.map((k) => (
              <Pressable
                key={k}
                onPress={() => handleKey(k)}
                onLongPress={k === "⌫" ? () => setBuf("") : undefined}
                style={({ pressed }) => [
                  styles.key,
                  {
                    backgroundColor: pressed ? keyPressedBg : keyBg,
                    borderRadius: 12,
                  },
                ]}
              >
                <Text style={[styles.keyText, { color: colors.text }]}>
                  {k}
                </Text>
              </Pressable>
            ))}
          </View>

          <View style={styles.actions}>
            <PillButton
              label="Cancel"
              variant="outline"
              size="md"
              onPress={onClose}
              style={styles.cancelBtn}
            />
            <PillButton
              label="Done"
              variant="primary"
              size="lg"
              disabled={!isAmountValid}
              onPress={handleDone}
              style={styles.doneBtn}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
  },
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
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 10,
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
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 8,
    marginBottom: 12,
  },
  key: {
    width: "31.8%",
    height: 46,
    alignItems: "center",
    justifyContent: "center",
  },
  keyText: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 19,
    fontVariant: ["tabular-nums"],
  },
  actions: {
    flexDirection: "row",
    gap: 8,
  },
  cancelBtn: {
    flex: 1,
    height: 44,
  },
  doneBtn: {
    flex: 2,
    height: 44,
  },
});
