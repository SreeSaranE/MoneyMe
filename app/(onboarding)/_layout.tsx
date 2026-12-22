import { useMemo } from "react";
import { View } from "react-native";
import { Stack } from "expo-router";

import { DEFAULT_ONBOARDING_ACCOUNTS } from "@/features/onboarding/accountsCatalog";
import { OnboardingProvider } from "@/features/onboarding/OnboardingContext";
import { OnboardingTopBar } from "@/features/onboarding/OnboardingTopBar";
import { useReduceMotion } from "@/hooks/useReduceMotion";
import { useTransactionStore } from "@/store/useTransactionStore";
import { useTheme } from "@/theme";

export const unstable_settings = {
  anchor: "welcome",
};

export default function OnboardingLayout() {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const accounts = useTransactionStore((s) => s.accounts);
  const hasSavedAccounts = useTransactionStore((s) => s.hasSavedAccounts);
  const userName = useTransactionStore((s) => s.userName);

  const initialAccounts = useMemo(
    () => (hasSavedAccounts ? accounts : DEFAULT_ONBOARDING_ACCOUNTS),
    [hasSavedAccounts, accounts]
  );

  return (
    <OnboardingProvider
      initialAccounts={initialAccounts}
      initialUserName={userName}
    >
      <View style={{ flex: 1, backgroundColor: colors.canvas }}>
        <Stack
          screenOptions={{
            headerShown: false,
            animation: reduceMotion ? "none" : "ios_from_right",
            ...(reduceMotion ? null : { animationDuration: 260 }),
            contentStyle: { backgroundColor: colors.canvas },
          }}
        />
        <OnboardingTopBar />
      </View>
    </OnboardingProvider>
  );
}
