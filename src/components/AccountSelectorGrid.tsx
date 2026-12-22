import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
} from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { PillButton, PlusIcon, SectionLabel } from "@/components/ui";
import { AccountChip } from "@/features/onboarding/AccountChip";
import {
  ALL_ACCOUNT_PRESETS,
  BANK_ACCOUNT_PRESETS,
  MAX_CUSTOM_ACCOUNT_LENGTH,
  PAYMENT_METHOD_PRESETS,
} from "@/features/onboarding/accountsCatalog";
import { FONT_FAMILY, SPACING, useTheme } from "@/theme";

const PRESET_LABELS_LOWER = new Set(
  ALL_ACCOUNT_PRESETS.map((preset) => preset.label.toLowerCase())
);

export interface AccountSelectorGridProps {
  selectedAccounts: readonly string[];
  onToggleAccount: (label: string) => void;
  onAddCustom: (rawInput: string) => {
    addedLabel: string | null;
    error: string | null;
  };
  variant?: "plain" | "cards";
}

export function AccountSelectorGrid({
  selectedAccounts,
  onToggleAccount,
  onAddCustom,
  variant = "plain",
}: AccountSelectorGridProps) {
  const { colors, isDark, radii } = useTheme();
  const [addingCustom, setAddingCustom] = useState(false);
  const [customInput, setCustomInput] = useState("");
  const [customError, setCustomError] = useState<string | null>(null);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);

  const customAccounts = useMemo(
    () =>
      selectedAccounts.filter(
        (label) => !PRESET_LABELS_LOWER.has(label.toLowerCase())
      ),
    [selectedAccounts]
  );

  const isSelected = (label: string) =>
    selectedAccounts.some((item) => item.toLowerCase() === label.toLowerCase());

  const selectedPaymentCount = useMemo(
    () =>
      PAYMENT_METHOD_PRESETS.filter((preset) =>
        selectedAccounts.some(
          (item) => item.toLowerCase() === preset.label.toLowerCase()
        )
      ).length,
    [selectedAccounts]
  );

  const selectedBankCount = useMemo(
    () =>
      BANK_ACCOUNT_PRESETS.filter((preset) =>
        selectedAccounts.some(
          (item) => item.toLowerCase() === preset.label.toLowerCase()
        )
      ).length,
    [selectedAccounts]
  );

  useEffect(() => {
    if (!addingCustom) {
      return;
    }
    const timer = setTimeout(() => inputRef.current?.focus(), 60);
    return () => clearTimeout(timer);
  }, [addingCustom]);

  const handleOpenCustom = () => {
    const next = !addingCustom;
    setAddingCustom(next);
    if (!next) {
      setCustomInput("");
      setCustomError(null);
    }
  };

  const handleSubmitCustom = () => {
    const res = onAddCustom(customInput);
    if (res.error) {
      setCustomError(res.error);
      return;
    }
    setCustomInput("");
    setCustomError(null);
    setAddingCustom(false);
  };

  const isCards = variant === "cards";
  const cardShadow = isDark ? undefined : styles.lightCardShadow;
  const cardStyle = isCards
    ? [
        styles.card,
        cardShadow,
        {
          backgroundColor: colors.card,
          borderColor: colors.cardBorderSoft,
        },
      ]
    : styles.section;

  const addDisabled = !customInput.trim();

  return (
    <View style={isCards ? styles.cardSections : styles.sections}>
      <View style={cardStyle}>
        {isCards ? (
          <View style={styles.cardHead}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>
              Payment methods
            </Text>
            <Text style={[styles.cardMeta, { color: colors.textSecondary }]}>
              {`${selectedPaymentCount} of ${PAYMENT_METHOD_PRESETS.length}`}
            </Text>
          </View>
        ) : (
          <SectionLabel tight>Payment Methods</SectionLabel>
        )}
        <View style={styles.grid}>
          {PAYMENT_METHOD_PRESETS.map((preset) => (
            <AccountChip
              key={preset.label}
              label={preset.label}
              selected={isSelected(preset.label)}
              onPress={onToggleAccount}
            />
          ))}
        </View>
      </View>

      <View style={cardStyle}>
        {isCards ? (
          <View style={styles.cardHead}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>
              Banks
            </Text>
            <Text style={[styles.cardMeta, { color: colors.textSecondary }]}>
              {`${selectedBankCount} of ${BANK_ACCOUNT_PRESETS.length}`}
            </Text>
          </View>
        ) : (
          <SectionLabel tight>Banks</SectionLabel>
        )}
        <View style={styles.grid}>
          {BANK_ACCOUNT_PRESETS.map((preset) => (
            <AccountChip
              key={preset.label}
              label={preset.label}
              selected={isSelected(preset.label)}
              onPress={onToggleAccount}
            />
          ))}
        </View>
      </View>

      <View style={cardStyle}>
        {isCards ? (
          <View style={styles.cardHead}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>
              Custom
            </Text>
            {customAccounts.length > 0 ? (
              <Text style={[styles.cardMeta, { color: colors.textSecondary }]}>
                {`${customAccounts.length}`}
              </Text>
            ) : null}
          </View>
        ) : (
          <SectionLabel tight>Custom</SectionLabel>
        )}
        <View style={styles.grid}>
          {customAccounts.map((label) => (
            <AccountChip
              key={label}
              label={label}
              selected
              onPress={onToggleAccount}
            />
          ))}
          <Pressable
            onPress={handleOpenCustom}
            accessibilityRole="button"
            accessibilityLabel="Add custom account"
            style={({ pressed }) => [
              styles.addChip,
              isCards
                ? {
                    backgroundColor: addingCustom
                      ? colors.inkIsland
                      : colors.surface,
                    borderColor: addingCustom
                      ? colors.inkIslandBorder
                      : colors.borderStrong,
                    borderStyle: addingCustom ? "solid" : "dashed",
                    borderRadius: radii.pill,
                    opacity: pressed ? 0.78 : 1,
                  }
                : {
                    backgroundColor: addingCustom
                      ? colors.accentSoft
                      : colors.surface,
                    borderColor: addingCustom
                      ? colors.accent
                      : colors.borderStrong,
                    borderRadius: radii.pill,
                    opacity: pressed ? 0.72 : 1,
                  },
            ]}
          >
            <PlusIcon
              size={14}
              color={
                isCards
                  ? addingCustom
                    ? colors.inkIslandText
                    : colors.text
                  : addingCustom
                    ? colors.accent
                    : colors.text
              }
              strokeWidth={2.2}
            />
            <Text
              style={[
                styles.addChipLabel,
                {
                  color: isCards
                    ? addingCustom
                      ? colors.inkIslandText
                      : colors.text
                    : addingCustom
                      ? colors.accent
                      : colors.text,
                },
              ]}
            >
              Add custom
            </Text>
          </Pressable>
        </View>

        {addingCustom ? (
          <View style={styles.customComposer}>
            <View style={styles.customInputRow}>
              <TextInput
                ref={inputRef}
                value={customInput}
                onChangeText={(text) => {
                  setCustomInput(text);
                  if (customError) {
                    setCustomError(null);
                  }
                }}
                placeholder="e.g. Amazon Pay, Slice, BOB"
                placeholderTextColor={colors.textTertiary}
                maxLength={MAX_CUSTOM_ACCOUNT_LENGTH}
                autoCapitalize="words"
                returnKeyType="done"
                onSubmitEditing={handleSubmitCustom}
                style={[
                  styles.customInput,
                  {
                    backgroundColor: colors.surface,
                    borderColor: customError ? colors.danger : colors.separator,
                    borderRadius: isCards ? radii.pill : radii.sm,
                    color: colors.text,
                    paddingHorizontal: isCards ? 16 : 12,
                  },
                ]}
              />
              {isCards ? (
                <Pressable
                  onPress={handleSubmitCustom}
                  disabled={addDisabled}
                  accessibilityRole="button"
                  accessibilityLabel="Add"
                  accessibilityState={{ disabled: addDisabled }}
                  style={({ pressed }) => [
                    styles.cardAddBtn,
                    {
                      backgroundColor: colors.inkIsland,
                      borderColor: colors.inkIslandBorder,
                      borderWidth: isDark ? 1 : 0,
                      borderRadius: radii.pill,
                      opacity: addDisabled ? 0.4 : pressed ? 0.8 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.cardAddBtnText,
                      { color: colors.inkIslandText },
                    ]}
                  >
                    Add
                  </Text>
                </Pressable>
              ) : (
                <PillButton
                  label="Add"
                  variant="primary"
                  size="md"
                  disabled={addDisabled}
                  onPress={handleSubmitCustom}
                />
              )}
            </View>
            {customError ? (
              <Text
                style={[styles.customError, { color: colors.danger }]}
                accessibilityRole="alert"
              >
                {customError}
              </Text>
            ) : null}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sections: {
    gap: SPACING.lg,
    marginTop: SPACING.xs,
  },
  cardSections: {
    gap: 12,
  },
  lightCardShadow: {
    boxShadow: "0px 1px 2px rgba(10, 10, 11, 0.03)",
  },
  card: {
    borderRadius: 24,
    borderWidth: 1,
    borderCurve: "continuous",
    padding: 18,
    gap: 12,
  },
  cardHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  cardTitle: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 15.5,
    lineHeight: 21,
    letterSpacing: -0.2,
  },
  cardMeta: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12.5,
    lineHeight: 16,
    fontVariant: ["tabular-nums"],
  },
  section: {
    gap: SPACING.sm,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: SPACING.sm,
  },
  addChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    height: 44,
    borderWidth: 1,
    borderStyle: "dashed",
  },
  addChipLabel: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 13.5,
  },
  customComposer: {
    gap: 6,
    marginTop: 4,
  },
  customInputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
  },
  customInput: {
    flex: 1,
    height: 42,
    borderWidth: 1,
    fontFamily: FONT_FAMILY.regular,
    fontSize: 14,
    textAlignVertical: "center",
  },
  cardAddBtn: {
    height: 42,
    paddingHorizontal: 18,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  cardAddBtnText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 13.5,
    lineHeight: 18,
  },
  customError: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 12,
  },
});
