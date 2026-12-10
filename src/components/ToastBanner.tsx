import { useEffect, useRef } from "react";
import { Animated, Pressable, StyleSheet, Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { StatusDot, type StatusDotTone } from "@/components/ui/StatusDot";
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

  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(8)).current;
  const scale = useRef(new Animated.Value(0.96)).current;

  useEffect(() => {
    if (!toast) {
      return;
    }

    opacity.setValue(0);
    translateY.setValue(8);
    scale.setValue(0.96);

    Animated.parallel([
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
    ]).start();

    const timer = setTimeout(() => {
      dismissToast();
    }, AUTO_DISMISS_MS);

    return () => clearTimeout(timer);
  }, [toast, dismissToast, opacity, translateY, scale]);

  if (!toast) {
    return null;
  }

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.wrapper,
        {
          bottom: Math.max(insets.bottom, 16) + bottomOffset,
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
            borderRadius: radii.pill,
          },
        ]}
        accessibilityRole="alert"
      >
        <StatusDot size={7} tone={TONE_DOT_MAP[toast.tone]} />
        <Text
          style={[styles.message, { color: colors.bg }]}
          numberOfLines={1}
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
    gap: 6,
    maxWidth: "100%",
    paddingHorizontal: 14,
    paddingVertical: 7,
    shadowColor: "#000000",
    shadowOpacity: 0.16,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  message: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 12.5,
    letterSpacing: -0.1,
    flexShrink: 1,
  },
});
