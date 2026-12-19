import { useEffect, useRef, useState, type ComponentRef } from "react";
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { StatusDot, type StatusDotTone } from "@/components/ui/StatusDot";
import { useAndroidKeyboardOverlap } from "@/hooks/useAndroidKeyboardOverlap";
import { useReduceMotion } from "@/hooks/useReduceMotion";
import {
  useTransactionStore,
  type ToastMessage,
  type ToastTone,
} from "@/store/useTransactionStore";
import { FONT_FAMILY, useTheme } from "@/theme";
import { computeToastBottomOffset } from "@/utils/keyboardAvoidance";

const TONE_DOT_MAP: Record<ToastTone, StatusDotTone> = {
  success: "success",
  info: "accent",
  warning: "warning",
  error: "danger",
};

const AUTO_DISMISS_MS = 2400;
const ENTER_DURATION_MS = 180;
const EXIT_DURATION_MS = 140;

export function ToastBanner({ bottomOffset = 84 }: { bottomOffset?: number }) {
  const toast = useTransactionStore((s) => s.toast);
  const dismissToast = useTransactionStore((s) => s.dismissToast);
  const insets = useSafeAreaInsets();
  const { colors, radii } = useTheme();
  const reduceMotion = useReduceMotion();
  const anchorRef = useRef<ComponentRef<typeof View>>(null);
  const {
    overlap: keyboardOverlap,
    keyboardVisible,
    onLayout: handleAnchorLayout,
  } = useAndroidKeyboardOverlap(anchorRef, true);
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

      const timer = setTimeout(() => {
        dismissToast();
      }, AUTO_DISMISS_MS);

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

  const bottomPosition = computeToastBottomOffset({
    insetBottom: insets.bottom,
    bottomOffset,
    keyboardVisible,
    keyboardOverlap,
  });

  return (
    <View
      ref={anchorRef}
      pointerEvents="box-none"
      collapsable={false}
      style={styles.anchor}
      onLayout={handleAnchorLayout}
    >
      {activeToast ? (
        <Animated.View
          pointerEvents="box-none"
          style={[
            styles.wrapper,
            {
              bottom: bottomPosition,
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
                backgroundColor: colors.text,
                borderRadius: radii.lg,
                borderCurve: "continuous",
              },
            ]}
            accessibilityRole="alert"
          >
            <StatusDot size={7} tone={TONE_DOT_MAP[activeToast.tone]} />
            <Text
              style={[styles.message, { color: colors.bg }]}
              numberOfLines={2}
            >
              {activeToast.message}
            </Text>
          </Pressable>
        </Animated.View>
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
    zIndex: 100,
  },
  wrapper: {
    position: "absolute",
    left: 16,
    right: 16,
    alignItems: "center",
    zIndex: 100,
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
});
