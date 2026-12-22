import { useCallback, useRef } from "react";
import { Keyboard, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";

import { AccountSelectorGrid } from "@/components/AccountSelectorGrid";
import { useOnboarding } from "@/features/onboarding/OnboardingContext";
import { PrimaryButton, StepShell } from "@/features/onboarding/StepShell";
import { FONT_FAMILY, SPACING, useTheme } from "@/theme";

export default function AccountsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { selectedAccounts, toggleAccount, addCustom } = useOnboarding();
  const navigatingRef = useRef(false);

  useFocusEffect(
    useCallback(() => {
      navigatingRef.current = false;
    }, [])
  );

  const count = selectedAccounts.length;
  const buttonLabel = count >= 2 ? "Sounds good, continue" : "Continue";

  const handleContinue = () => {
    if (count === 0 || navigatingRef.current) {
      return;
    }
    navigatingRef.current = true;
    Keyboard.dismiss();
    router.push("/name");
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
            onPress={handleContinue}
          />
        </View>
      }
    >
      <AccountSelectorGrid
        variant="cards"
        selectedAccounts={selectedAccounts}
        onToggleAccount={toggleAccount}
        onAddCustom={addCustom}
      />
    </StepShell>
  );
}

const styles = StyleSheet.create({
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
