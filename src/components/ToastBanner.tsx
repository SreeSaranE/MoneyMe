import { useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router } from "expo-router";
import { useReanimatedKeyboardAnimation } from "react-native-keyboard-controller";
import Reanimated, {
  useAnimatedStyle,
  useDerivedValue,
  withSpring,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { StatusDot, type StatusDotTone } from "@/components/ui/StatusDot";
import { useReduceMotion } from "@/hooks/useReduceMotion";
import {
  useTransactionStore,
  type ToastMessage,
  type ToastTone,
} from "@/store/useTransactionStore";
import { FONT_FAMILY, useTheme } from "@/theme";

const TONE_DOT_MAP: Record<ToastTone, StatusDotTone> = {
  success: "success",
  info: "accent",
  warning: "warning",
  error: "danger",
};

const AUTO_DISMISS_MS = 2400;
const ACTION_AUTO_DISMISS_MS = 4500;
const ENTER_DURATION_MS = 180;
const EXIT_DURATION_MS = 140;

export function ToastBanner({ bottomOffset = 16 }: { bottomOffset?: number }) {
  const toast = useTransactionStore((s) => s.toast);
  const dismissToast = useTransactionStore((s) => s.dismissToast);
  const undoLastDelete = useTransactionStore((s) => s.undoLastDelete);
  const insets = useSafeAreaInsets();
  const { colors, isDark, radii } = useTheme();
  const reduceMotion = useReduceMotion();
  const baseBottom = Math.max(insets.bottom, 16) + bottomOffset;
  const { height: kbHeight } = useReanimatedKeyboardAnimation();
  const smoothKbHeight = useDerivedValue(() => {
    const target = Math.abs(kbHeight.value);
    return reduceMotion
      ? target
      : withSpring(target, {
          damping: 26,
          stiffness: 260,
          mass: 0.85,
          overshootClamping: false,
        });
  }, [reduceMotion]);
  const keyboardShiftStyle = useAnimatedStyle(() => {
    const targetBottom = Math.max(0, smoothKbHeight.value) + 16;
    const shift = Math.max(0, targetBottom - baseBottom);
    return { transform: [{ translateY: -shift }] };
  }, [baseBottom]);
  const [renderedToast, setRenderedToast] = useState<ToastMessage | null>(toast);
  const renderedToastRef = useRef<ToastMessage | null>(toast);
  renderedToastRef.current = renderedToast;

  const progress = useRef(new Animated.Value(toast ? 1 : 0)).current;

  useEffect(() => {
    if (toast) {
      setRenderedToast(toast);
      progress.stopAnimation();

      let enterAnim: Animated.CompositeAnimation | null = null;
      if (reduceMotion) {
        progress.setValue(1);
      } else {
        progress.setValue(0);
        enterAnim = Animated.timing(progress, {
          toValue: 1,
          duration: ENTER_DURATION_MS,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        });
        enterAnim.start();
      }

      const dismissDelay = toast.action
        ? ACTION_AUTO_DISMISS_MS
        : AUTO_DISMISS_MS;
      const timer = setTimeout(() => {
        dismissToast();
      }, dismissDelay);

      return () => {
        clearTimeout(timer);
        enterAnim?.stop();
      };
    }

    if (!renderedToastRef.current) {
      return;
    }

    progress.stopAnimation();

    if (reduceMotion) {
      progress.setValue(0);
      setRenderedToast(null);
      return;
    }

    const exitAnim = Animated.timing(progress, {
      toValue: 0,
      duration: EXIT_DURATION_MS,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    });
    exitAnim.start(({ finished }) => {
      if (finished) {
        setRenderedToast(null);
      }
    });
    return () => {
      exitAnim.stop();
    };
  }, [toast, reduceMotion, dismissToast, progress]);

  useEffect(() => {
    return () => {
      progress.stopAnimation();
    };
  }, [progress]);

  const activeToast = toast ?? renderedToast;
  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [8, 0],
  });
  const scale = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.96, 1],
  });

  const handleActionPress = () => {
    const action = activeToast?.action;
    if (!action || !toast) {
      return;
    }
    if (action.kind === "undo_delete") {
      undoLastDelete();
      return;
    }
    if (action.kind === "open_categories_rules") {
      dismissToast();
      router.navigate({
        pathname: "/",
        params: { tab: "categories", expandRules: "1" },
      });
    }
  };

  return (
    <View
      pointerEvents="box-none"
      collapsable={false}
      style={styles.anchor}
    >
      {activeToast ? (
        <Reanimated.View
          pointerEvents="box-none"
          style={[
            styles.wrapper,
            { bottom: baseBottom },
            keyboardShiftStyle,
          ]}
        >
          <Animated.View
            pointerEvents="box-none"
            style={[
              styles.toastAnimator,
              {
                opacity: progress,
                transform: [{ translateY }, { scale }],
              },
            ]}
          >
            <Pressable
              onPress={dismissToast}
              disabled={!toast}
              style={[
                styles.container,
                {
                  backgroundColor: colors.inkIsland,
                  borderRadius: radii.lg,
                  borderCurve: "continuous",
                },
              ]}
              accessibilityRole="alert"
            >
              <StatusDot size={7} tone={TONE_DOT_MAP[activeToast.tone]} />
              <Text
                style={[styles.message, { color: colors.inkIslandText }]}
                numberOfLines={2}
              >
                {activeToast.message}
              </Text>
              {activeToast.action ? (
                <Pressable
                  onPress={handleActionPress}
                  disabled={!toast}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel={activeToast.action.label}
                  style={({ pressed }) => [
                    styles.actionBtn,
                    {
                      borderRadius: radii.pill,
                      backgroundColor: isDark
                        ? "rgba(11, 12, 16, 0.14)"
                        : "rgba(255, 255, 255, 0.18)",
                      opacity: pressed ? 0.72 : 1,
                    },
                  ]}
                >
                  <Text style={[styles.actionText, { color: colors.inkIslandText }]}>
                    {activeToast.action.label}
                  </Text>
                </Pressable>
              ) : null}
            </Pressable>
          </Animated.View>
        </Reanimated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  anchor: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 1000,
  },
  wrapper: {
    position: "absolute",
    left: 16,
    right: 16,
    alignItems: "center",
    zIndex: 1000,
  },
  toastAnimator: {
    maxWidth: "100%",
    alignItems: "center",
  },
  container: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    maxWidth: "100%",
    paddingHorizontal: 14,
    paddingVertical: 9,
    boxShadow: "0px 4px 10px rgba(0, 0, 0, 0.16)",
  },
  message: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: -0.1,
    flexShrink: 1,
  },
  actionBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginLeft: 2,
    flexShrink: 0,
  },
  actionText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 12.5,
    lineHeight: 16,
  },
});
