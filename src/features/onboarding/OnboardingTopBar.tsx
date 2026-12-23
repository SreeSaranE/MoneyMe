import { useEffect, useState } from "react";
import { Animated, Pressable, StyleSheet, View } from "react-native";
import { usePathname, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ArrowLeftIcon } from "@/components/ui";
import { useReduceMotion } from "@/hooks/useReduceMotion";
import { useTheme } from "@/theme";
import { ProgressDots } from "./ProgressDots";
import {
  BAR_HEIGHT,
  ONBOARDING_ROUTES,
  TOTAL_STEPS,
  stepFromPathname,
} from "./steps";

/**
 * Fixed top bar overlay for the onboarding wizard matching FeedMe: stationary
 * during slide transitions, with an easing progress indicator and back fade/scale.
 */
export function OnboardingTopBar() {
  const pathname = usePathname();
  const step = stepFromPathname(pathname);
  const router = useRouter();
  const { colors, radii, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();

  const [anim] = useState(() => new Animated.Value(step > 0 ? 1 : 0));

  useEffect(() => {
    const animation = Animated.timing(anim, {
      toValue: step > 0 ? 1 : 0,
      duration: reduceMotion ? 0 : 200,
      useNativeDriver: true,
    });

    animation.start();

    return () => {
      animation.stop();
    };
  }, [step, anim, reduceMotion]);

  const scale = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.8, 1],
  });

  return (
    <View
      style={[
        styles.container,
        {
          paddingTop: insets.top,
          height: insets.top + BAR_HEIGHT,
        },
      ]}
      pointerEvents="box-none"
    >
      <View style={[styles.row, { paddingHorizontal: spacing.md }]}>
        <View style={styles.side} pointerEvents={step === 0 ? "none" : "auto"}>
          <Animated.View style={{ opacity: anim, transform: [{ scale }] }}>
            <Pressable
              onPress={() => {
                if (router.canGoBack()) {
                  router.back();
                } else if (step > 0) {
                  router.replace(ONBOARDING_ROUTES[step - 1]);
                }
              }}
              disabled={step === 0}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Back"
              accessibilityElementsHidden={step === 0}
              importantForAccessibility={
                step === 0 ? "no-hide-descendants" : "auto"
              }
              style={({ pressed }) => [
                styles.back,
                {
                  borderRadius: radii.pill,
                  backgroundColor: pressed ? colors.surface : "transparent",
                },
              ]}
            >
              <ArrowLeftIcon size={20} color={colors.text} strokeWidth={2} />
            </Pressable>
          </Animated.View>
        </View>

        <ProgressDots step={step} total={TOTAL_STEPS} />

        <View style={styles.side} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 1,
    backgroundColor: "transparent",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    height: BAR_HEIGHT,
  },
  side: {
    width: 44,
  },
  back: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
});
