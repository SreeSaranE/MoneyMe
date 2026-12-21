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
}

export function AccountSelectorGrid({
  selectedAccounts,
  onToggleAccount,
  onAddCustom,
}: AccountSelectorGridProps) {
  const { colors, radii } = useTheme();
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

  return (
    <View style={styles.sections}>
      <View style={styles.section}>
        <SectionLabel tight>Payment Methods</SectionLabel>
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

      <View style={styles.section}>
        <SectionLabel tight>Banks</SectionLabel>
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

      <View style={styles.section}>
        <SectionLabel tight>Custom</SectionLabel>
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
              {
                backgroundColor: addingCustom
                  ? colors.accentSoft
                  : colors.surface,
                borderColor: addingCustom ? colors.accent : colors.borderStrong,
                borderRadius: radii.pill,
                opacity: pressed ? 0.72 : 1,
              },
            ]}
          >
            <PlusIcon
              size={14}
              color={addingCustom ? colors.accent : colors.text}
              strokeWidth={2.2}
            />
            <Text
              style={[
                styles.addChipLabel,
                { color: addingCustom ? colors.accent : colors.text },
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
                    borderColor: customError
                      ? colors.danger
                      : colors.separator,
                    borderRadius: radii.sm,
                    color: colors.text,
                  },
                ]}
              />
              <PillButton
                label="Add"
                variant="primary"
                size="md"
                disabled={!customInput.trim()}
                onPress={handleSubmitCustom}
              />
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
    paddingHorizontal: 12,
    fontFamily: FONT_FAMILY.regular,
    fontSize: 14,
    textAlignVertical: "center",
  },
  customError: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 12,
  },
});
