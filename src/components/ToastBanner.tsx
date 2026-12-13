import { useEffect, useRef, useState } from "react";
import { Animated, Keyboard, Pressable, StyleSheet, Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { StatusDot, type StatusDotTone } from "@/components/ui/StatusDot";
import { useReduceMotion } from "@/hooks/useReduceMotion";
import {
  useTransactionStore,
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

export function ToastBanner({ bottomOffset = 78 }: { bottomOffset?: number }) {
  const toast = useTransactionStore((s) => s.toast);
  const dismissToast = useTransactionStore((s) => s.dismissToast);
  const insets = useSafeAreaInsets();
  const { colors, radii } = useTheme();
  const reduceMotion = useReduceMotion();
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(8)).current;
  const scale = useRef(new Animated.Value(0.96)).current;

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
    if (!toast) {
      return;
    }

    let anim: Animated.CompositeAnimation | null = null;
    if (reduceMotion) {
      opacity.setValue(1);
      translateY.setValue(0);
      scale.setValue(1);
    } else {
      opacity.setValue(0);
      translateY.setValue(8);
      scale.setValue(0.96);

      anim = Animated.parallel([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 180,
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: 0,
          duration: 180,
          useNativeDriver: true,
        }),
        Animated.timing(scale, {
          toValue: 1,
          duration: 180,
          useNativeDriver: true,
        }),
      ]);
      anim.start();
    }

    const timer = setTimeout(() => {
      dismissToast();
    }, AUTO_DISMISS_MS);

    return () => {
      clearTimeout(timer);
      anim?.stop();
    };
  }, [toast, reduceMotion, dismissToast, opacity, translateY, scale]);

  if (!toast) {
    return null;
  }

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
          opacity,
          transform: [{ translateY }, { scale }],
        },
      ]}
    >
      <Pressable
        onPress={dismissToast}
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
        <StatusDot size={7} tone={TONE_DOT_MAP[toast.tone]} />
        <Text
          style={[styles.message, { color: colors.bg }]}
          numberOfLines={2}
        >
          {toast.message}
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
