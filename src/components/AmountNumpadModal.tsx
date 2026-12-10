import { useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { PillButton } from "@/components/ui";
import { parseAmountToMinorUnits } from "@/features/parser/normalizer";
import { FONT_FAMILY, useTheme } from "@/theme";
import { minorUnitsToEditableString } from "@/utils/formatters";

const MAX_MINOR = 50_000_000;
const KEYPAD_KEYS = [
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

function minorToBuffer(amountMinor: number): string {
  if (amountMinor <= 0) {
    return "";
  }
  if (amountMinor % 100 === 0) {
    return String(Math.trunc(amountMinor / 100));
  }
  return minorUnitsToEditableString(amountMinor);
}

function parseBufferToMinor(buf: string): number | null {
  const trimmed = buf.trim();
  if (!trimmed || /^0+(\.0*)?$/.test(trimmed)) {
    return 0;
  }
  const normalized = trimmed.endsWith(".") ? trimmed.slice(0, -1) : trimmed;
  return parseAmountToMinorUnits(normalized);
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
    minorToBuffer(initialAmountMinor)
  );

  useEffect(() => {
    if (visible) {
      setBuf(minorToBuffer(initialAmountMinor));
    }
  }, [visible, initialAmountMinor]);

  const handleKey = (key: string) => {
    if (key === "⌫") {
      setBuf((prev) => prev.slice(0, -1));
      return;
    }
    if (key === ".") {
      setBuf((prev) => {
        if (prev.includes(".")) {
          return prev;
        }
        return (prev || "0") + ".";
      });
      return;
    }

    setBuf((prev) => {
      const parts = prev.split(".");
      if (parts.length === 2 && parts[1].length >= 2) {
        return prev;
      }
      if (prev.replace(".", "").length >= 8) {
        return prev;
      }
      return prev === "0" ? key : prev + key;
    });
  };

  const handlePresetAdd = (rupees: number) => {
    const currentMinor = parseBufferToMinor(buf) ?? 0;
    const nextMinor = Math.min(MAX_MINOR, currentMinor + rupees * 100);
    setBuf(minorToBuffer(nextMinor));
  };

  const handleDone = () => {
    const parsed = parseBufferToMinor(buf);
    if (parsed !== null) {
      onApply(parsed);
    }
  };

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
              ₹{buf || "0"}
            </Text>
          </View>

          <View style={styles.presetsRow}>
            {[50, 100, 500].map((rupees) => (
              <Pressable
                key={rupees}
                onPress={() => handlePresetAdd(rupees)}
                style={({ pressed }) => [
                  styles.presetPill,
                  {
                    backgroundColor: pressed ? keyPressedBg : keyBg,
                    borderColor: colors.separator,
                    borderRadius: radii.pill,
                  },
                ]}
              >
                <Text
                  style={[styles.presetText, { color: colors.textSecondary }]}
                >
                  +{rupees}
                </Text>
              </Pressable>
            ))}
            <Pressable
              onPress={() => setBuf("")}
              style={({ pressed }) => [
                styles.presetPill,
                {
                  backgroundColor: pressed ? keyPressedBg : keyBg,
                  borderColor: colors.separator,
                  borderRadius: radii.pill,
                },
              ]}
            >
              <Text
                style={[styles.presetText, { color: colors.textSecondary }]}
              >
                Clear
              </Text>
            </Pressable>
          </View>

          <View style={styles.grid}>
            {KEYPAD_KEYS.map((k) => (
              <Pressable
                key={k}
                onPress={() => handleKey(k)}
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
  presetsRow: {
    flexDirection: "row",
    gap: 6,
    marginBottom: 12,
  },
  presetPill: {
    flex: 1,
    height: 30,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  presetText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 12,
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
