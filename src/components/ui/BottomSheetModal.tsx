import {
  useEffect,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
  type RefObject,
} from "react";
import {
  Animated,
  Easing,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { useReduceMotion } from "@/hooks/useReduceMotion";
import { useTheme } from "@/theme";

export interface BottomSheetModalProps {
  visible: boolean;
  onClose: () => void;
  onDismissed?: () => void;
  backdropAccessibilityLabel?: string;
  backdropRef?: RefObject<ComponentRef<typeof View> | null>;
  onBackdropLayout?: (event: LayoutChangeEvent) => void;
  avoidKeyboardOnIos?: boolean;
  sheetStyle?: StyleProp<ViewStyle>;
  children: ReactNode;
}

const ENTER_DURATION_MS = 200;
const EXIT_DURATION_MS = 150;
const SHEET_SLIDE_OFFSET_PX = 28;

/**
 * Reusable bottom-sheet modal with a native-driver backdrop fade + sheet slide
 * transition that stays mounted until its exit animation finishes.
 */
export function BottomSheetModal({
  visible,
  onClose,
  onDismissed,
  backdropAccessibilityLabel = "Close sheet",
  backdropRef,
  onBackdropLayout,
  avoidKeyboardOnIos = false,
  sheetStyle,
  children,
}: BottomSheetModalProps) {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();

  const [keepMounted, setKeepMounted] = useState(visible);
  const keepMountedRef = useRef(keepMounted);
  keepMountedRef.current = keepMounted;

  const onDismissedRef = useRef(onDismissed);
  onDismissedRef.current = onDismissed;

  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      setKeepMounted(true);
      progress.stopAnimation();

      if (reduceMotion) {
        progress.setValue(1);
        return;
      }

      const anim = Animated.timing(progress, {
        toValue: 1,
        duration: ENTER_DURATION_MS,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      });
      anim.start();
      return () => {
        anim.stop();
      };
    }

    if (!keepMountedRef.current) {
      return;
    }

    progress.stopAnimation();

    if (reduceMotion) {
      progress.setValue(0);
      setKeepMounted(false);
      onDismissedRef.current?.();
      return;
    }

    const anim = Animated.timing(progress, {
      toValue: 0,
      duration: EXIT_DURATION_MS,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    });
    anim.start(({ finished }) => {
      if (finished) {
        setKeepMounted(false);
        onDismissedRef.current?.();
      }
    });
    return () => {
      anim.stop();
    };
  }, [visible, reduceMotion, progress]);

  useEffect(() => {
    return () => {
      progress.stopAnimation();
    };
  }, [progress]);

  if (!visible && !keepMounted) {
    return null;
  }

  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [SHEET_SLIDE_OFFSET_PX, 0],
  });

  const sheetElement = (
    <Animated.View
      style={[
        sheetStyle,
        {
          opacity: progress,
          transform: [{ translateY }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );

  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="none"
      onRequestClose={onClose}
    >
      <View
        ref={backdropRef}
        style={styles.backdrop}
        onLayout={onBackdropLayout}
        pointerEvents={visible ? "auto" : "none"}
      >
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: colors.backdrop, opacity: progress },
          ]}
        />
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          disabled={!visible}
          accessibilityLabel={backdropAccessibilityLabel}
        />
        {avoidKeyboardOnIos ? (
          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : undefined}
            style={styles.kav}
          >
            {sheetElement}
          </KeyboardAvoidingView>
        ) : (
          sheetElement
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
  },
  kav: {
    width: "100%",
  },
});
