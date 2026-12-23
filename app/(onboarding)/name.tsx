import { useCallback, useRef, useState, type ComponentRef } from "react";
import { Keyboard, Pressable, StyleSheet, TextInput, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";

import { CloseIcon } from "@/components/ui";
import { useOnboarding } from "@/features/onboarding/OnboardingContext";
import {
  PrimaryButton,
  SecondaryButton,
  StepShell,
} from "@/features/onboarding/StepShell";
import {
  MAX_USER_NAME_LENGTH,
  sanitizeUserName,
} from "@/features/onboarding/userName";
import { useReduceMotion } from "@/hooks/useReduceMotion";
import { FONT_FAMILY, SPACING, useTheme } from "@/theme";

export default function NameScreen() {
  const router = useRouter();
  const { colors, isDark, radii } = useTheme();
  const reduceMotion = useReduceMotion();
  const { userName, savedUserName, setUserName } = useOnboarding();
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const navigatingRef = useRef(false);
  const focusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearFocusTimer = useCallback(() => {
    if (focusTimerRef.current !== null) {
      clearTimeout(focusTimerRef.current);
      focusTimerRef.current = null;
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      navigatingRef.current = false;
      clearFocusTimer();
      focusTimerRef.current = setTimeout(
        () => {
          focusTimerRef.current = null;
          if (!navigatingRef.current) {
            inputRef.current?.focus();
          }
        },
        reduceMotion ? 60 : 420
      );
      return clearFocusTimer;
    }, [reduceMotion, clearFocusTimer])
  );

  const cleanedName = sanitizeUserName(userName);
  const canClearSavedName = savedUserName.length > 0 && cleanedName.length === 0;

  const handleContinue = () => {
    if ((!cleanedName && !canClearSavedName) || navigatingRef.current) {
      return;
    }
    navigatingRef.current = true;
    clearFocusTimer();
    Keyboard.dismiss();
    setUserName(cleanedName);
    router.push("/finish");
  };

  const handleSkip = () => {
    if (navigatingRef.current) {
      return;
    }
    navigatingRef.current = true;
    clearFocusTimer();
    Keyboard.dismiss();
    setUserName(savedUserName);
    router.push("/finish");
  };

  const handleClear = () => {
    setUserName("");
    inputRef.current?.focus();
  };

  return (
    <StepShell
      step={2}
      title="What should we call you?"
      subtitle="We'll use your name to greet you on the home screen. It stays 100% private on this device."
      footer={
        <View style={styles.footerContainer}>
          <SecondaryButton label="Skip for now" onPress={handleSkip} />
          <PrimaryButton
            label={canClearSavedName ? "Remove name" : "Continue"}
            disabled={cleanedName.length === 0 && !canClearSavedName}
            onPress={handleContinue}
          />
        </View>
      }
    >
      <View style={styles.inputContainer}>
        <TextInput
          ref={inputRef}
          value={userName}
          onChangeText={setUserName}
          placeholder="Enter your name"
          placeholderTextColor={colors.textTertiary}
          maxLength={MAX_USER_NAME_LENGTH}
          autoCapitalize="words"
          autoCorrect={false}
          returnKeyType="done"
          textContentType="name"
          accessibilityLabel="Your name"
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onSubmitEditing={() => {
            if (cleanedName.length > 0 || canClearSavedName) {
              handleContinue();
            }
          }}
          style={[
            styles.input,
            !isDark && styles.lightCardShadow,
            {
              backgroundColor: colors.card,
              borderColor: focused ? colors.text : colors.cardBorderSoft,
              borderWidth: focused ? 1.5 : 1,
              color: colors.text,
            },
          ]}
        />
        {userName.length > 0 ? (
          <Pressable
            onPress={handleClear}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Clear name"
            style={({ pressed }) => [
              styles.clearBtn,
              {
                backgroundColor: pressed ? colors.separator : colors.surface,
                borderRadius: radii.pill,
              },
            ]}
          >
            <CloseIcon size={13} color={colors.textSecondary} strokeWidth={2.4} />
          </Pressable>
        ) : null}
      </View>
    </StepShell>
  );
}

const styles = StyleSheet.create({
  inputContainer: {
    marginTop: SPACING.xs,
    position: "relative",
    justifyContent: "center",
  },
  lightCardShadow: {
    boxShadow: "0px 1px 2px rgba(10, 10, 11, 0.03)",
  },
  input: {
    height: 54,
    borderRadius: 18,
    borderCurve: "continuous",
    paddingLeft: 18,
    paddingRight: 46,
    fontFamily: FONT_FAMILY.medium,
    fontSize: 16,
    textAlignVertical: "center",
  },
  clearBtn: {
    position: "absolute",
    right: 12,
    width: 26,
    height: 26,
    alignItems: "center",
    justifyContent: "center",
  },
  footerContainer: {
    gap: SPACING.xs,
    width: "100%",
  },
});
