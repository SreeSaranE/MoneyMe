import { useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { PillButton } from "@/components/ui";
import { parseAmountToMinorUnits } from "@/features/parser/normalizer";
import { FONT_FAMILY, useTheme } from "@/theme";
import {
  formatIndianInteger,
  minorUnitsToEditableString,
} from "@/utils/formatters";

export const NUMPAD_KEYS = [
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  ".",
  "0",
  "⌫",
] as const;

export interface AmountNumpadModalProps {
  visible: boolean;
  initialAmountMinor: number;
  onApply: (amountMinor: number) => void;
  onClose: () => void;
}

export function minorToNumpadBuffer(amountMinor: number): string {
  if (amountMinor <= 0) {
    return "";
  }
  if (amountMinor % 100 === 0) {
    return String(Math.trunc(amountMinor / 100));
  }
  return minorUnitsToEditableString(amountMinor);
}

export function parseNumpadBufferToMinor(buf: string): number | null {
  const trimmed = buf.trim();
  if (!trimmed || /^0+(\.0*)?$/.test(trimmed)) {
    return 0;
  }
  const normalized = trimmed.endsWith(".") ? trimmed.slice(0, -1) : trimmed;
  return parseAmountToMinorUnits(normalized);
}

export function formatNumpadBuffer(buf: string): string {
  if (!buf) {
    return "0";
  }
  const [whole, frac] = buf.split(".");
  const grouped = formatIndianInteger(whole || "0");
  return buf.includes(".") ? `${grouped}.${frac ?? ""}` : grouped;
}

export function applyNumpadKey(prev: string, key: string): string {
  if (key === "⌫") {
    return prev.slice(0, -1);
  }
  if (key === ".") {
    if (prev.includes(".")) {
      return prev;
    }
    return (prev || "0") + ".";
  }

  const parts = prev.split(".");
  if (parts.length === 2 && parts[1].length >= 2) {
    return prev;
  }
  if (prev.replace(".", "").length >= 8) {
    return prev;
  }
  return prev === "0" ? key : prev + key;
}

export function AmountNumpadModal({
  visible,
  initialAmountMinor,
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

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable
        style={[styles.backdrop, { backgroundColor: colors.backdrop }]}
        onPress={onClose}
      >
        <Pressable
          onPress={(e) => e.stopPropagation()}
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
            <Text style={[styles.display, { color: colors.text }]}>
              ₹{formatNumpadBuffer(buf)}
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
        </Pressable>
      </Pressable>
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
    marginBottom: 10,
  },
  headerLabel: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 11,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  display: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 30,
    letterSpacing: -1,
    fontVariant: ["tabular-nums"],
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
