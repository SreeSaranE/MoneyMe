import {
  Poppins_300Light,
  Poppins_400Regular,
  Poppins_500Medium,
  Poppins_600SemiBold,
  Poppins_700Bold,
} from "@expo-google-fonts/poppins";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import { ShareIntentProvider } from "expo-share-intent";
import { View } from "react-native";

import { ToastBanner } from "@/components/ToastBanner";
import { ShareIntentListener } from "@/features/share-intake/ShareIntentListener";
import { useTransactionStore } from "@/store/useTransactionStore";
import { ThemeProvider, useTheme } from "@/theme";

function RootNavigator() {
  const { colors } = useTheme();
  const onboardingCompleted = useTransactionStore((s) => s.onboardingCompleted);
  const initError = useTransactionStore((s) => s.initError);

  const isBootstrapped = onboardingCompleted !== null || initError !== null;
  const showApp = onboardingCompleted !== false || initError !== null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ShareIntentListener />
      {!isBootstrapped ? null : (
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.bg },
          }}
        >
          <Stack.Protected guard={showApp} redirectTo="/welcome">
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="categories" />
            <Stack.Screen name="probe" />
            <Stack.Screen name="transaction-form" />
          </Stack.Protected>
          <Stack.Protected guard={!showApp} redirectTo="/">
            <Stack.Screen name="(onboarding)" />
          </Stack.Protected>
        </Stack>
      )}
      <ToastBanner />
    </View>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Poppins_300Light,
    Poppins_400Regular,
    Poppins_500Medium,
    Poppins_600SemiBold,
    Poppins_700Bold,
  });

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <ShareIntentProvider
      options={{
        debug: __DEV__,
        resetOnBackground: false,
      }}
    >
      <ThemeProvider>
        <RootNavigator />
      </ThemeProvider>
    </ShareIntentProvider>
  );
}
