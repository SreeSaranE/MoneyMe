import { useEffect, useRef, type ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import Reanimated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";

import { useReduceMotion } from "@/hooks/useReduceMotion";

export interface AnimatedPaneTransitionProps {
  transitionKey: string | number;
  orderIndex: number;
  distance?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

const PANE_SPRING = {
  damping: 26,
  stiffness: 300,
  mass: 0.75,
  overshootClamping: true,
} as const;

const PANE_FADE_DURATION_MS = 180;

/**
 * Lightweight GPU-composited directional glide + fade for in-screen page
 * switches. Renders at rest on initial mount so opening a screen never
 * double-animates.
 */
export function AnimatedPaneTransition({
  transitionKey,
  orderIndex,
  distance = 16,
  style,
  children,
}: AnimatedPaneTransitionProps) {
  const reduceMotion = useReduceMotion();
  const translateX = useSharedValue(0);
  const opacity = useSharedValue(1);
  const prevKeyRef = useRef(transitionKey);
  const prevOrderRef = useRef(orderIndex);

  useEffect(() => {
    if (prevKeyRef.current === transitionKey) {
      return;
    }
    const direction = orderIndex >= prevOrderRef.current ? 1 : -1;
    prevKeyRef.current = transitionKey;
    prevOrderRef.current = orderIndex;

    cancelAnimation(translateX);
    cancelAnimation(opacity);

    if (reduceMotion) {
      translateX.value = 0;
      opacity.value = 1;
      return;
    }

    translateX.value = direction * distance;
    opacity.value = 0;
    translateX.value = withSpring(0, PANE_SPRING);
    opacity.value = withTiming(1, {
      duration: PANE_FADE_DURATION_MS,
      easing: Easing.out(Easing.cubic),
    });
  }, [transitionKey, orderIndex, distance, reduceMotion, translateX, opacity]);

  useEffect(() => {
    return () => {
      cancelAnimation(translateX);
      cancelAnimation(opacity);
    };
  }, [translateX, opacity]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateX: translateX.value }],
  }));

  return (
    <Reanimated.View style={[style, animatedStyle]}>
      {children}
    </Reanimated.View>
  );
}
