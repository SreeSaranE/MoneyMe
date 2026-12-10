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

import { ChevronIcon, PillButton } from "@/components/ui";
import { FONT_FAMILY, useTheme } from "@/theme";

const FULL_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"] as const;
const HOUR_VALUES = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const;
const MINUTE_VALUES = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55] as const;

const DIAL_SIZE = 216;
const DIAL_CENTER = DIAL_SIZE / 2;
const DIAL_RADIUS = 80;
const KNOB_SIZE = 32;
const HAND_WRAP_SIZE = (DIAL_RADIUS + KNOB_SIZE / 2) * 2;
const DEAD_CENTER_RADIUS = 6;

type PickerTab = "date" | "time";
type ClockMode = "hour" | "minute";

export interface DateTimePickerModalProps {
  visible: boolean;
  initialEpochMs: number;
  onApply: (epochMs: number) => void;
  onClose: () => void;
}

function formatCompactDate(d: Date): string {
  return `${d.getDate()} ${SHORT_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

function formatCompactTime(d: Date): string {
  const h = d.getHours();
  const h12 = h % 12 || 12;
  const m = String(d.getMinutes()).padStart(2, "0");
  return `${h12}:${m} ${h >= 12 ? "PM" : "AM"}`;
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
  const { colors, isDark, radii } = useTheme();
  const insets = useSafeAreaInsets();

  const [draftMs, setDraftMs] = useState(initialEpochMs);
  const [tab, setTab] = useState<PickerTab>("date");
  const [clockMode, setClockMode] = useState<ClockMode>("hour");
  const [calYear, setCalYear] = useState(() =>
    new Date(initialEpochMs).getFullYear()
  );
  const [calMonth, setCalMonth] = useState(() =>
    new Date(initialEpochMs).getMonth()
  );

  const draftMsRef = useRef(draftMs);
  const clockModeRef = useRef(clockMode);
  const touchStartRef = useRef({ x: DIAL_CENTER, y: DIAL_CENTER });
  const angleAnim = useRef(new Animated.Value(0)).current;

  draftMsRef.current = draftMs;
  clockModeRef.current = clockMode;

  useEffect(() => {
    if (visible) {
      const d = new Date(initialEpochMs);
      setDraftMs(initialEpochMs);
      setCalYear(d.getFullYear());
      setCalMonth(d.getMonth());
      setTab("date");
      setClockMode("hour");
    }
  }, [visible, initialEpochMs]);

  const draftDate = useMemo(() => new Date(draftMs), [draftMs]);
  const selectedYear = draftDate.getFullYear();
  const selectedMonth = draftDate.getMonth();
  const selectedDay = draftDate.getDate();
  const hours24 = draftDate.getHours();
  const minutes = draftDate.getMinutes();
  const isPm = hours24 >= 12;
  const hours12 = hours24 % 12 || 12;

  const nowDate = new Date();
  const todayY = nowDate.getFullYear();
  const todayM = nowDate.getMonth();
  const todayD = nowDate.getDate();

  const isViewingToday =
    calYear === todayY &&
    calMonth === todayM &&
    selectedYear === todayY &&
    selectedMonth === todayM &&
    selectedDay === todayD;

  const targetClockDeg =
    clockMode === "hour" ? (hours12 % 12) * 30 : minutes * 6;

  useEffect(() => {
    angleAnim.setValue(targetClockDeg);
  }, [targetClockDeg, angleAnim]);

  const calendarCells = useMemo(() => {
    const firstDow = new Date(calYear, calMonth, 1).getDay();
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const cells: Array<number | null> = [];
    for (let i = 0; i < firstDow; i++) {
      cells.push(null);
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push(d);
    }
    return cells;
  }, [calYear, calMonth]);

  const handleShiftMonth = (delta: number) => {
    let nextMonth = calMonth + delta;
    let nextYear = calYear;
    if (nextMonth < 0) {
      nextMonth = 11;
      nextYear -= 1;
    } else if (nextMonth > 11) {
      nextMonth = 0;
      nextYear += 1;
    }
    setCalMonth(nextMonth);
    setCalYear(nextYear);
  };

  const handlePickDay = (day: number) => {
    const next = new Date(draftMs);
    next.setFullYear(calYear, calMonth, day);
    setDraftMs(next.getTime());
  };

  const handlePreset = (preset: "now" | "today" | "yesterday") => {
    const now = new Date();
    if (preset === "now") {
      setDraftMs(now.getTime());
      setCalYear(now.getFullYear());
      setCalMonth(now.getMonth());
      return;
    }
    const target = new Date(now);
    if (preset === "yesterday") {
      target.setDate(target.getDate() - 1);
    }
    const next = new Date(draftMs);
    next.setFullYear(target.getFullYear(), target.getMonth(), target.getDate());
    setDraftMs(next.getTime());
    setCalYear(target.getFullYear());
    setCalMonth(target.getMonth());
  };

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

          {/* Compact Header: Selected Date/Time Tabs + Quick Now */}
          <View style={styles.topBar}>
            <View
              style={[
                styles.modeSeg,
                { backgroundColor: colors.surface, borderRadius: 12 },
              ]}
            >
              <Pressable
                onPress={() => setTab("date")}
                style={[
                  styles.modeBtn,
                  tab === "date" && {
                    backgroundColor: colors.card,
                    borderWidth: isDark ? 1 : 0,
                    borderColor: colors.separator,
                  },
                  tab === "date" && !isDark && styles.activeShadow,
                ]}
              >
                <Text
                  style={[
                    styles.modeBtnText,
                    {
                      color:
                        tab === "date" ? colors.text : colors.textSecondary,
                      fontFamily:
                        tab === "date"
                          ? FONT_FAMILY.semiBold
                          : FONT_FAMILY.medium,
                    },
                  ]}
                >
                  {formatCompactDate(draftDate)}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setTab("time")}
                style={[
                  styles.modeBtn,
                  tab === "time" && {
                    backgroundColor: colors.card,
                    borderWidth: isDark ? 1 : 0,
                    borderColor: colors.separator,
                  },
                  tab === "time" && !isDark && styles.activeShadow,
                ]}
              >
                <Text
                  style={[
                    styles.modeBtnText,
                    {
                      color:
                        tab === "time" ? colors.text : colors.textSecondary,
                      fontFamily:
                        tab === "time"
                          ? FONT_FAMILY.semiBold
                          : FONT_FAMILY.medium,
                    },
                  ]}
                >
                  {formatCompactTime(draftDate)}
                </Text>
              </Pressable>
            </View>

            <PillButton
              label="Now"
              variant="secondary"
              size="sm"
              onPress={() => handlePreset("now")}
            />
          </View>

          {tab === "date" ? (
            <View>
              <View style={styles.calHead}>
                <Text style={[styles.calMonth, { color: colors.text }]}>
                  {FULL_MONTHS[calMonth]} {calYear}
                </Text>

                <View style={styles.calActions}>
                  {!isViewingToday ? (
                    <Pressable
                      onPress={() => handlePreset("today")}
                      style={[
                        styles.todayChip,
                        {
                          backgroundColor: colors.accentSoft,
                          borderRadius: radii.pill,
                        },
                      ]}
                    >
                      <Text
                        style={[styles.todayChipText, { color: colors.accent }]}
                      >
                        Today
                      </Text>
                    </Pressable>
                  ) : null}
                  <Pressable
                    onPress={() => handleShiftMonth(-1)}
                    accessibilityLabel="Previous month"
                    style={({ pressed }) => [
                      styles.calNavBtn,
                      {
                        backgroundColor: pressed
                          ? colors.borderStrong
                          : colors.surface,
                        borderRadius: radii.sm,
                      },
                    ]}
                  >
                    <ChevronIcon
                      size={12}
                      color={colors.text}
                      direction="left"
                    />
                  </Pressable>
                  <Pressable
                    onPress={() => handleShiftMonth(1)}
                    accessibilityLabel="Next month"
                    style={({ pressed }) => [
                      styles.calNavBtn,
                      {
                        backgroundColor: pressed
                          ? colors.borderStrong
                          : colors.surface,
                        borderRadius: radii.sm,
                      },
                    ]}
                  >
                    <ChevronIcon
                      size={12}
                      color={colors.text}
                      direction="right"
                    />
                  </Pressable>
                </View>
              </View>

              <View style={styles.calGrid}>
                {WEEKDAYS.map((dow, i) => (
                  <View key={`${dow}-${i}`} style={styles.calDowCell}>
                    <Text
                      style={[styles.calDow, { color: colors.textTertiary }]}
                    >
                      {dow}
                    </Text>
                  </View>
                ))}

                {calendarCells.map((day, idx) => {
                  if (day === null) {
                    return <View key={`e-${idx}`} style={styles.calCell} />;
                  }
                  const isSelected =
                    selectedYear === calYear &&
                    selectedMonth === calMonth &&
                    selectedDay === day;
                  const isToday =
                    todayY === calYear && todayM === calMonth && todayD === day;

                  return (
                    <View key={`d-${day}`} style={styles.calCell}>
                      <Pressable
                        onPress={() => handlePickDay(day)}
                        style={[
                          styles.calDayBtn,
                          {
                            borderRadius: radii.pill,
                            backgroundColor: isSelected
                              ? colors.text
                              : isToday
                                ? colors.accentSoft
                                : "transparent",
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.calDayText,
                            {
                              color: isSelected
                                ? colors.bg
                                : isToday
                                  ? colors.accent
                                  : colors.text,
                              fontFamily:
                                isSelected || isToday
                                  ? FONT_FAMILY.semiBold
                                  : FONT_FAMILY.medium,
                            },
                          ]}
                        >
                          {day}
                        </Text>
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            </View>
          ) : (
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
          )}

          <View style={styles.actions}>
            <PillButton
              label="Cancel"
              variant="outline"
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
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 12,
  },
  modeSeg: {
    flex: 1,
    flexDirection: "row",
    padding: 3,
    gap: 2,
  },
  modeBtn: {
    flex: 1,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  activeShadow: {
    shadowColor: "#000000",
    shadowOpacity: 0.06,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  modeBtnText: {
    fontSize: 12.5,
    fontVariant: ["tabular-nums"],
  },
  calHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  calMonth: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 14,
  },
  calActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  todayChip: {
    paddingVertical: 4,
    paddingHorizontal: 9,
  },
  todayChipText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 11,
  },
  calNavBtn: {
    width: 28,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  calGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginBottom: 10,
  },
  calDowCell: {
    width: "14.2857%",
    height: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  calCell: {
    width: "14.2857%",
    height: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  calDow: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 11,
  },
  calDayBtn: {
    width: 30,
    height: 30,
    alignItems: "center",
    justifyContent: "center",
  },
  calDayText: {
    fontSize: 12.5,
    fontVariant: ["tabular-nums"],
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
