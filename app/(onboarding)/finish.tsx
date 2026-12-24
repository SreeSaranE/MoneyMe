import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { AccountLogo, StatusDot, useConfirmDialog } from "@/components/ui";
import { useOnboarding } from "@/features/onboarding/OnboardingContext";
import { PrimaryButton, StepShell } from "@/features/onboarding/StepShell";
import { formatFinishHeading } from "@/features/onboarding/steps";
import { useTransactionStore } from "@/store/useTransactionStore";
import { FONT_FAMILY, SPACING, useTheme } from "@/theme";

export default function FinishScreen() {
  const { colors, isDark, radii } = useTheme();
  const { confirm } = useConfirmDialog();
  const { selectedAccounts, userName } = useOnboarding();
  const completeOnboarding = useTransactionStore((s) => s.completeOnboarding);
  const [saving, setSaving] = useState(false);
  const cardShadow = isDark ? undefined : styles.lightCardShadow;
  const heading = formatFinishHeading(userName);

  const handleStart = () => {
    setSaving(true);
    const ok = completeOnboarding(selectedAccounts, userName);
    if (!ok) {
      setSaving(false);
      confirm({
        title: "Could not save",
        message: "Something went wrong saving your setup. Please try again.",
        actions: [{ label: "OK", tone: "primary" }],
      });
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
          {heading}
        </Text>
      }
      subtitle="MoneyMe is ready on your device. Share any Google Pay receipt screenshot or add an entry from your home screen offline."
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
      <View
        style={[
          styles.card,
          cardShadow,
          {
            backgroundColor: colors.card,
            borderColor: colors.cardBorderSoft,
          },
        ]}
      >
        <View style={styles.cardHead}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>
            Your accounts
          </Text>
          <Text style={[styles.cardMeta, { color: colors.textSecondary }]}>
            {`${selectedAccounts.length}`}
          </Text>
        </View>
        <View style={styles.accountsWrap}>
          {selectedAccounts.map((acc) => (
            <View
              key={acc}
              style={[
                styles.accountTag,
                {
                  backgroundColor: colors.surface,
                  borderRadius: radii.pill,
                },
              ]}
            >
              <AccountLogo name={acc} size={18} shape="circle" />
              <Text
                style={[styles.accountTagText, { color: colors.text }]}
                numberOfLines={1}
              >
                {acc}
              </Text>
            </View>
          ))}
        </View>
      </View>

      <View
        style={[
          styles.notice,
          cardShadow,
          {
            backgroundColor: colors.card,
            borderColor: colors.cardBorderSoft,
          },
        ]}
      >
        <View style={styles.noticeDot}>
          <StatusDot size={8} color={colors.accentGreen} />
        </View>
        <Text style={[styles.noticeText, { color: colors.text }]}>
          100% offline — your data never leaves this phone. You can update your
          name in Settings and manage accounts anytime in Accounts.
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
  accountsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  accountTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 6,
    paddingLeft: 7,
    paddingRight: 11,
  },
  accountTagText: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 13,
    lineHeight: 18,
  },
  notice: {
    borderRadius: 24,
    borderWidth: 1,
    borderCurve: "continuous",
    flexDirection: "row",
    gap: 12,
    padding: 18,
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
