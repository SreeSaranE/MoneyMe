import { useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
} from "react-native";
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
const ENTER_DURATION_MS = 180;
const EXIT_DURATION_MS = 140;

export function ToastBanner({ bottomOffset = 78 }: { bottomOffset?: number }) {
  const toast = useTransactionStore((s) => s.toast);
  const dismissToast = useTransactionStore((s) => s.dismissToast);
  const insets = useSafeAreaInsets();
  const { colors, radii } = useTheme();
  const reduceMotion = useReduceMotion();
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [renderedToast, setRenderedToast] = useState<ToastMessage | null>(toast);
  const renderedToastRef = useRef<ToastMessage | null>(toast);
  renderedToastRef.current = renderedToast;

  const progress = useRef(new Animated.Value(toast ? 1 : 0)).current;

  useEffect(() => {
    const showSub = Keyboard.addListener("keyboardDidShow", (e) => {
      setKeyboardHeight(e.endCoordinates.height);
    });
    const hideSub = Keyboard.addListener("keyboardDidHide", () => {
      setKeyboardHeight(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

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
  if (!activeToast) {
    return null;
  }

  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [8, 0],
  });
  const scale = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.96, 1],
  });

  const bottomPosition = Math.max(
    Math.max(insets.bottom, 16) + bottomOffset,
    keyboardHeight > 0 ? keyboardHeight + 16 : 0
  );

  return (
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
  );
}

const styles = StyleSheet.create({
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
    shadowColor: "#000000",
    shadowOpacity: 0.16,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  message: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: -0.1,
    flexShrink: 1,
  },
});
