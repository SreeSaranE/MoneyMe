import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import { KeyboardAwareView } from "@/components/ui/KeyboardAwareView";
import { FONT_FAMILY, SPACING, useTheme } from "@/theme";
import { OnboardingIllustration } from "./OnboardingIllustration";
import { BAR_HEIGHT } from "./steps";

interface StepShellProps {
  step: number;
  title?: ReactNode;
  subtitle?: string;
  children: ReactNode;
  footer: ReactNode;
}

/**
 * Common wizard frame matching FeedMe's onboarding layout:
 * full-bleed SVG curve backdrop, top-padded scroll area, and bottom-pinned CTA.
 */
export function StepShell({
  step,
  title,
  subtitle,
  children,
  footer,
}: StepShellProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.flex, { backgroundColor: colors.canvas }]}>
      <OnboardingIllustration step={step} />

      <SafeAreaView style={styles.flex} edges={["bottom", "left", "right"]}>
        <KeyboardAwareView
          style={[styles.flex, { paddingTop: insets.top + BAR_HEIGHT }]}
        >
          <ScrollView
            style={styles.flex}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {title ? (
              typeof title === "string" ? (
                <Text
                  style={[styles.title, { color: colors.text }]}
                  accessibilityRole="header"
                >
                  {title}
                </Text>
              ) : (
                title
              )
            ) : null}
            {subtitle ? (
              <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
                {subtitle}
              </Text>
            ) : null}
            {children}
          </ScrollView>

          <View style={styles.footer}>{footer}</View>
        </KeyboardAwareView>
      </SafeAreaView>
    </View>
  );
}

interface ButtonProps {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
}

export function PrimaryButton({
  label,
  onPress,
  disabled,
  loading,
}: ButtonProps) {
  const { colors, isDark, radii } = useTheme();
  const inactive = disabled || loading;

  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      style={({ pressed }) => [
        styles.primary,
        {
          backgroundColor: colors.inkIsland,
          borderColor: colors.inkIslandBorder,
          borderWidth: isDark ? 1 : 0,
          borderRadius: radii.pill,
          opacity: inactive ? 0.4 : pressed ? 0.82 : 1,
        },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={colors.inkIslandText} />
      ) : (
        <Text style={[styles.primaryLabel, { color: colors.inkIslandText }]}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

export function SecondaryButton({ label, onPress, disabled }: ButtonProps) {
  const { colors } = useTheme();

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.secondary,
        { opacity: disabled ? 0.4 : pressed ? 0.6 : 1 },
      ]}
    >
      <Text style={[styles.secondaryLabel, { color: colors.textSecondary }]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    padding: SPACING.screenX,
    gap: SPACING.md,
    flexGrow: 1,
  },
  title: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 15,
    lineHeight: 22,
  },
  footer: {
    paddingHorizontal: SPACING.screenX,
    paddingBottom: SPACING.lg,
    paddingTop: SPACING.sm,
    gap: SPACING.sm,
  },
  primary: {
    height: 52,
    alignItems: "center",
    justifyContent: "center",
    width: "100%",
  },
  primaryLabel: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 16,
    lineHeight: 22,
  },
  secondary: {
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    width: "100%",
  },
  secondaryLabel: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 15,
    lineHeight: 20,
  },
});
