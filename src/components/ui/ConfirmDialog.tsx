import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { BackHandler, Keyboard, Pressable, StyleSheet, Text, View } from "react-native";
import Reanimated, {
  cancelAnimation,
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";

import { useReduceMotion } from "@/hooks/useReduceMotion";
import { FONT_FAMILY, useTheme } from "@/theme";

export type ConfirmDialogActionTone =
  | "danger"
  | "primary"
  | "secondary"
  | "cancel";

export interface ConfirmDialogAction {
  label: string;
  tone?: ConfirmDialogActionTone;
  onPress?: () => void;
}

export interface ConfirmDialogOptions {
  title: string;
  message?: string;
  actions: readonly ConfirmDialogAction[];
  cancelable?: boolean;
  onDismiss?: () => void;
}

interface ActiveDialogState {
  id: number;
  visible: boolean;
  options: ConfirmDialogOptions;
}

interface ConfirmDialogStore {
  confirm: (options: ConfirmDialogOptions) => void;
  dismiss: () => void;
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => ActiveDialogState | null;
}

const ConfirmDialogContext = createContext<ConfirmDialogStore | null>(null);

const OPEN_SPRING = {
  damping: 26,
  stiffness: 320,
  mass: 0.85,
  overshootClamping: false,
} as const;

const BACKDROP_OPEN_DURATION_MS = 180;
const CLOSE_DURATION_MS = 150;

export function ConfirmDialogProvider({ children }: { children: ReactNode }) {
  const stateRef = useRef<ActiveDialogState | null>(null);
  const seqRef = useRef(0);
  const listenersRef = useRef<Set<() => void>>(new Set());

  const emit = useCallback(() => {
    listenersRef.current.forEach((listener) => listener());
  }, []);

  const confirm = useCallback(
    (options: ConfirmDialogOptions) => {
      Keyboard.dismiss();
      seqRef.current += 1;
      stateRef.current = {
        id: seqRef.current,
        visible: true,
        options,
      };
      emit();
    },
    [emit]
  );

  const dismiss = useCallback(() => {
    const current = stateRef.current;
    if (!current || !current.visible) {
      return;
    }
    stateRef.current = {
      ...current,
      visible: false,
    };
    emit();
  }, [emit]);

  const subscribe = useCallback((listener: () => void) => {
    listenersRef.current.add(listener);
    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);

  const getSnapshot = useCallback(() => stateRef.current, []);

  const store = useMemo<ConfirmDialogStore>(
    () => ({ confirm, dismiss, subscribe, getSnapshot }),
    [confirm, dismiss, subscribe, getSnapshot]
  );

  return (
    <ConfirmDialogContext.Provider value={store}>
      {children}
    </ConfirmDialogContext.Provider>
  );
}

export function useConfirmDialog(): {
  confirm: (options: ConfirmDialogOptions) => void;
  dismiss: () => void;
} {
  const store = useContext(ConfirmDialogContext);
  if (!store) {
    throw new Error(
      "useConfirmDialog must be used inside ConfirmDialogProvider."
    );
  }
  return useMemo(
    () => ({ confirm: store.confirm, dismiss: store.dismiss }),
    [store]
  );
}

export function ConfirmDialogHost() {
  const store = useContext(ConfirmDialogContext);
  const noopSubscribe = useCallback(() => () => undefined, []);
  const getEmpty = useCallback(() => null, []);

  const active = useSyncExternalStore(
    store ? store.subscribe : noopSubscribe,
    store ? store.getSnapshot : getEmpty,
    getEmpty
  );

  const { colors, isDark } = useTheme();
  const reduceMotion = useReduceMotion();

  const [rendered, setRendered] = useState<ActiveDialogState | null>(active);
  const renderedRef = useRef<ActiveDialogState | null>(rendered);
  renderedRef.current = rendered;

  const activeRef = useRef<ActiveDialogState | null>(active);
  activeRef.current = active;

  const handledIdRef = useRef<number | null>(null);

  const cardProgress = useSharedValue(0);
  const backdropOpacity = useSharedValue(0);

  const finishExit = useCallback((exitingId: number) => {
    if (activeRef.current && activeRef.current.id !== exitingId) {
      return;
    }
    if (activeRef.current?.visible) {
      return;
    }
    setRendered(null);
  }, []);

  const handleBackdropOrBack = useCallback(() => {
    const current = activeRef.current;
    if (!current || !current.visible) {
      return;
    }
    if (current.options.cancelable === false) {
      return;
    }
    if (handledIdRef.current === current.id) {
      return;
    }
    handledIdRef.current = current.id;
    store?.dismiss();
    current.options.onDismiss?.();
  }, [store]);

  const handleActionPress = useCallback(
    (action: ConfirmDialogAction) => {
      const current = activeRef.current;
      if (!current || !current.visible) {
        return;
      }
      if (handledIdRef.current === current.id) {
        return;
      }
      handledIdRef.current = current.id;
      store?.dismiss();
      action.onPress?.();
    },
    [store]
  );

  useEffect(() => {
    if (active?.visible) {
      setRendered(active);
      cancelAnimation(cardProgress);
      cancelAnimation(backdropOpacity);

      if (reduceMotion) {
        cardProgress.value = 1;
        backdropOpacity.value = 1;
        return;
      }

      cardProgress.value = 0;
      cardProgress.value = withSpring(1, OPEN_SPRING);
      backdropOpacity.value = withTiming(1, {
        duration: BACKDROP_OPEN_DURATION_MS,
        easing: Easing.out(Easing.cubic),
      });
      return;
    }

    const exiting = renderedRef.current;
    if (!exiting) {
      return;
    }

    cancelAnimation(cardProgress);
    cancelAnimation(backdropOpacity);

    if (reduceMotion) {
      cardProgress.value = 0;
      backdropOpacity.value = 0;
      finishExit(exiting.id);
      return;
    }

    backdropOpacity.value = withTiming(0, {
      duration: CLOSE_DURATION_MS,
      easing: Easing.out(Easing.cubic),
    });
    cardProgress.value = withTiming(
      0,
      {
        duration: CLOSE_DURATION_MS,
        easing: Easing.out(Easing.cubic),
      },
      (finished) => {
        "worklet";
        if (finished) {
          runOnJS(finishExit)(exiting.id);
        }
      }
    );
  }, [
    active?.id,
    active?.visible,
    reduceMotion,
    cardProgress,
    backdropOpacity,
    finishExit,
  ]);

  useEffect(() => {
    return () => {
      cancelAnimation(cardProgress);
      cancelAnimation(backdropOpacity);
    };
  }, [cardProgress, backdropOpacity]);

  const isVisible = Boolean(active?.visible);

  useEffect(() => {
    if (!isVisible) {
      return;
    }
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      handleBackdropOrBack();
      return true;
    });
    return () => {
      sub.remove();
    };
  }, [isVisible, handleBackdropOrBack]);

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, Math.max(0, backdropOpacity.value)),
  }));

  const cardStyle = useAnimatedStyle(() => {
    const p = cardProgress.value;
    const clamped = Math.min(1, Math.max(0, p));
    return {
      opacity: Math.min(1, Math.max(0, p * 1.4)),
      transform: [{ scale: 0.94 + 0.06 * clamped }],
    };
  });

  if (!rendered) {
    return null;
  }

  const { title, message, actions, cancelable } = rendered.options;
  const isTwoButtonRow = actions.length === 2;
  const cancelBg = isDark ? colors.surface : colors.separator;

  return (
    <View
      pointerEvents={isVisible ? "auto" : "none"}
      collapsable={false}
      accessibilityViewIsModal={isVisible}
      style={styles.host}
    >
      <Reanimated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: colors.backdrop },
          backdropStyle,
        ]}
      />
      <Pressable
        style={StyleSheet.absoluteFill}
        disabled={!isVisible || cancelable === false}
        onPress={handleBackdropOrBack}
        accessibilityLabel="Dismiss dialog"
      />
      <View pointerEvents="box-none" style={styles.centerContainer}>
        <Reanimated.View
          style={[
            styles.card,
            !isDark && styles.lightCardShadow,
            {
              backgroundColor: colors.card,
              borderColor: isDark ? colors.separator : colors.cardBorderSoft,
            },
            cardStyle,
          ]}
        >
          <Text
            style={[styles.title, { color: colors.text }]}
            accessibilityRole="header"
          >
            {title}
          </Text>
          {message ? (
            <Text style={[styles.message, { color: colors.textSecondary }]}>
              {message}
            </Text>
          ) : null}

          <View
            style={[
              styles.actionsBase,
              isTwoButtonRow ? styles.actionsRow : styles.actionsStack,
            ]}
          >
            {actions.map((action, index) => {
              const tone = action.tone ?? "cancel";
              return (
                <Pressable
                  key={`${action.label}-${index}`}
                  onPress={() => handleActionPress(action)}
                  disabled={!isVisible}
                  accessibilityRole="button"
                  accessibilityLabel={action.label}
                  style={({ pressed }) => [
                    styles.actionBtn,
                    isTwoButtonRow && styles.actionBtnFlex,
                    tone === "danger" && {
                      backgroundColor: pressed ? "#B91C1C" : "#DC2626",
                    },
                    tone === "cancel" && {
                      backgroundColor: pressed ? colors.borderStrong : cancelBg,
                    },
                    tone === "secondary" && {
                      backgroundColor: pressed ? colors.surface : colors.card,
                      borderWidth: 1,
                      borderColor: colors.separator,
                    },
                    tone === "primary" && {
                      backgroundColor: colors.inkIsland,
                      opacity: pressed ? 0.82 : 1,
                    },
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.actionText,
                      tone === "danger" && styles.dangerText,
                      tone === "cancel" && {
                        color: colors.text,
                        fontFamily: FONT_FAMILY.medium,
                      },
                      tone === "secondary" && {
                        color: colors.text,
                        fontFamily: FONT_FAMILY.medium,
                      },
                      tone === "primary" && {
                        color: colors.inkIslandText,
                        fontFamily: FONT_FAMILY.semiBold,
                      },
                    ]}
                  >
                    {action.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Reanimated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 950,
  },
  centerContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  card: {
    width: "100%",
    maxWidth: 340,
    borderRadius: 24,
    borderCurve: "continuous",
    borderWidth: 1,
    paddingTop: 22,
    paddingHorizontal: 22,
    paddingBottom: 18,
  },
  lightCardShadow: {
    boxShadow: "0px 12px 32px rgba(10, 10, 11, 0.14)",
  },
  title: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.3,
  },
  message: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 14.5,
    lineHeight: 21,
    marginTop: 6,
  },
  actionsBase: {
    marginTop: 20,
  },
  actionsRow: {
    flexDirection: "row",
    gap: 10,
  },
  actionsStack: {
    flexDirection: "column",
    gap: 8,
  },
  actionBtn: {
    height: 46,
    borderRadius: 14,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  actionBtnFlex: {
    flex: 1,
  },
  actionText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 15,
    lineHeight: 20,
  },
  dangerText: {
    color: "#FFFFFF",
    fontFamily: FONT_FAMILY.semiBold,
  },
});
