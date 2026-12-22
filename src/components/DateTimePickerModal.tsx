import {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Animated,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  BottomSheetModal,
  DateTimeScheduler,
  PillButton,
} from "@/components/ui";
import { useReduceMotion } from "@/hooks/useReduceMotion";
import { FONT_FAMILY, useTheme } from "@/theme";
import {
  applyClockSelection,
  getClockwiseDeg,
  getInitialClockDeg,
  shortestDelta,
  toggleAmPmMs,
  type ClockMode,
} from "@/utils/clockUtils";

const HOUR_VALUES = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const;
const MINUTE_VALUES = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55] as const;

const DIAL_SIZE = 216;
const DIAL_BORDER = 1;
const DIAL_CENTER = (DIAL_SIZE - DIAL_BORDER * 2) / 2;
const DIAL_RADIUS = 80;
const KNOB_SIZE = 32;
const HAND_WRAP_SIZE = (DIAL_RADIUS + KNOB_SIZE / 2) * 2;
const DEAD_CENTER_RADIUS = 6;
const AMPM_BTN_WIDTH = 36;
const AMPM_GAP = 2;
const AMPM_PADDING = 3;

export interface DateTimePickerModalProps {
  visible: boolean;
  initialEpochMs: number;
  onApply: (epochMs: number) => void;
  onClose: () => void;
}

interface TimeReadoutHandle {
  setLiveTime: (hours12: number, minutes: number, shouldPop: boolean) => void;
}

const TimeReadoutDigits = memo(
  forwardRef<
    TimeReadoutHandle,
    {
      hours12: number;
      minutes: number;
      clockMode: ClockMode;
      reduceMotion: boolean;
      onSelectMode: (mode: ClockMode) => void;
    }
  >(function TimeReadoutDigits(
    { hours12, minutes, clockMode, reduceMotion, onSelectMode },
    ref
  ) {
    const { colors, radii } = useTheme();
    const [liveHours12, setLiveHours12] = useState(hours12);
    const [liveMinutes, setLiveMinutes] = useState(minutes);

    const hourPopAnim = useRef(new Animated.Value(1)).current;
    const minutePopAnim = useRef(new Animated.Value(1)).current;
    const reduceMotionRef = useRef(reduceMotion);
    reduceMotionRef.current = reduceMotion;

    const liveHoursRef = useRef(hours12);
    const liveMinutesRef = useRef(minutes);

    useEffect(() => {
      liveHoursRef.current = hours12;
      setLiveHours12(hours12);
    }, [hours12]);

    useEffect(() => {
      liveMinutesRef.current = minutes;
      setLiveMinutes(minutes);
    }, [minutes]);

    const triggerPop = useCallback((anim: Animated.Value) => {
      if (reduceMotionRef.current) {
        return;
      }
      anim.stopAnimation();
      anim.setValue(1.08);
      Animated.spring(anim, {
        toValue: 1,
        stiffness: 420,
        damping: 22,
        useNativeDriver: true,
      }).start();
    }, []);

    useEffect(() => {
      return () => {
        hourPopAnim.stopAnimation();
        minutePopAnim.stopAnimation();
      };
    }, [hourPopAnim, minutePopAnim]);

    useImperativeHandle(
      ref,
      () => ({
        setLiveTime(nextHours12: number, nextMinutes: number, shouldPop: boolean) {
          if (nextHours12 !== liveHoursRef.current) {
            liveHoursRef.current = nextHours12;
            setLiveHours12(nextHours12);
            if (shouldPop) {
              triggerPop(hourPopAnim);
            }
          }
          if (nextMinutes !== liveMinutesRef.current) {
            liveMinutesRef.current = nextMinutes;
            setLiveMinutes(nextMinutes);
            if (shouldPop) {
              triggerPop(minutePopAnim);
            }
          }
        },
      }),
      [hourPopAnim, minutePopAnim, triggerPop]
    );

    return (
      <>
        <Pressable
          onPress={() => onSelectMode("hour")}
          accessibilityRole="button"
          accessibilityLabel="Select hour"
          accessibilityState={{ selected: clockMode === "hour" }}
          style={[
            styles.timeBox,
            {
              backgroundColor:
                clockMode === "hour" ? colors.inkIsland : colors.surface,
              borderColor:
                clockMode === "hour" ? colors.inkIsland : colors.separator,
              borderRadius: radii.md,
            },
          ]}
        >
          <Animated.Text
            style={[
              styles.timeBoxText,
              {
                color: clockMode === "hour" ? colors.inkIslandText : colors.text,
                transform: [{ scale: hourPopAnim }],
              },
            ]}
          >
            {String(liveHours12).padStart(2, "0")}
          </Animated.Text>
        </Pressable>

        <Text style={[styles.timeColon, { color: colors.textTertiary }]}>
          :
        </Text>

        <Pressable
          onPress={() => onSelectMode("minute")}
          accessibilityRole="button"
          accessibilityLabel="Select minute"
          accessibilityState={{ selected: clockMode === "minute" }}
          style={[
            styles.timeBox,
            {
              backgroundColor:
                clockMode === "minute" ? colors.inkIsland : colors.surface,
              borderColor:
                clockMode === "minute" ? colors.inkIsland : colors.separator,
              borderRadius: radii.md,
            },
          ]}
        >
          <Animated.Text
            style={[
              styles.timeBoxText,
              {
                color:
                  clockMode === "minute" ? colors.inkIslandText : colors.text,
                transform: [{ scale: minutePopAnim }],
              },
            ]}
          >
            {String(liveMinutes).padStart(2, "0")}
          </Animated.Text>
        </Pressable>
      </>
    );
  })
);

