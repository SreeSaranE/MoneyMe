import { useEffect } from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  useTransactionStore,
  type ToastTone,
} from "@/store/useTransactionStore";

const TONE_STYLES: Record<ToastTone, { bg: string; text: string }> = {
  success: { bg: "#14532D", text: "#F0FDF4" },
  info: { bg: "#0F172A", text: "#F8FAFC" },
  warning: { bg: "#92400E", text: "#FFFBEB" },
  error: { bg: "#991B1B", text: "#FEF2F2" },
};

const AUTO_DISMISS_MS = 4000;

export function ToastBanner() {
  const toast = useTransactionStore((s) => s.toast);
  const dismissToast = useTransactionStore((s) => s.dismissToast);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!toast) {
      return;
    }
    const timer = setTimeout(() => {
      dismissToast();
    }, AUTO_DISMISS_MS);

    return () => clearTimeout(timer);
  }, [toast, dismissToast]);

  if (!toast) {
    return null;
  }

  const palette = TONE_STYLES[toast.tone];

  return (
    <Pressable
      onPress={dismissToast}
      style={[
        styles.container,
        {
          bottom: Math.max(insets.bottom, 16) + 12,
          backgroundColor: palette.bg,
        },
      ]}
      accessibilityRole="alert"
    >
      <Text style={[styles.message, { color: palette.text }]}>
        {toast.message}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    left: 16,
    right: 16,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    shadowColor: "#000000",
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
    zIndex: 100,
  },
  message: {
    fontSize: 14,
    fontWeight: "600",
    lineHeight: 20,
  },
});
