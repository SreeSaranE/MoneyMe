import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
  type RefObject,
} from "react";
import {
  Keyboard,
  Modal,
  Pressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useReanimatedKeyboardAnimation } from "react-native-keyboard-controller";
import Reanimated, {
  cancelAnimation,
  Easing,
  runOnJS,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useReduceMotion } from "@/hooks/useReduceMotion";
import { useTheme } from "@/theme";

import { useBottomSheetPortal } from "./BottomSheetPortal";

export interface BottomSheetModalProps {
  visible: boolean;
  onClose: () => void;
  onDismissed?: () => void;
  backdropAccessibilityLabel?: string;
  backdropRef?: RefObject<ComponentRef<typeof View> | null>;
  onBackdropLayout?: (event: LayoutChangeEvent) => void;
  /**
   * Moves the sheet smoothly in lockstep with the native keyboard on both
   * Android and iOS using `react-native-keyboard-controller` spring physics.
   */
  avoidKeyboard?: boolean;
  /**
   * @deprecated Use `avoidKeyboard` instead. Kept as a backward-compatible alias.
   */
  avoidKeyboardOnIos?: boolean;
  /**
   * Bottom padding used when the keyboard is closed and `avoidKeyboard` is enabled.
   * Defaults to `Math.max(insets.bottom, 22)`.
   */
  closedBottomPadding?: number;
  /**
   * Bottom padding kept between the sheet content and the top edge of the open
   * keyboard when `avoidKeyboard` is enabled. Defaults to `14`.
   */
  keyboardBottomPadding?: number;
  sheetStyle?: StyleProp<ViewStyle>;
  children: ReactNode;
}

const SHEET_GLIDE_OFFSET_PX = 72;

const SHEET_OPEN_SPRING = {
  damping: 24,
  stiffness: 220,
  mass: 0.9,
  overshootClamping: false,
} as const;

const KEYBOARD_FOLLOW_SPRING = {
  damping: 26,
  stiffness: 260,
  mass: 0.85,
  overshootClamping: false,
} as const;

const KEYBOARD_PROGRESS_SPRING = {
  damping: 26,
  stiffness: 260,
  mass: 0.85,
  overshootClamping: true,
} as const;

const SHEET_CLOSE_DURATION_MS = 210;
const BACKDROP_OPEN_DURATION_MS = 240;
const BACKDROP_CLOSE_DURATION_MS = 200;

