import { useRef, useState, type ComponentRef } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";

import { PillButton, PlusIcon, SectionLabel } from "@/components/ui";
import { AccountChip } from "@/features/onboarding/AccountChip";
import {
  BANK_ACCOUNT_PRESETS,
  MAX_CUSTOM_ACCOUNT_LENGTH,
  PAYMENT_METHOD_PRESETS,
} from "@/features/onboarding/accountsCatalog";
import { useOnboarding } from "@/features/onboarding/OnboardingContext";
import { PrimaryButton, StepShell } from "@/features/onboarding/StepShell";
import { FONT_FAMILY, SPACING, useTheme } from "@/theme";

export default function AccountsScreen() {
  const router = useRouter();
  const { colors, radii } = useTheme();
  const { selectedAccounts, customAccounts, toggleAccount, addCustom } =
    useOnboarding();

  const [addingCustom, setAddingCustom] = useState(false);
  const [customInput, setCustomInput] = useState("");
  const [customError, setCustomError] = useState<string | null>(null);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);

  const count = selectedAccounts.length;
  const buttonLabel = count >= 2 ? "Sounds good, continue" : "Continue";

  const isSelected = (label: string) =>
    selectedAccounts.some((item) => item.toLowerCase() === label.toLowerCase());

  const handleOpenCustom = () => {
    setAddingCustom((prev) => {
      const next = !prev;
      if (next) {
        setTimeout(() => inputRef.current?.focus(), 60);
      } else {
        setCustomInput("");
        setCustomError(null);
      }
      return next;
    });
  };

  const handleSubmitCustom = () => {
    const res = addCustom(customInput);
    if (res.error) {
      setCustomError(res.error);
      return;
    }
    setCustomInput("");
    setCustomError(null);
    setAddingCustom(false);
  };

  return (
    <StepShell
      step={1}
      title="Where do you spend from?"
      subtitle="Pick the payment apps and bank accounts you use most."
      footer={
        <View style={styles.footerContainer}>
          <Text
            style={[styles.helperText, { color: colors.textSecondary }]}
            accessibilityLiveRegion="polite"
          >
            No worries, you can always change these later!
          </Text>
          <PrimaryButton
            label={buttonLabel}
            disabled={count === 0}
            onPress={() => router.push("/finish")}
          />
        </View>
      }
    >
      <View style={styles.sections}>
        <View style={styles.section}>
          <SectionLabel tight>Payment Methods</SectionLabel>
          <View style={styles.grid}>
            {PAYMENT_METHOD_PRESETS.map((preset) => (
              <AccountChip
                key={preset.label}
                label={preset.label}
                selected={isSelected(preset.label)}
                onPress={toggleAccount}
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
                onPress={toggleAccount}
              />
            ))}
            {customAccounts.map((label) => (
              <AccountChip
                key={label}
                label={label}
                selected
                onPress={toggleAccount}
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
    </StepShell>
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
  footerContainer: {
    gap: SPACING.sm,
    alignItems: "center",
    width: "100%",
  },
  helperText: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 12,
    textAlign: "center",
  },
});
