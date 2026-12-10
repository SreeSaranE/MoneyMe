import { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Modal,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DateTimeScheduler, PillButton } from "@/components/ui";
import { FONT_FAMILY, useTheme } from "@/theme";

const HOUR_VALUES = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const;
const MINUTE_VALUES = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55] as const;

const DIAL_SIZE = 216;
const DIAL_CENTER = DIAL_SIZE / 2;
const DIAL_RADIUS = 80;
const KNOB_SIZE = 32;
const HAND_WRAP_SIZE = (DIAL_RADIUS + KNOB_SIZE / 2) * 2;
const DEAD_CENTER_RADIUS = 6;

type ClockMode = "hour" | "minute";

export interface DateTimePickerModalProps {
  visible: boolean;
  initialEpochMs: number;
  onApply: (epochMs: number) => void;
  onClose: () => void;
}

function getClockwiseDeg(dx: number, dy: number): number {
  const rad = Math.atan2(dy, dx);
  return ((rad * 180) / Math.PI + 90 + 360) % 360;
}

export function DateTimePickerModal({
  visible,
  initialEpochMs,
  onApply,
  onClose,
}: DateTimePickerModalProps) {
  const { colors, radii } = useTheme();
  const insets = useSafeAreaInsets();

  const [draftMs, setDraftMs] = useState(initialEpochMs);
  const [clockMode, setClockMode] = useState<ClockMode>("hour");

  const draftMsRef = useRef(draftMs);
  const clockModeRef = useRef(clockMode);
  const touchStartRef = useRef({ x: DIAL_CENTER, y: DIAL_CENTER });
  const angleAnim = useRef(new Animated.Value(0)).current;

  draftMsRef.current = draftMs;
  clockModeRef.current = clockMode;

  useEffect(() => {
    if (visible) {
      setDraftMs(initialEpochMs);
      setClockMode("hour");
    }
  }, [visible, initialEpochMs]);

  const draftDate = useMemo(() => new Date(draftMs), [draftMs]);
  const hours24 = draftDate.getHours();
  const minutes = draftDate.getMinutes();
  const isPm = hours24 >= 12;
  const hours12 = hours24 % 12 || 12;

  const targetClockDeg =
    clockMode === "hour" ? (hours12 % 12) * 30 : minutes * 6;

  useEffect(() => {
    angleAnim.setValue(targetClockDeg);
  }, [targetClockDeg, angleAnim]);

  const handleToggleAmPm = (nextPm: boolean) => {
    if (nextPm === isPm) {
      return;
    }
    const next = new Date(draftMs);
    next.setHours(nextPm ? hours24 + 12 : hours24 - 12);
    setDraftMs(next.getTime());
  };

  const updateTimeFromPoint = (x: number, y: number) => {
    const dx = x - DIAL_CENTER;
    const dy = y - DIAL_CENTER;
    if (Math.hypot(dx, dy) < DEAD_CENTER_RADIUS) {
      return;
    }

    const deg = getClockwiseDeg(dx, dy);
    const current = new Date(draftMsRef.current);

    if (clockModeRef.current === "hour") {
      const snappedHour12 = Math.round(deg / 30) % 12 || 12;
      const curPm = current.getHours() >= 12;
      const nextHour24 = (snappedHour12 % 12) + (curPm ? 12 : 0);
      angleAnim.setValue((snappedHour12 % 12) * 30);

      if (nextHour24 !== current.getHours()) {
        current.setHours(nextHour24);
        const nextMs = current.getTime();
        draftMsRef.current = nextMs;
        setDraftMs(nextMs);
      }
      return;
    }

    const snappedMinute = Math.round(deg / 6) % 60;
    angleAnim.setValue(snappedMinute * 6);

    if (snappedMinute !== current.getMinutes()) {
      current.setMinutes(snappedMinute);
      const nextMs = current.getTime();
      draftMsRef.current = nextMs;
      setDraftMs(nextMs);
    }
  };

  const dialPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponderCapture: () => true,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: (e) => {
        const { locationX, locationY } = e.nativeEvent;
        touchStartRef.current = { x: locationX, y: locationY };
        updateTimeFromPoint(locationX, locationY);
      },
      onPanResponderMove: (_, gesture) => {
        updateTimeFromPoint(
          touchStartRef.current.x + gesture.dx,
          touchStartRef.current.y + gesture.dy
        );
      },
      onPanResponderRelease: () => {
        if (clockModeRef.current === "hour") {
          setClockMode("minute");
        }
      },
      onPanResponderTerminate: () => {
        // Keep the latest committed draftMs cleanly on interruption.
      },
    })
  ).current;

  const dialValues = clockMode === "hour" ? HOUR_VALUES : MINUTE_VALUES;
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

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.backdrop }]}
          onPress={onClose}
          accessibilityLabel="Close date and time picker"
        />
        <View
          style={[
            styles.panel,
            {
              backgroundColor: colors.card,
              borderTopColor: colors.separator,
              paddingBottom: Math.max(insets.bottom, 20),
            },
          ]}
        >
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
            onChange={(next) => setDraftMs(next.getTime())}
            onNow={() => setDraftMs(Date.now())}
            style={styles.schedulerWrap}
          >
            <View>
              <View style={styles.timeReadout}>
                <Pressable
                  onPress={() => setClockMode("hour")}
                  style={[
                    styles.timeBox,
                    {
                      backgroundColor:
                        clockMode === "hour"
                          ? colors.accentSoft
                          : colors.surface,
                      borderColor:
                        clockMode === "hour" ? colors.accent : colors.separator,
                      borderRadius: radii.md,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.timeBoxText,
                      {
                        color:
                          clockMode === "hour" ? colors.accent : colors.text,
                      },
                    ]}
                  >
                    {String(hours12).padStart(2, "0")}
                  </Text>
                </Pressable>

                <Text
                  style={[styles.timeColon, { color: colors.textTertiary }]}
                >
                  :
                </Text>

                <Pressable
                  onPress={() => setClockMode("minute")}
                  style={[
                    styles.timeBox,
                    {
                      backgroundColor:
                        clockMode === "minute"
                          ? colors.accentSoft
                          : colors.surface,
                      borderColor:
                        clockMode === "minute"
                          ? colors.accent
                          : colors.separator,
                      borderRadius: radii.md,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.timeBoxText,
                      {
                        color:
                          clockMode === "minute" ? colors.accent : colors.text,
                      },
                    ]}
                  >
                    {String(minutes).padStart(2, "0")}
                  </Text>
                </Pressable>

                <View
                  style={[
                    styles.ampmPill,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.separator,
                    },
                  ]}
                >
                  <Pressable
                    onPress={() => handleToggleAmPm(false)}
                    style={[
                      styles.ampmBtn,
                      {
                        backgroundColor: !isPm ? colors.text : "transparent",
                      },
                    ]}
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
                    style={[
                      styles.ampmBtn,
                      {
                        backgroundColor: isPm ? colors.text : "transparent",
                      },
                    ]}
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
                        { backgroundColor: colors.accent },
                      ]}
                    />
                    <View
                      style={[
                        styles.clockKnob,
                        { backgroundColor: colors.accent },
                      ]}
                    >
                      {showMinuteSubDot ? (
                        <View style={styles.clockKnobDot} />
                      ) : null}
                    </View>
                  </View>
                </Animated.View>

                <View
                  pointerEvents="none"
                  style={[
                    styles.clockCenter,
                    { backgroundColor: colors.accent },
                  ]}
                />

                {dialValues.map((val, idx) => {
                  const rad = ((idx * 30 - 90) * Math.PI) / 180;
                  const x = DIAL_CENTER + Math.cos(rad) * DIAL_RADIUS;
                  const y = DIAL_CENTER + Math.sin(rad) * DIAL_RADIUS;
                  const active = val === activeDialValue;
                  const label =
                    clockMode === "minute"
                      ? String(val).padStart(2, "0")
                      : String(val);

                  return (
                    <View
                      key={val}
                      pointerEvents="none"
                      style={[
                        styles.clockNumWrap,
                        { left: x - 16, top: y - 16 },
                      ]}
                    >
                      <Text
                        style={[
                          styles.clockNumText,
                          { color: active ? "#FFFFFF" : colors.text },
                        ]}
                      >
                        {label}
                      </Text>
                    </View>
                  );
                })}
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
              onPress={onClose}
              style={styles.cancelBtn}
            />
            <PillButton
              label="Done"
              variant="primary"
              size="lg"
              onPress={() => onApply(draftMs)}
              style={styles.doneBtn}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
  },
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
    padding: 3,
    gap: 2,
    marginLeft: 6,
  },
  ampmBtn: {
    borderRadius: 7,
    paddingVertical: 5,
    paddingHorizontal: 9,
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
    borderWidth: 1,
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
    backgroundColor: "#FFFFFF",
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
    width: 32,
    height: 32,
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
