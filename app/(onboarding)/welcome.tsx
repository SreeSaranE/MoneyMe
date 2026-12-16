import { useCallback, useRef } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";

import { PrimaryButton, StepShell } from "@/features/onboarding/StepShell";
import { FONT_FAMILY, SPACING, useTheme } from "@/theme";

export default function WelcomeScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const navigatingRef = useRef(false);

  useFocusEffect(
    useCallback(() => {
      navigatingRef.current = false;
    }, [])
  );

  const handleStart = () => {
    if (navigatingRef.current) {
      return;
    }
    navigatingRef.current = true;
    router.push("/setup-accounts");
  };

  return (
    <StepShell
      step={0}
      title={
        <View style={styles.header}>
          <Text style={[styles.brand, { color: colors.textSecondary }]}>
            MoneyMe
          </Text>
          <Text
            style={[styles.title, { color: colors.text }]}
            accessibilityRole="header"
          >
            {"Track every rupee,\ncompletely offline."}
          </Text>
        </View>
      }
      subtitle="No bank logins, no cloud, no ads. Share any Google Pay screenshot to log expenses automatically—100% private on your device."
      footer={
        <PrimaryButton label="Let's get started" onPress={handleStart} />
      }
    >
      <View style={styles.spacer} />
    </StepShell>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: SPACING.xs,
  },
  brand: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 14,
    letterSpacing: 0.5,
  },
  title: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 28,
    lineHeight: 36,
    letterSpacing: -0.5,
    marginTop: SPACING.xs,
  },
  spacer: {
    flex: 1,
  },
});