interface DialNumbersHandle {
  setActiveValue: (val: number) => void;
}

const ClockDialNumbers = memo(
  forwardRef<
    DialNumbersHandle,
    {
      clockMode: ClockMode;
      activeDialValue: number;
      dialOpacityAnim: Animated.Value;
      dialScaleAnim: Animated.Value;
    }
  >(function ClockDialNumbers(
    { clockMode, activeDialValue, dialOpacityAnim, dialScaleAnim },
    ref
  ) {
    const { colors } = useTheme();
    const [activeVal, setActiveVal] = useState(activeDialValue);
    const activeValRef = useRef(activeDialValue);

    useEffect(() => {
      activeValRef.current = activeDialValue;
      setActiveVal(activeDialValue);
    }, [activeDialValue]);

    useImperativeHandle(
      ref,
      () => ({
        setActiveValue(val: number) {
          if (val !== activeValRef.current) {
            activeValRef.current = val;
            setActiveVal(val);
          }
        },
      }),
      []
    );

    const dialValues = clockMode === "hour" ? HOUR_VALUES : MINUTE_VALUES;

    return (
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            opacity: dialOpacityAnim,
            transform: [{ scale: dialScaleAnim }],
          },
        ]}
      >
        {dialValues.map((val, idx) => {
          const rad = ((idx * 30 - 90) * Math.PI) / 180;
          const x = DIAL_CENTER + Math.cos(rad) * DIAL_RADIUS;
          const y = DIAL_CENTER + Math.sin(rad) * DIAL_RADIUS;
          const active = val === activeVal;
          const label =
            clockMode === "minute" ? String(val).padStart(2, "0") : String(val);

          return (
            <View
              key={val}
              pointerEvents="none"
              style={[
                styles.clockNumWrap,
                { left: x - KNOB_SIZE / 2, top: y - KNOB_SIZE / 2 },
              ]}
            >
              <Text
                style={[
                  styles.clockNumText,
                  { color: active ? colors.inkIslandText : colors.text },
                ]}
              >
                {label}
              </Text>
            </View>
          );
        })}
      </Animated.View>
    );
  })
);

interface KnobDotHandle {
  setVisible: (visible: boolean) => void;
}

