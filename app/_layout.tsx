import { Stack } from "expo-router";
import { ShareIntentProvider } from "expo-share-intent";
import { StatusBar } from "expo-status-bar";
import { View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ToastBanner } from "@/components/ToastBanner";
import { ShareIntentListener } from "@/features/share-intake/ShareIntentListener";

export default function RootLayout() {
  return (
    <ShareIntentProvider
      options={{
        debug: __DEV__,
        resetOnBackground: false,
      }}
    >
      <SafeAreaProvider>
        <StatusBar style="dark" />
        <View style={{ flex: 1 }}>
          <ShareIntentListener />
          <Stack
            screenOptions={{
              headerStyle: { backgroundColor: "#FFFFFF" },
              headerTintColor: "#0F172A",
              headerShadowVisible: false,
            }}
          >
            <Stack.Screen
              name="index"
              options={{ title: "MoneyMe" }}
            />
            <Stack.Screen
              name="transaction-form"
              options={{
                title: "Transaction",
                presentation: "modal",
              }}
            />
            <Stack.Screen
              name="categorize"
              options={{ title: "Categorize Recipients" }}
            />
            <Stack.Screen
              name="summary"
              options={{ title: "Monthly Summary" }}
            />
            <Stack.Screen
              name="categories"
              options={{ title: "Categories" }}
            />
            <Stack.Screen
              name="settings"
              options={{ title: "Backup & Settings" }}
            />
            <Stack.Screen
              name="probe"
              options={{ title: "Share Probe" }}
            />
          </Stack>
          <ToastBanner />
        </View>
      </SafeAreaProvider>
    </ShareIntentProvider>
  );
}
