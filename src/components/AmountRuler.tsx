import { memo, useEffect, useRef } from "react";
import { Animated, PanResponder, StyleSheet, View } from "react-native";

import { useTheme } from "@/theme";

const TICK_GAP = 12;
const STEP_MINOR = 1000; // ₹10 per tick
const MAX_MINOR = 50_000_000; // ₹5,00,000
const HALF_TICKS = 22;
const TOTAL_TICKS = HALF_TICKS * 2 + 1;
const BASE_OFFSET = -(HALF_TICKS * TICK_GAP + TICK_GAP / 2);

export interface AmountRulerProps {
  amountMinor: number;
  onChangeMinor: (nextMinor: number) => void;
}

function getTrackTranslateX(minor: number): number {
  const steps = minor / STEP_MINOR;
  const baseStep = Math.floor(steps);
  const fracStep = steps - baseStep;
  return BASE_OFFSET - fracStep * TICK_GAP;
}

export const AmountRuler = memo(function AmountRuler({
  amountMinor,
  onChangeMinor,
}: AmountRulerProps) {
  const { colors } = useTheme();

  const amountRef = useRef(amountMinor);
  const lastEmittedMinorRef = useRef(amountMinor);
  const onChangeRef = useRef(onChangeMinor);
  const startMinorRef = useRef(amountMinor);
  const translateXAnim = useRef(
    new Animated.Value(getTrackTranslateX(amountMinor))
  ).current;

  useEffect(() => {
    amountRef.current = amountMinor;
    lastEmittedMinorRef.current = amountMinor;
    translateXAnim.setValue(getTrackTranslateX(amountMinor));
  }, [amountMinor, translateXAnim]);

  useEffect(() => {
    onChangeRef.current = onChangeMinor;
  }, [onChangeMinor]);

  const snapAndFinish = (dx: number) => {
    if (Math.abs(dx) < 3) {
      return;
    }
    const snapped = Math.max(
      0,
      Math.min(
        MAX_MINOR,
        Math.round(amountRef.current / STEP_MINOR) * STEP_MINOR
      )
    );
    Animated.timing(translateXAnim, {
      toValue: BASE_OFFSET,
      duration: 90,
      useNativeDriver: true,
    }).start();

    if (snapped !== lastEmittedMinorRef.current) {
      lastEmittedMinorRef.current = snapped;
      onChangeRef.current(snapped);
    }
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponderCapture: (_, gesture) =>
        Math.abs(gesture.dx) > 6 &&
        Math.abs(gesture.dx) > Math.abs(gesture.dy),
      onMoveShouldSetPanResponder: (_, gesture) =>
        Math.abs(gesture.dx) > 6 &&
        Math.abs(gesture.dx) > Math.abs(gesture.dy),
      onPanResponderGrant: () => {
        startMinorRef.current = amountRef.current;
      },
      onPanResponderMove: (_, gesture) => {
        const deltaMinor = Math.round((-gesture.dx / TICK_GAP) * STEP_MINOR);
        const clamped = Math.max(
          0,
          Math.min(MAX_MINOR, startMinorRef.current + deltaMinor)
        );
        const wholeRupeeMinor = Math.round(clamped / 100) * 100;
        translateXAnim.setValue(getTrackTranslateX(wholeRupeeMinor));

        if (wholeRupeeMinor !== lastEmittedMinorRef.current) {
          lastEmittedMinorRef.current = wholeRupeeMinor;
          onChangeRef.current(wholeRupeeMinor);
        }
      },
      onPanResponderRelease: (_, gesture) => {
        snapAndFinish(gesture.dx);
      },
      onPanResponderTerminate: (_, gesture) => {
        snapAndFinish(gesture.dx);
      },
    })
  ).current;

  const baseStep = Math.floor(amountMinor / STEP_MINOR);

  return (
    <View style={styles.viewport} {...panResponder.panHandlers}>
      <Animated.View
        style={[
          styles.track,
          {
            transform: [{ translateX: translateXAnim }],
          },
        ]}
      >
        {Array.from({ length: TOTAL_TICKS }, (_, idx) => {
          const worldStep = baseStep + (idx - HALF_TICKS);
          const distRatio = Math.abs(idx - HALF_TICKS) / HALF_TICKS;
          const edgeFade = Math.max(0, 1 - Math.pow(distRatio, 1.8));
          const tickOpacity = worldStep < 0 ? 0 : 0.65 * edgeFade;

          return (
            <View key={idx} style={styles.tickCol}>
              <View
                style={[
                  styles.tickBar,
                  {
                    backgroundColor: colors.textTertiary,
                    opacity: tickOpacity,
                  },
                ]}
              />
            </View>
          );
        })}
      </Animated.View>

      <View
        pointerEvents="none"
        style={[styles.needle, { backgroundColor: colors.text }]}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  viewport: {
    width: "100%",
    height: 40,
    overflow: "hidden",
    position: "relative",
  },
  track: {
    position: "absolute",
    top: 0,
    left: "50%",
    height: "100%",
    paddingTop: 4,
    flexDirection: "row",
    alignItems: "flex-start",
  },
  tickCol: {
    width: TICK_GAP,
    alignItems: "center",
    justifyContent: "flex-start",
  },
  tickBar: {
    width: 1.5,
    height: 16,
    borderRadius: 2,
  },
  needle: {
    position: "absolute",
    left: "50%",
    top: 4,
    marginLeft: -1,
    width: 2,
    height: 30,
    borderRadius: 2,
  },
});
