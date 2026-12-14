import { useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";

import { StatusDot } from "@/components/ui";
import { useOnboarding } from "@/features/onboarding/OnboardingContext";
import { PrimaryButton, StepShell } from "@/features/onboarding/StepShell";
import { useTransactionStore } from "@/store/useTransactionStore";
import { FONT_FAMILY, SPACING, useTheme } from "@/theme";

export default function FinishScreen() {
  const { colors, radii } = useTheme();
  const { selectedAccounts, userName } = useOnboarding();
  const completeOnboarding = useTransactionStore((s) => s.completeOnboarding);
  const [saving, setSaving] = useState(false);

  const handleStart = () => {
    setSaving(true);
    const ok = completeOnboarding(selectedAccounts, userName);
    if (!ok) {
      setSaving(false);
      Alert.alert(
        "Could not save",
        "Something went wrong saving your setup. Please try again."
      );
    }
  };

  return (
    <StepShell
      step={3}
      title={
        <Text
          style={[styles.title, { color: colors.text }]}
          accessibilityRole="header"
        >
          {"That's it!\nYou're all set."}
        </Text>
      }
      subtitle="MoneyMe is ready on your device. Share any Google Pay receipt screenshot or tap + to record an entry offline."
      footer={
        <View style={styles.footerContainer}>
          <Text style={[styles.happyNote, { color: colors.textSecondary }]}>
            Happy tracking!
          </Text>
          <PrimaryButton
            label="Start tracking"
            onPress={handleStart}
            loading={saving}
          />
        </View>
      }
    >
      <Text style={[styles.accountsList, { color: colors.textSecondary }]}>
        {selectedAccounts.join(" · ")}
      </Text>

      <View
        style={[
          styles.notice,
          {
            backgroundColor: colors.surface,
            borderRadius: radii.md,
          },
        ]}
      >
        <View style={styles.noticeDot}>
          <StatusDot size={8} tone="success" />
        </View>
        <Text style={[styles.noticeText, { color: colors.text }]}>
          100% offline — your data never leaves this phone. You can update your
          name and accounts anytime in Settings.
        </Text>
      </View>
    </StepShell>
  );
}

const styles = StyleSheet.create({
  title: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 28,
    lineHeight: 36,
    letterSpacing: -0.5,
  },
  accountsList: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 15,
    lineHeight: 22,
    marginVertical: SPACING.xs,
  },
  notice: {
    flexDirection: "row",
    gap: SPACING.md,
    padding: 14,
    borderCurve: "continuous",
    alignItems: "flex-start",
  },
  noticeDot: {
    paddingTop: 5,
  },
  noticeText: {
    flex: 1,
    fontFamily: FONT_FAMILY.medium,
    fontSize: 13,
    lineHeight: 19,
  },
  footerContainer: {
    gap: SPACING.sm,
    alignItems: "center",
    width: "100%",
  },
  happyNote: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 13,
    lineHeight: 18,
    textAlign: "center",
    marginTop: SPACING.xs,
  },
});
