import {
  forwardRef,
  memo,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { Animated, PanResponder, StyleSheet, View } from "react-native";

import { useTheme } from "@/theme";

const TICK_GAP = 12;
const MAJOR_PERIOD = 5;
const PERIOD_PX = TICK_GAP * MAJOR_PERIOD; // 60px modulo wrap period
const STEP_MINOR = 1000; // ₹10 per tick
const MAX_MINOR = 50_000_000; // ₹5,00,000
const HALF_TICKS = 30; // multiple of 5 so center tick (idx 30) is major
const TOTAL_TICKS = HALF_TICKS * 2 + 1; // 61 static ticks
const BASE_OFFSET = -(HALF_TICKS * TICK_GAP + TICK_GAP / 2); // -366px
const MASK_WIDTH = 420;
const FADE_OPACITIES = [0.95, 0.72, 0.42, 0.16] as const;

export interface AmountRulerProps {
  amountMinor: number;
  onLiveChange?: (nextMinor: number) => void;
  onCommitMinor: (nextMinor: number) => void;
  onDragStateChange?: (dragging: boolean) => void;
}

interface RulerNeedleHandle {
  setActive: (active: boolean) => void;
}

const RulerNeedle = memo(
  forwardRef<RulerNeedleHandle, { idleColor: string; activeColor: string }>(
    function RulerNeedle({ idleColor, activeColor }, ref) {
      const [active, setActive] = useState(false);

      useImperativeHandle(ref, () => ({ setActive }), []);

      return (
        <View
          pointerEvents="none"
          style={[
            styles.needle,
            { backgroundColor: active ? activeColor : idleColor },
          ]}
        />
      );
    }
  )
);

const StaticTickTrack = memo(function StaticTickTrack({
  tickColor,
}: {
  tickColor: string;
}) {
  return (
    <>
      {Array.from({ length: TOTAL_TICKS }, (_, idx) => {
        const isMajor = idx % MAJOR_PERIOD === 0;
        return (
          <View key={idx} style={styles.tickCol}>
            <View
              style={[
                styles.tickBar,
                isMajor && styles.tickBarMajor,
                {
                  backgroundColor: tickColor,
                  opacity: isMajor ? 0.85 : 0.55,
                },
              ]}
            />
          </View>
        );
      })}
    </>
  );
});

function clampMinor(minor: number): number {
  return Math.max(0, Math.min(MAX_MINOR, minor));
}

function getTrackTranslateX(minor: number): number {
  const worldPx = (clampMinor(minor) / STEP_MINOR) * TICK_GAP;
  const modPx = ((worldPx % PERIOD_PX) + PERIOD_PX) % PERIOD_PX;
  return BASE_OFFSET - modPx;
}

function getZeroMaskTranslateX(minor: number): number {
  const worldPx = (clampMinor(minor) / STEP_MINOR) * TICK_GAP;
  return -Math.min(MASK_WIDTH, worldPx);
}

export const AmountRuler = memo(function AmountRuler({
  amountMinor,
  onLiveChange,
  onCommitMinor,
  onDragStateChange,
}: AmountRulerProps) {
  const { colors } = useTheme();

  const needleRef = useRef<RulerNeedleHandle>(null);
  const currentMinorRef = useRef(amountMinor);
  const startMinorRef = useRef(amountMinor);
  const lastEmittedRef = useRef(amountMinor);
  const lastEmitTimeRef = useRef(0);
  const isDraggingRef = useRef(false);
  const momentumRafRef = useRef<number | null>(null);

  const onLiveChangeRef = useRef(onLiveChange);
  const onCommitMinorRef = useRef(onCommitMinor);
  const onDragStateChangeRef = useRef(onDragStateChange);

  const trackAnim = useRef(
    new Animated.Value(getTrackTranslateX(amountMinor))
  ).current;
  const zeroMaskAnim = useRef(
    new Animated.Value(getZeroMaskTranslateX(amountMinor))
  ).current;

  useEffect(() => {
    onLiveChangeRef.current = onLiveChange;
  }, [onLiveChange]);

  useEffect(() => {
    onCommitMinorRef.current = onCommitMinor;
  }, [onCommitMinor]);

  useEffect(() => {
    onDragStateChangeRef.current = onDragStateChange;
  }, [onDragStateChange]);

  const cancelMomentum = () => {
    if (momentumRafRef.current !== null) {
      cancelAnimationFrame(momentumRafRef.current);
      momentumRafRef.current = null;
    }
  };

  useEffect(() => () => cancelMomentum(), []);

  useEffect(() => {
    if (isDraggingRef.current || momentumRafRef.current !== null) {
      return;
    }
    currentMinorRef.current = amountMinor;
    lastEmittedRef.current = amountMinor;
    trackAnim.setValue(getTrackTranslateX(amountMinor));
    zeroMaskAnim.setValue(getZeroMaskTranslateX(amountMinor));
  }, [amountMinor, trackAnim, zeroMaskAnim]);

  const emitThrottledLive = (rawMinor: number, force = false) => {
    const snapped = clampMinor(Math.round(rawMinor / STEP_MINOR) * STEP_MINOR);
    if (snapped === lastEmittedRef.current) {
      return;
    }
    const now = Date.now();
    if (!force && now - lastEmitTimeRef.current < 24) {
      return;
    }
    lastEmitTimeRef.current = now;
    lastEmittedRef.current = snapped;
    onLiveChangeRef.current?.(snapped);
  };

  const finishCommit = (rawMinor: number) => {
    const snapped = clampMinor(Math.round(rawMinor / STEP_MINOR) * STEP_MINOR);
    currentMinorRef.current = snapped;
    trackAnim.setValue(getTrackTranslateX(snapped));
    zeroMaskAnim.setValue(getZeroMaskTranslateX(snapped));
    isDraggingRef.current = false;
    needleRef.current?.setActive(false);

    if (snapped !== lastEmittedRef.current) {
      lastEmittedRef.current = snapped;
      onLiveChangeRef.current?.(snapped);
    }
    onCommitMinorRef.current(snapped);
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponderCapture: () => true,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: () => {
        cancelMomentum();
        startMinorRef.current = currentMinorRef.current;
        isDraggingRef.current = true;
        needleRef.current?.setActive(true);
        onDragStateChangeRef.current?.(true);
      },
      onPanResponderMove: (_, gesture) => {
        const rawMinor = clampMinor(
          startMinorRef.current + (-gesture.dx / TICK_GAP) * STEP_MINOR
        );
        currentMinorRef.current = rawMinor;
        trackAnim.setValue(getTrackTranslateX(rawMinor));
        zeroMaskAnim.setValue(getZeroMaskTranslateX(rawMinor));
        emitThrottledLive(rawMinor);
      },
      onPanResponderRelease: (_, gesture) => {
        onDragStateChangeRef.current?.(false);

        const vx = gesture.vx;
        if (Math.abs(vx) > 0.25) {
          let pxPerFrame = -vx * 16;
          const stepFrame = () => {
            const nextRaw = clampMinor(
              currentMinorRef.current + (pxPerFrame / TICK_GAP) * STEP_MINOR
            );
            currentMinorRef.current = nextRaw;
            trackAnim.setValue(getTrackTranslateX(nextRaw));
            zeroMaskAnim.setValue(getZeroMaskTranslateX(nextRaw));
            emitThrottledLive(nextRaw);

            pxPerFrame *= 0.9;
            if (
              Math.abs(pxPerFrame) < 0.4 ||
              nextRaw <= 0 ||
              nextRaw >= MAX_MINOR
            ) {
              momentumRafRef.current = null;
              finishCommit(nextRaw);
              return;
            }
            momentumRafRef.current = requestAnimationFrame(stepFrame);
          };
          momentumRafRef.current = requestAnimationFrame(stepFrame);
          return;
        }

        finishCommit(currentMinorRef.current);
      },
      onPanResponderTerminate: () => {
        onDragStateChangeRef.current?.(false);
        finishCommit(currentMinorRef.current);
      },
    })
  ).current;

  return (
    <View
      collapsable={false}
      style={styles.viewport}
      {...panResponder.panHandlers}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          styles.track,
          {
            transform: [{ translateX: trackAnim }],
          },
        ]}
      >
        <StaticTickTrack tickColor={colors.textTertiary} />
      </Animated.View>

      <Animated.View
        pointerEvents="none"
        style={[
          styles.zeroMask,
          {
            backgroundColor: colors.card,
            transform: [{ translateX: zeroMaskAnim }],
          },
        ]}
      />

      <View pointerEvents="none" style={[styles.fadeEdge, styles.fadeLeft]}>
        {FADE_OPACITIES.map((opacity, idx) => (
          <View
            key={idx}
            style={[
              styles.fadeStrip,
              { backgroundColor: colors.card, opacity },
            ]}
          />
        ))}
      </View>

      <View pointerEvents="none" style={[styles.fadeEdge, styles.fadeRight]}>
        {[...FADE_OPACITIES].reverse().map((opacity, idx) => (
          <View
            key={idx}
            style={[
              styles.fadeStrip,
              { backgroundColor: colors.card, opacity },
            ]}
          />
        ))}
      </View>

      <RulerNeedle
        ref={needleRef}
        idleColor={colors.text}
        activeColor={colors.accent}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  viewport: {
    width: "100%",
    height: 48,
    overflow: "hidden",
    position: "relative",
  },
  track: {
    position: "absolute",
    top: 0,
    left: "50%",
    height: "100%",
    paddingTop: 6,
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
    height: 18,
    borderRadius: 2,
  },
  tickBarMajor: {
    height: 24,
  },
  zeroMask: {
    position: "absolute",
    top: 0,
    bottom: 0,
    right: "50%",
    marginRight: 4,
    width: MASK_WIDTH,
  },
  fadeEdge: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: "18%",
    flexDirection: "row",
  },
  fadeLeft: {
    left: 0,
  },
  fadeRight: {
    right: 0,
  },
  fadeStrip: {
    flex: 1,
  },
  needle: {
    position: "absolute",
    left: "50%",
    top: 4,
    marginLeft: -1,
    width: 2,
    height: 34,
    borderRadius: 2,
  },
});