const ClockKnobDot = memo(
  forwardRef<KnobDotHandle, { initialVisible: boolean }>(function ClockKnobDot(
    { initialVisible },
    ref
  ) {
    const { colors } = useTheme();
    const [visible, setVisible] = useState(initialVisible);
    const visibleRef = useRef(initialVisible);

    useEffect(() => {
      visibleRef.current = initialVisible;
      setVisible(initialVisible);
    }, [initialVisible]);

    useImperativeHandle(
      ref,
      () => ({
        setVisible(next: boolean) {
          if (next !== visibleRef.current) {
            visibleRef.current = next;
            setVisible(next);
          }
        },
      }),
      []
    );

    return visible ? (
      <View
        style={[styles.clockKnobDot, { backgroundColor: colors.inkIslandText }]}
      />
    ) : null;
  })
);

function DateTimePickerContent({
  visible,
  initialEpochMs,
  onApply,
  onClose,
}: DateTimePickerModalProps) {
  const { colors, radii } = useTheme();

  const [draftMs, setDraftMs] = useState(initialEpochMs);
  const [clockMode, setClockMode] = useState<ClockMode>("hour");
  const [schedulerResetKey, setSchedulerResetKey] = useState(0);
  const reduceMotion = useReduceMotion();

  const initialHourDeg = getInitialClockDeg(initialEpochMs, "hour");
  const initialIsPm = new Date(initialEpochMs).getHours() >= 12;

  const draftMsRef = useRef(draftMs);
  const clockModeRef = useRef(clockMode);
  const reduceMotionRef = useRef(reduceMotion);
  const touchStartRef = useRef({ x: DIAL_CENTER, y: DIAL_CENTER });
  const isDraggingRef = useRef(false);
  const isAwaitingStopRef = useRef(false);
  const didTouchDialRef = useRef(false);
  const autoAdvanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentAngleRef = useRef(initialHourDeg);
  const targetDragAngleRef = useRef(initialHourDeg);
  const dragRafRef = useRef<number | null>(null);
  const lastRafTimeRef = useRef<number>(0);

  const timeReadoutRef = useRef<TimeReadoutHandle>(null);
  const dialNumbersRef = useRef<DialNumbersHandle>(null);
  const knobDotRef = useRef<KnobDotHandle>(null);

  const angleAnim = useRef(new Animated.Value(initialHourDeg)).current;
  const knobScaleAnim = useRef(new Animated.Value(1)).current;
  const dialOpacityAnim = useRef(new Animated.Value(1)).current;
  const dialScaleAnim = useRef(new Animated.Value(1)).current;
  const ampmAnim = useRef(
    new Animated.Value(initialIsPm ? AMPM_BTN_WIDTH + AMPM_GAP : 0)
  ).current;

  const prevModeRef = useRef<ClockMode>("hour");
  const lastAppliedDegRef = useRef(initialHourDeg);

  draftMsRef.current = draftMs;
  clockModeRef.current = clockMode;
  reduceMotionRef.current = reduceMotion;

  const clearAutoAdvanceTimer = useCallback(() => {
    if (autoAdvanceTimerRef.current !== null) {
      clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
  }, []);

  const stopDragLoop = useCallback(() => {
    if (dragRafRef.current !== null) {
      cancelAnimationFrame(dragRafRef.current);
      dragRafRef.current = null;
    }
  }, []);

  const startDragLoop = useCallback(() => {
    if (dragRafRef.current !== null) {
      return;
    }
    lastRafTimeRef.current = Date.now();

    const tick = () => {
      if (!isDraggingRef.current) {
        dragRafRef.current = null;
        return;
      }
      const diff = targetDragAngleRef.current - currentAngleRef.current;
      if (Math.abs(diff) < 0.05) {
        currentAngleRef.current = targetDragAngleRef.current;
        angleAnim.setValue(targetDragAngleRef.current);
        dragRafRef.current = null;
        return;
      }

      const now = Date.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastRafTimeRef.current) / 1000));
      lastRafTimeRef.current = now;

      const alpha = reduceMotionRef.current ? 1 : 1 - Math.exp(-26 * dt);
      const nextAngle = currentAngleRef.current + diff * alpha;

      currentAngleRef.current = nextAngle;
      angleAnim.setValue(nextAngle);

      dragRafRef.current = requestAnimationFrame(tick);
    };

    dragRafRef.current = requestAnimationFrame(tick);
  }, [angleAnim]);

  const syncAngleOnGrab = useCallback(() => {
    isAwaitingStopRef.current = true;
    angleAnim.stopAnimation((stoppedVal) => {
      isAwaitingStopRef.current = false;
      if (
        isDraggingRef.current &&
        typeof stoppedVal === "number" &&
        Number.isFinite(stoppedVal)
      ) {
        currentAngleRef.current = stoppedVal;
        const targetMod = ((targetDragAngleRef.current % 360) + 360) % 360;
        targetDragAngleRef.current =
          stoppedVal + shortestDelta(stoppedVal, targetMod);
        if (dragRafRef.current === null) {
          startDragLoop();
        }
      }
    });
  }, [angleAnim, startDragLoop]);

  const syncAngleOnGrabRef = useRef(syncAngleOnGrab);
  syncAngleOnGrabRef.current = syncAngleOnGrab;

  useEffect(() => {
    return () => {
      clearAutoAdvanceTimer();
      stopDragLoop();
      angleAnim.stopAnimation();
      knobScaleAnim.stopAnimation();
      dialOpacityAnim.stopAnimation();
      dialScaleAnim.stopAnimation();
      ampmAnim.stopAnimation();
    };
  }, [
    clearAutoAdvanceTimer,
    stopDragLoop,
    angleAnim,
    knobScaleAnim,
    dialOpacityAnim,
    dialScaleAnim,
    ampmAnim,
  ]);

  const animateHandTo = useCallback(
    (
      targetModDeg: number,
      mode: "spring" | "immediate",
      springConfig?: { stiffness: number; damping: number; mass: number }
    ) => {
      const nextUnwrapped =
        currentAngleRef.current +
        shortestDelta(currentAngleRef.current, targetModDeg);
      currentAngleRef.current = nextUnwrapped;
      angleAnim.stopAnimation();

      if (mode === "immediate" || reduceMotionRef.current) {
        angleAnim.setValue(nextUnwrapped);
        return;
      }

      Animated.spring(angleAnim, {
        toValue: nextUnwrapped,
        stiffness: springConfig?.stiffness ?? 260,
        damping: springConfig?.damping ?? 24,
        mass: springConfig?.mass ?? 0.9,
        useNativeDriver: true,
      }).start();
    },
    [angleAnim]
  );

  const isFirstMountRef = useRef(true);

  useEffect(() => {
    if (isFirstMountRef.current) {
      isFirstMountRef.current = false;
      if (visible) {
        return;
      }
    }

    if (visible) {
      clearAutoAdvanceTimer();
      stopDragLoop();
      isDraggingRef.current = false;
      isAwaitingStopRef.current = false;
      didTouchDialRef.current = false;

      const resetDate = new Date(initialEpochMs);
      const resetHours12 = resetDate.getHours() % 12 || 12;
      const resetMinutes = resetDate.getMinutes();
      prevModeRef.current = "hour";

      setDraftMs(initialEpochMs);
      draftMsRef.current = initialEpochMs;
      setClockMode("hour");
      setSchedulerResetKey((k) => k + 1);
      knobScaleAnim.stopAnimation();
      dialOpacityAnim.stopAnimation();
      dialScaleAnim.stopAnimation();
      ampmAnim.stopAnimation();
      knobScaleAnim.setValue(1);
      dialOpacityAnim.setValue(1);
      dialScaleAnim.setValue(1);
      ampmAnim.setValue(
        resetDate.getHours() >= 12 ? AMPM_BTN_WIDTH + AMPM_GAP : 0
      );
      const initDeg = getInitialClockDeg(initialEpochMs, "hour");
      lastAppliedDegRef.current = initDeg;
      targetDragAngleRef.current = initDeg;
      animateHandTo(initDeg, "immediate");

      timeReadoutRef.current?.setLiveTime(resetHours12, resetMinutes, false);
      dialNumbersRef.current?.setActiveValue(resetHours12);
      knobDotRef.current?.setVisible(false);
    } else {
      clearAutoAdvanceTimer();
      stopDragLoop();
      isDraggingRef.current = false;
      isAwaitingStopRef.current = false;
      didTouchDialRef.current = false;
      angleAnim.stopAnimation();
      knobScaleAnim.stopAnimation();
      dialOpacityAnim.stopAnimation();
      dialScaleAnim.stopAnimation();
      ampmAnim.stopAnimation();
    }
  }, [
    visible,
    initialEpochMs,
    clearAutoAdvanceTimer,
    stopDragLoop,
    animateHandTo,
    angleAnim,
    knobScaleAnim,
    dialOpacityAnim,
    dialScaleAnim,
    ampmAnim,
  ]);

  const draftDate = useMemo(() => new Date(draftMs), [draftMs]);
  const hours24 = draftDate.getHours();
  const minutes = draftDate.getMinutes();
  const isPm = hours24 >= 12;
  const hours12 = hours24 % 12 || 12;

  const targetClockDeg =
    clockMode === "hour" ? (hours12 % 12) * 30 : minutes * 6;

  useEffect(() => {
    if (lastAppliedDegRef.current === targetClockDeg) {
      return;
    }
    lastAppliedDegRef.current = targetClockDeg;
    if (!isDraggingRef.current) {
      animateHandTo(targetClockDeg, "spring");
    }
  }, [targetClockDeg, animateHandTo]);

  useEffect(() => {
    if (prevModeRef.current === clockMode) {
      return;
    }
    prevModeRef.current = clockMode;

    if (reduceMotionRef.current) {
      dialOpacityAnim.stopAnimation();
      dialScaleAnim.stopAnimation();
      dialOpacityAnim.setValue(1);
      dialScaleAnim.setValue(1);
      return;
    }

    dialOpacityAnim.setValue(0);
    dialScaleAnim.setValue(clockMode === "minute" ? 0.92 : 1.08);
    const anim = Animated.parallel([
      Animated.timing(dialOpacityAnim, {
        toValue: 1,
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.spring(dialScaleAnim, {
        toValue: 1,
        stiffness: 300,
        damping: 24,
        useNativeDriver: true,
      }),
    ]);
    anim.start();
    return () => {
      anim.stop();
    };
  }, [clockMode, dialOpacityAnim, dialScaleAnim]);

  useEffect(() => {
    const targetX = isPm ? AMPM_BTN_WIDTH + AMPM_GAP : 0;
    if (reduceMotionRef.current) {
      ampmAnim.stopAnimation();
      ampmAnim.setValue(targetX);
      return;
    }
    const anim = Animated.spring(ampmAnim, {
      toValue: targetX,
      stiffness: 340,
      damping: 26,
      mass: 0.85,
      useNativeDriver: true,
    });
    anim.start();
    return () => {
      anim.stop();
    };
  }, [isPm, ampmAnim]);

  const handleToggleAmPm = (nextPm: boolean) => {
    clearAutoAdvanceTimer();
    const nextMs = toggleAmPmMs(draftMsRef.current, nextPm);
    if (nextMs === draftMsRef.current) {
      return;
    }
    draftMsRef.current = nextMs;
    setDraftMs(nextMs);
  };

  const applyDragPoint = useCallback((x: number, y: number) => {
    const dx = x - DIAL_CENTER;
    const dy = y - DIAL_CENTER;
    if (Math.hypot(dx, dy) < DEAD_CENTER_RADIUS) {
      return;
    }

    const deg = getClockwiseDeg(dx, dy);
    targetDragAngleRef.current += shortestDelta(targetDragAngleRef.current, deg);

    const res = applyClockSelection(
      draftMsRef.current,
      clockModeRef.current,
      deg
    );
    if (!res.changed) {
      return;
    }

    draftMsRef.current = res.nextMs;
    timeReadoutRef.current?.setLiveTime(
      res.hours12,
      res.minutes,
      clockModeRef.current === "hour"
    );
    dialNumbersRef.current?.setActiveValue(res.activeDialValue);
    if (clockModeRef.current === "minute") {
      knobDotRef.current?.setVisible(res.showMinuteSubDot);
    }
  }, []);

  const applyDragPointRef = useRef(applyDragPoint);
  applyDragPointRef.current = applyDragPoint;

  const finishGesture = useCallback(
    (isRelease: boolean) => {
      isDraggingRef.current = false;
      isAwaitingStopRef.current = false;
      stopDragLoop();

      if (reduceMotionRef.current) {
        knobScaleAnim.setValue(1);
      } else {
        Animated.spring(knobScaleAnim, {
          toValue: 1,
          stiffness: 360,
          damping: 24,
          useNativeDriver: true,
        }).start();
      }

      if (didTouchDialRef.current) {
        const snappedDeg = getInitialClockDeg(
          draftMsRef.current,
          clockModeRef.current
        );
        lastAppliedDegRef.current = snappedDeg;
        setDraftMs(draftMsRef.current);

        animateHandTo(snappedDeg, "spring", {
          stiffness: 320,
          damping: 24,
          mass: 0.85,
        });

        if (isRelease && clockModeRef.current === "hour") {
          if (reduceMotionRef.current) {
            setClockMode("minute");
          } else {
            clearAutoAdvanceTimer();
            autoAdvanceTimerRef.current = setTimeout(() => {
              autoAdvanceTimerRef.current = null;
              setClockMode("minute");
            }, 150);
          }
        }
      }
    },
    [animateHandTo, clearAutoAdvanceTimer, knobScaleAnim, stopDragLoop]
  );

  const finishGestureRef = useRef(finishGesture);
  finishGestureRef.current = finishGesture;

  const dialPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponderCapture: () => true,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: (e) => {
        clearAutoAdvanceTimer();
        stopDragLoop();
        const { locationX, locationY } = e.nativeEvent;
        touchStartRef.current = { x: locationX, y: locationY };

        const dx = locationX - DIAL_CENTER;
        const dy = locationY - DIAL_CENTER;
        if (Math.hypot(dx, dy) < DEAD_CENTER_RADIUS) {
          didTouchDialRef.current = false;
          isDraggingRef.current = false;
          return;
        }

        didTouchDialRef.current = true;
        isDraggingRef.current = true;

        const deg = getClockwiseDeg(dx, dy);
        targetDragAngleRef.current =
          currentAngleRef.current + shortestDelta(currentAngleRef.current, deg);
        syncAngleOnGrabRef.current();

        if (!reduceMotionRef.current) {
          Animated.spring(knobScaleAnim, {
            toValue: 1.12,
            stiffness: 400,
            damping: 24,
            useNativeDriver: true,
          }).start();
        }

        applyDragPointRef.current(locationX, locationY);
      },
      onPanResponderMove: (_, gesture) => {
        const x = touchStartRef.current.x + gesture.dx;
        const y = touchStartRef.current.y + gesture.dy;

        if (!didTouchDialRef.current) {
          const dx = x - DIAL_CENTER;
          const dy = y - DIAL_CENTER;
          if (Math.hypot(dx, dy) < DEAD_CENTER_RADIUS) {
            return;
          }
          didTouchDialRef.current = true;
          isDraggingRef.current = true;

          const deg = getClockwiseDeg(dx, dy);
          targetDragAngleRef.current =
            currentAngleRef.current +
            shortestDelta(currentAngleRef.current, deg);
          syncAngleOnGrabRef.current();

          if (!reduceMotionRef.current) {
            Animated.spring(knobScaleAnim, {
              toValue: 1.12,
              stiffness: 400,
              damping: 24,
              useNativeDriver: true,
            }).start();
          }
        }

        applyDragPointRef.current(x, y);
        if (
          isDraggingRef.current &&
          !isAwaitingStopRef.current &&
          dragRafRef.current === null
        ) {
          startDragLoop();
        }
      },
      onPanResponderRelease: () => {
        finishGestureRef.current(true);
      },
      onPanResponderTerminate: () => {
        finishGestureRef.current(false);
      },
    })
  ).current;

  const activeDialValue =
    clockMode === "hour"
      ? hours12
      : minutes % 5 === 0
        ? minutes
        : -1;
  const showMinuteSubDot = clockMode === "minute" && minutes % 5 !== 0;

  const handRotate = angleAnim.interpolate({
    inputRange: [0, 360],
    outputRange: ["-90deg", "270deg"],
  });

  const handleSelectMode = useCallback(
    (mode: ClockMode) => {
      clearAutoAdvanceTimer();
      setClockMode(mode);
    },
    [clearAutoAdvanceTimer]
  );

  const handleClose = () => {
    clearAutoAdvanceTimer();
    stopDragLoop();
    onClose();
  };

  const handleDone = () => {
    clearAutoAdvanceTimer();
    stopDragLoop();
    onApply(draftMsRef.current);
  };

  return (
    <>
      <View
        style={[
          styles.handle,
          {
            backgroundColor: colors.borderStrong,
            borderRadius: radii.pill,
          },
        ]}
      />

          <DateTimeScheduler
            value={draftDate}
            resetKey={schedulerResetKey}
            onCalendarToggle={clearAutoAdvanceTimer}
            onChange={(next) => {
              clearAutoAdvanceTimer();
              const nextMs = next.getTime();
              draftMsRef.current = nextMs;
              setDraftMs(nextMs);
            }}
            onNow={() => {
              clearAutoAdvanceTimer();
              const nowMs = Date.now();
              draftMsRef.current = nowMs;
              setDraftMs(nowMs);
            }}
            style={styles.schedulerWrap}
          >
            <View>
              <View style={styles.timeReadout}>
                <TimeReadoutDigits
                  ref={timeReadoutRef}
                  hours12={hours12}
                  minutes={minutes}
                  clockMode={clockMode}
                  reduceMotion={reduceMotion}
                  onSelectMode={handleSelectMode}
                />

                <View
                  style={[
                    styles.ampmPill,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.separator,
                    },
                  ]}
                >
                  <Animated.View
                    pointerEvents="none"
                    style={[
                      styles.ampmIndicator,
                      {
                        backgroundColor: colors.text,
                        transform: [{ translateX: ampmAnim }],
                      },
                    ]}
                  />
                  <Pressable
                    onPress={() => handleToggleAmPm(false)}
                    accessibilityRole="button"
                    accessibilityLabel="AM"
                    accessibilityState={{ selected: !isPm }}
                    style={styles.ampmBtn}
                  >
                    <Text
                      style={[
                        styles.ampmText,
                        { color: !isPm ? colors.bg : colors.textSecondary },
                      ]}
                    >
                      AM
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => handleToggleAmPm(true)}
                    accessibilityRole="button"
                    accessibilityLabel="PM"
                    accessibilityState={{ selected: isPm }}
                    style={styles.ampmBtn}
                  >
                    <Text
                      style={[
                        styles.ampmText,
                        { color: isPm ? colors.bg : colors.textSecondary },
                      ]}
                    >
                      PM
                    </Text>
                  </Pressable>
                </View>
              </View>

              {/* Drag + Tap 12h Clock Dial */}
              <View
                collapsable={false}
                style={[
                  styles.clockDial,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.separator,
                  },
                ]}
                {...dialPanResponder.panHandlers}
              >
                <Animated.View
                  pointerEvents="none"
                  style={[
                    styles.clockHandWrap,
                    { transform: [{ rotate: handRotate }] },
                  ]}
                >
                  <View style={styles.clockHandLeft} />
                  <View style={styles.clockHandRight}>
                    <View
                      style={[
                        styles.clockArm,
                        { backgroundColor: colors.inkIsland },
                      ]}
                    />
                    <Animated.View
                      style={[
                        styles.clockKnob,
                        {
                          backgroundColor: colors.inkIsland,
                          transform: [{ scale: knobScaleAnim }],
                        },
                      ]}
                    >
                      <ClockKnobDot
                        ref={knobDotRef}
                        initialVisible={showMinuteSubDot}
                      />
                    </Animated.View>
                  </View>
                </Animated.View>

                <View
                  pointerEvents="none"
                  style={[
                    styles.clockCenter,
                    { backgroundColor: colors.inkIsland },
                  ]}
                />

                <ClockDialNumbers
                  ref={dialNumbersRef}
                  clockMode={clockMode}
                  activeDialValue={activeDialValue}
                  dialOpacityAnim={dialOpacityAnim}
                  dialScaleAnim={dialScaleAnim}
                />
              </View>
            </View>
          </DateTimeScheduler>

          <View
            style={[styles.actions, { borderTopColor: colors.separator }]}
          >
            <PillButton
              label="Cancel"
              variant="secondary"
              size="md"
              onPress={handleClose}
              style={styles.cancelBtn}
            />
            <PillButton
              label="Done"
              variant="primary"
              size="lg"
              onPress={handleDone}
              style={styles.doneBtn}
            />
          </View>
    </>
  );
}

