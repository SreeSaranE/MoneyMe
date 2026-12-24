import { useEffect, useMemo, type ComponentProps } from "react";
import {
  Geist_300Light,
  Geist_400Regular,
  Geist_500Medium,
  Geist_600SemiBold,
  Geist_700Bold,
} from "@expo-google-fonts/geist";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import { ShareIntentProvider } from "expo-share-intent";
import { AppState, View } from "react-native";
import { KeyboardProvider } from "react-native-keyboard-controller";

import { ToastBanner } from "@/components/ToastBanner";
import {
  BottomSheetPortalHost,
  BottomSheetPortalProvider,
  ConfirmDialogHost,
  ConfirmDialogProvider,
} from "@/components/ui";
import { ShareIntentListener } from "@/features/share-intake/ShareIntentListener";
import { useReduceMotion } from "@/hooks/useReduceMotion";
import { useTransactionStore } from "@/store/useTransactionStore";
import { ThemeProvider, useTheme } from "@/theme";

type RawStackScreenOptions = ComponentProps<typeof Stack>["screenOptions"];
type StackScreenOptions = Exclude<
  RawStackScreenOptions,
  ((...args: never[]) => unknown) | undefined
>;

function RootNavigator() {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const onboardingCompleted = useTransactionStore((s) => s.onboardingCompleted);
  const initError = useTransactionStore((s) => s.initError);

  const isBootstrapped = onboardingCompleted !== null || initError !== null;
  const showApp = onboardingCompleted !== false || initError !== null;

  useEffect(() => {
    let prevState = AppState.currentState;
    const sub = AppState.addEventListener("change", (nextState) => {
      const enteringBackground =
        prevState !== "background" && nextState === "background";
      const resumingFromBackground =
        prevState === "background" && nextState === "active";
      if (enteringBackground || resumingFromBackground) {
        useTransactionStore.getState().applyStartupBalancePrivacy();
      }
      if (resumingFromBackground) {
        useTransactionStore.getState().runDueAutoLogRecurring();
      }
      prevState = nextState;
    });
    return () => {
      sub.remove();
    };
  }, []);

  const screenOptions = useMemo<StackScreenOptions>(
    () => ({
      headerShown: false,
      animation: reduceMotion ? "none" : "slide_from_right",
      contentStyle: { backgroundColor: colors.canvas },
    }),
    [colors.canvas, reduceMotion]
  );

  const fadeScreenOptions = useMemo<StackScreenOptions>(
    () => ({
      animation: reduceMotion ? "none" : "fade",
      ...(reduceMotion ? null : { animationDuration: 240 }),
    }),
    [reduceMotion]
  );

  const formScreenOptions = useMemo<StackScreenOptions>(
    () => ({
      animation: reduceMotion ? "none" : "fade_from_bottom",
      ...(reduceMotion ? null : { animationDuration: 240 }),
    }),
    [reduceMotion]
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <ShareIntentListener />
      {!isBootstrapped ? null : (
        <Stack screenOptions={screenOptions}>
          <Stack.Protected guard={showApp} redirectTo="(onboarding)">
            <Stack.Screen name="(tabs)" options={fadeScreenOptions} />
            <Stack.Screen name="accounts" />
            <Stack.Screen name="settings" />
            <Stack.Screen name="transactions" />
            <Stack.Screen name="manage-accounts" />
            <Stack.Screen name="recurring" />
            <Stack.Screen name="recurring-form" options={formScreenOptions} />
            <Stack.Screen name="transaction-form" options={formScreenOptions} />
            <Stack.Screen name="self-transfer" options={formScreenOptions} />
          </Stack.Protected>
          <Stack.Protected guard={!showApp} redirectTo="(tabs)">
            <Stack.Screen name="(onboarding)" options={fadeScreenOptions} />
          </Stack.Protected>
        </Stack>
      )}
      <BottomSheetPortalHost />
      <ConfirmDialogHost />
      <ToastBanner />
    </View>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Geist_300Light,
    Geist_400Regular,
    Geist_500Medium,
    Geist_600SemiBold,
    Geist_700Bold,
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
      <KeyboardProvider statusBarTranslucent navigationBarTranslucent>
        <ThemeProvider>
          <BottomSheetPortalProvider>
            <ConfirmDialogProvider>
              <RootNavigator />
            </ConfirmDialogProvider>
          </BottomSheetPortalProvider>
        </ThemeProvider>
      </KeyboardProvider>
    </ShareIntentProvider>
  );
}
