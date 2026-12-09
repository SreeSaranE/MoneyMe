import { Stack } from "expo-router";
import { ShareIntentProvider } from "expo-share-intent";
import { View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ToastBanner } from "@/components/ToastBanner";
import { ShareIntentListener } from "@/features/share-intake/ShareIntentListener";
import { ThemeProvider, useTheme } from "@/theme";

function RootNavigator() {
  const { colors } = useTheme();

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ShareIntentListener />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="categories" />
        <Stack.Screen name="probe" />
        <Stack.Screen
          name="transaction-form"
          options={{
            presentation: "transparentModal",
            animation: "fade",
            contentStyle: { backgroundColor: "transparent" },
          }}
        />
      </Stack>
      <ToastBanner />
    </View>
  );
}

export default function RootLayout() {
  return (
    <ShareIntentProvider
      options={{
        debug: __DEV__,
        resetOnBackground: false,
      }}
    >
      <SafeAreaProvider>
        <ThemeProvider>
          <RootNavigator />
        </ThemeProvider>
      </SafeAreaProvider>
    </ShareIntentProvider>
  );
}