export function DateTimePickerModal({
  visible,
  initialEpochMs,
  onApply,
  onClose,
}: DateTimePickerModalProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      backdropAccessibilityLabel="Close date and time picker"
      sheetStyle={[
        styles.panel,
        {
          backgroundColor: colors.card,
          borderTopColor: colors.separator,
          paddingBottom: Math.max(insets.bottom, 20),
        },
      ]}
    >
      <DateTimePickerContent
        visible={visible}
        initialEpochMs={initialEpochMs}
        onApply={onApply}
        onClose={onClose}
      />
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  panel: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderTopWidth: 1,
    paddingTop: 10,
    paddingHorizontal: 18,
  },
  handle: {
    width: 36,
    height: 4,
    alignSelf: "center",
    marginBottom: 10,
  },
  schedulerWrap: {
    marginBottom: 4,
  },
  timeReadout: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginBottom: 12,
  },
  timeBox: {
    borderWidth: 1,
    paddingVertical: 5,
    paddingHorizontal: 12,
  },
  timeBoxText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 24,
    fontVariant: ["tabular-nums"],
  },
  timeColon: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 22,
  },
  ampmPill: {
    flexDirection: "row",
    borderWidth: 1,
    borderRadius: 10,
    padding: AMPM_PADDING,
    gap: AMPM_GAP,
    marginLeft: 6,
    position: "relative",
  },
  ampmIndicator: {
    position: "absolute",
    top: AMPM_PADDING,
    bottom: AMPM_PADDING,
    left: AMPM_PADDING,
    width: AMPM_BTN_WIDTH,
    borderRadius: 7,
  },
  ampmBtn: {
    width: AMPM_BTN_WIDTH,
    borderRadius: 7,
    paddingVertical: 5,
    alignItems: "center",
    justifyContent: "center",
  },
  ampmText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 11.5,
  },
  clockDial: {
    width: DIAL_SIZE,
    height: DIAL_SIZE,
    borderRadius: DIAL_SIZE / 2,
    borderWidth: DIAL_BORDER,
    alignSelf: "center",
    position: "relative",
    marginBottom: 14,
  },
  clockHandWrap: {
    position: "absolute",
    left: DIAL_CENTER - HAND_WRAP_SIZE / 2,
    top: DIAL_CENTER - KNOB_SIZE / 2,
    width: HAND_WRAP_SIZE,
    height: KNOB_SIZE,
    flexDirection: "row",
    alignItems: "center",
  },
  clockHandLeft: {
    width: HAND_WRAP_SIZE / 2,
    height: KNOB_SIZE,
  },
  clockHandRight: {
    width: HAND_WRAP_SIZE / 2,
    height: KNOB_SIZE,
    flexDirection: "row",
    alignItems: "center",
  },
  clockArm: {
    width: DIAL_RADIUS - KNOB_SIZE / 2,
    height: 2,
  },
  clockKnob: {
    width: KNOB_SIZE,
    height: KNOB_SIZE,
    borderRadius: KNOB_SIZE / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  clockKnobDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  clockCenter: {
    position: "absolute",
    left: DIAL_CENTER - 3.5,
    top: DIAL_CENTER - 3.5,
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  clockNumWrap: {
    position: "absolute",
    width: KNOB_SIZE,
    height: KNOB_SIZE,
    alignItems: "center",
    justifyContent: "center",
  },
  clockNumText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 12.5,
  },
  actions: {
    flexDirection: "row",
    gap: 8,
    borderTopWidth: 1,
    paddingTop: 12,
  },
  cancelBtn: {
    flex: 1,
    height: 44,
  },
  doneBtn: {
    flex: 2,
    height: 44,
  },
});