function KeyboardAvoidingSheetBody({
  closedBottomPadding,
  keyboardBottomPadding,
  reduceMotion,
  sheetStyle,
  children,
}: {
  closedBottomPadding: number;
  keyboardBottomPadding: number;
  reduceMotion: boolean;
  sheetStyle?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const { height: kbHeight, progress: kbProgress } =
    useReanimatedKeyboardAnimation();

  const smoothKbHeight = useDerivedValue(() => {
    const target = Math.abs(kbHeight.value);
    return reduceMotion ? target : withSpring(target, KEYBOARD_FOLLOW_SPRING);
  }, [reduceMotion]);

  const smoothKbProgress = useDerivedValue(() => {
    const target = Math.min(1, Math.max(0, kbProgress.value));
    return reduceMotion ? target : withSpring(target, KEYBOARD_PROGRESS_SPRING);
  }, [reduceMotion]);

  const animatedKeyboardStyle = useAnimatedStyle(() => {
    const p = Math.min(1, Math.max(0, smoothKbProgress.value));
    const restingInset =
      closedBottomPadding * (1 - p) + keyboardBottomPadding * p;
    return { paddingBottom: Math.max(0, smoothKbHeight.value + restingInset) };
  }, [closedBottomPadding, keyboardBottomPadding]);

  return (
    <Reanimated.View
      style={[styles.sheetInner, sheetStyle, animatedKeyboardStyle]}
    >
      {children}
    </Reanimated.View>
  );
}

/**
 * Reusable bottom-sheet modal rendered through the root-level BottomSheetPortal
 * (with RN Modal fallback) using unified Reanimated spring physics for open,
 * close, and 60/120fps keyboard glide transitions.
 */
export function BottomSheetModal({
  visible,
  onClose,
  onDismissed,
  backdropAccessibilityLabel = "Close sheet",
  backdropRef,
  onBackdropLayout,
  avoidKeyboard,
  avoidKeyboardOnIos = false,
  closedBottomPadding,
  keyboardBottomPadding,
  sheetStyle,
  children,
}: BottomSheetModalProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const portal = useBottomSheetPortal();
  const portalId = useId();

  const shouldAvoidKeyboard = avoidKeyboard ?? avoidKeyboardOnIos;
  const resolvedClosedPadding =
    closedBottomPadding ?? Math.max(insets.bottom, 22);
  const resolvedOpenGap = keyboardBottomPadding ?? 14;
  const topGuard = Math.max(insets.top, 16);

  const [keepMounted, setKeepMounted] = useState(visible);
  const keepMountedRef = useRef(keepMounted);
  keepMountedRef.current = keepMounted;

  const onDismissedRef = useRef(onDismissed);
  onDismissedRef.current = onDismissed;

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const shouldAvoidKeyboardRef = useRef(shouldAvoidKeyboard);
  shouldAvoidKeyboardRef.current = shouldAvoidKeyboard;

  const handleClose = useCallback(() => {
    if (shouldAvoidKeyboardRef.current) {
      Keyboard.dismiss();
    }
    onCloseRef.current();
  }, []);

  const finishExit = useCallback(() => {
    setKeepMounted(false);
    onDismissedRef.current?.();
  }, []);

  const sheetProgress = useSharedValue(0);
  const backdropOpacity = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      setKeepMounted(true);
      cancelAnimation(sheetProgress);
      cancelAnimation(backdropOpacity);

      if (reduceMotion) {
        sheetProgress.value = 1;
        backdropOpacity.value = 1;
        return;
      }

      sheetProgress.value = withSpring(1, SHEET_OPEN_SPRING);
      backdropOpacity.value = withTiming(1, {
        duration: BACKDROP_OPEN_DURATION_MS,
        easing: Easing.out(Easing.cubic),
      });
      return;
    }

    if (!keepMountedRef.current) {
      return;
    }

    cancelAnimation(sheetProgress);
    cancelAnimation(backdropOpacity);

    if (reduceMotion) {
      sheetProgress.value = 0;
      backdropOpacity.value = 0;
      finishExit();
      return;
    }

    backdropOpacity.value = withTiming(0, {
      duration: BACKDROP_CLOSE_DURATION_MS,
      easing: Easing.inOut(Easing.cubic),
    });
    sheetProgress.value = withTiming(
      0,
      {
        duration: SHEET_CLOSE_DURATION_MS,
        easing: Easing.inOut(Easing.cubic),
      },
      (finished) => {
        "worklet";
        if (finished) {
          runOnJS(finishExit)();
        }
      }
    );
  }, [visible, reduceMotion, sheetProgress, backdropOpacity, finishExit]);

  useEffect(() => {
    return () => {
      cancelAnimation(sheetProgress);
      cancelAnimation(backdropOpacity);
    };
  }, [sheetProgress, backdropOpacity]);

  const backdropOverlayStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, Math.max(0, backdropOpacity.value)),
  }));

  const sheetAnimatorStyle = useAnimatedStyle(() => {
    const p = sheetProgress.value;
    const clamped = Math.min(1, Math.max(0, p));
    return {
      opacity: Math.min(1, Math.max(0, p * 1.4)),
      transform: [
        { translateY: (1 - p) * SHEET_GLIDE_OFFSET_PX },
        { scale: 0.975 + 0.025 * clamped },
      ],
    };
  });

  const shouldRender = visible || keepMounted;

  const sheetBody = shouldAvoidKeyboard ? (
    <KeyboardAvoidingSheetBody
      closedBottomPadding={resolvedClosedPadding}
      keyboardBottomPadding={resolvedOpenGap}
      reduceMotion={reduceMotion}
      sheetStyle={sheetStyle}
    >
      {children}
    </KeyboardAvoidingSheetBody>
  ) : (
    <View style={[styles.sheetInner, sheetStyle]}>{children}</View>
  );

  const overlayNode = shouldRender ? (
    <View
      ref={backdropRef}
      style={styles.backdrop}
      onLayout={onBackdropLayout}
      pointerEvents={visible ? "auto" : "none"}
    >
      <Reanimated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: colors.backdrop },
          backdropOverlayStyle,
        ]}
      />
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={handleClose}
        disabled={!visible}
        accessibilityLabel={backdropAccessibilityLabel}
      />
      <View
        pointerEvents="box-none"
        style={[
          styles.sheetPositioner,
          shouldAvoidKeyboard && { paddingTop: topGuard },
        ]}
      >
        <Reanimated.View style={[styles.sheetAnimator, sheetAnimatorStyle]}>
          {sheetBody}
        </Reanimated.View>
      </View>
    </View>
  ) : null;

  useLayoutEffect(() => {
    if (!portal) {
      return;
    }
    if (shouldRender && overlayNode) {
      portal.upsert({
        id: portalId,
        node: overlayNode,
        visible,
        onClose: handleClose,
      });
    } else {
      portal.remove(portalId);
    }
  });

  useLayoutEffect(() => {
    if (!portal) {
      return;
    }
    return () => {
      portal.remove(portalId);
    };
  }, [portal, portalId]);

  if (!shouldRender) {
    return null;
  }

  if (portal) {
    return null;
  }

  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="none"
      onRequestClose={handleClose}
    >
      {overlayNode}
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
  },
  sheetPositioner: {
    flex: 1,
    justifyContent: "flex-end",
  },
  sheetAnimator: {
    width: "100%",
    maxHeight: "100%",
    flexShrink: 1,
  },
  sheetInner: {
    maxHeight: "100%",
    flexShrink: 1,
  },
});
