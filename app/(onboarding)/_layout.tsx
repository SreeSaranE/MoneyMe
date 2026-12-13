import { useMemo } from "react";
import { View } from "react-native";
import { Stack } from "expo-router";

import { DEFAULT_ONBOARDING_ACCOUNTS } from "@/features/onboarding/accountsCatalog";
import { OnboardingProvider } from "@/features/onboarding/OnboardingContext";
import { OnboardingTopBar } from "@/features/onboarding/OnboardingTopBar";
import { useTransactionStore } from "@/store/useTransactionStore";
import { useTheme } from "@/theme";

export default function OnboardingLayout() {
  const { colors } = useTheme();
  const accounts = useTransactionStore((s) => s.accounts);
  const hasSavedAccounts = useTransactionStore((s) => s.hasSavedAccounts);

  const initialAccounts = useMemo(
    () => (hasSavedAccounts ? accounts : DEFAULT_ONBOARDING_ACCOUNTS),
    [hasSavedAccounts, accounts]
  );

  return (
    <OnboardingProvider initialAccounts={initialAccounts}>
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <Stack
          screenOptions={{
            headerShown: false,
            animation: "slide_from_right",
            contentStyle: { backgroundColor: colors.bg },
          }}
        />
        <OnboardingTopBar />
      </View>
    </OnboardingProvider>
  );
}
