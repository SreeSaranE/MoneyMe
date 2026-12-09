import { useEffect, useRef } from "react";
import { Animated, Pressable, StyleSheet, Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { StatusDot, type StatusDotTone } from "@/components/ui/StatusDot";
import {
  useTransactionStore,
  type ToastTone,
} from "@/store/useTransactionStore";
import { useTheme } from "@/theme";

const TONE_DOT_MAP: Record<ToastTone, StatusDotTone> = {
  success: "success",
  info: "accent",
  warning: "warning",
  error: "danger",
};

const AUTO_DISMISS_MS = 4000;

export function ToastBanner({ bottomOffset = 76 }: { bottomOffset?: number }) {
  const toast = useTransactionStore((s) => s.toast);
  const dismissToast = useTransactionStore((s) => s.dismissToast);
  const insets = useSafeAreaInsets();
  const { colors, radii } = useTheme();

  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(10)).current;

  useEffect(() => {
    if (!toast) {
      return;
    }

    opacity.setValue(0);
    translateY.setValue(10);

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
    ]).start();

    const timer = setTimeout(() => {
      dismissToast();
    }, AUTO_DISMISS_MS);

    return () => clearTimeout(timer);
  }, [toast, dismissToast, opacity, translateY]);

  if (!toast) {
    return null;
  }

  return (
    <Animated.View
      style={[
        styles.wrapper,
        {
          bottom: Math.max(insets.bottom, 16) + bottomOffset,
          opacity,
          transform: [{ translateY }],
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
          },
        ]}
        accessibilityRole="alert"
      >
        <StatusDot size={8} tone={TONE_DOT_MAP[toast.tone]} />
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
    zIndex: 100,
  },
  container: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 11,
    shadowColor: "#000000",
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  message: {
    flex: 1,
    fontSize: 13,
    fontWeight: "500",
    lineHeight: 18,
  },
});
