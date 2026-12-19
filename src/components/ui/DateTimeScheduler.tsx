import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { Calendar } from "@/components/ui/Calendar";
import { ChevronIcon } from "@/components/ui/Icons";
import { PillButton } from "@/components/ui/PillButton";
import {
  getWeekDays,
  isSameDay,
  MONTH_NAMES,
  SHORT_WEEKDAYS,
  startOfDay,
  toDateKey,
} from "@/components/ui/calendarUtils";
import { useReduceMotion } from "@/hooks/useReduceMotion";
import { FONT_FAMILY, useTheme } from "@/theme";

export interface DateTimeSchedulerProps {
  value: Date;
  onChange: (next: Date) => void;
  onNow?: () => void;
  resetKey?: number;
  onCalendarToggle?: (open: boolean) => void;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

function SpringSelectionBg({
  active,
  reduceMotion,
  backgroundColor,
  borderRadius,
}: {
  active: boolean;
  reduceMotion: boolean;
  backgroundColor: string;
  borderRadius: number;
}) {
  const scaleAnim = useRef(new Animated.Value(active ? 1 : 0.7)).current;
  const opacityAnim = useRef(new Animated.Value(active ? 1 : 0)).current;
  const isInitialMountRef = useRef(true);

  useEffect(() => {
    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      scaleAnim.setValue(active ? 1 : 0.7);
      opacityAnim.setValue(active ? 1 : 0);
      return;
    }

    if (!active) {
      scaleAnim.setValue(0.7);
      opacityAnim.setValue(0);
      return;
    }

    if (reduceMotion) {
      scaleAnim.setValue(1);
      opacityAnim.setValue(1);
      return;
    }

    scaleAnim.setValue(0.7);
    opacityAnim.setValue(0);
    const anim = Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: 1,
        stiffness: 300,
        damping: 25,
        mass: 1,
        useNativeDriver: true,
      }),
      Animated.spring(opacityAnim, {
        toValue: 1,
        stiffness: 300,
        damping: 25,
        mass: 1,
        useNativeDriver: true,
      }),
    ]);
    anim.start();
    return () => {
      anim.stop();
    };
  }, [active, reduceMotion, scaleAnim, opacityAnim]);

  if (!active) {
    return null;
  }

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        {
          backgroundColor,
          borderRadius,
          opacity: opacityAnim,
          transform: [{ scale: scaleAnim }],
        },
      ]}
    />
  );
}

export function DateTimeScheduler({
  value,
  onChange,
  onNow,
  resetKey,
  onCalendarToggle,
  children,
  style,
}: DateTimeSchedulerProps) {
  const { colors, radii } = useTheme();
  const today = useMemo(() => startOfDay(new Date()), []);
  const reduceMotion = useReduceMotion();

  const [showFullCalendar, setShowFullCalendar] = useState(false);
  const [weekAnchor, setWeekAnchor] = useState(() => startOfDay(value));
  const [calendarMonth, setCalendarMonth] = useState(
    () => new Date(value.getFullYear(), value.getMonth(), 1)
  );

  const setCalendarMonthIfChanged = useCallback(
    (year: number, month: number) => {
      setCalendarMonth((prev) =>
        prev.getFullYear() === year && prev.getMonth() === month
          ? prev
          : new Date(year, month, 1)
      );
    },
    []
  );

  // Sync week strip when the calendar day jumps outside current week (e.g. Now).
  const valueYear = value.getFullYear();
  const valueMonth = value.getMonth();
  const valueDay = value.getDate();
  const valueDateKey = toDateKey(value);
  const prevDateKeyRef = useRef(valueDateKey);
  useEffect(() => {
    if (prevDateKeyRef.current === valueDateKey) {
      return;
    }
    prevDateKeyRef.current = valueDateKey;
    const d = new Date(valueYear, valueMonth, valueDay);
    setCalendarMonthIfChanged(valueYear, valueMonth);
    const week = getWeekDays(weekAnchor);
    const inCurrentWeek = week.some((wd) => isSameDay(wd, d));
    if (!inCurrentWeek) {
      setWeekAnchor(d);
    }
  }, [
    valueDateKey,
    valueYear,
    valueMonth,
    valueDay,
    weekAnchor,
    setCalendarMonthIfChanged,
  ]);

  const prevResetKeyRef = useRef(resetKey);
  useEffect(() => {
    if (resetKey === undefined || prevResetKeyRef.current === resetKey) {
      return;
    }
    prevResetKeyRef.current = resetKey;
    prevDateKeyRef.current = valueDateKey;
    setShowFullCalendar(false);
    setWeekAnchor(new Date(valueYear, valueMonth, valueDay));
    setCalendarMonthIfChanged(valueYear, valueMonth);
  }, [
    resetKey,
    valueDateKey,
    valueYear,
    valueMonth,
    valueDay,
    setCalendarMonthIfChanged,
  ]);

  const weekDays = useMemo(() => getWeekDays(weekAnchor), [weekAnchor]);

  const headerDate = showFullCalendar ? calendarMonth : weekAnchor;
  const monthYearLabel = `${MONTH_NAMES[headerDate.getMonth()]} ${headerDate.getFullYear()}`;

  const shiftWeek = (deltaDays: number) => {
    const next = new Date(weekAnchor);
    next.setDate(next.getDate() + deltaDays);
    setWeekAnchor(next);
  };

  const handleSelectDate = (day: Date) => {
    const next = new Date(value);
    next.setFullYear(day.getFullYear(), day.getMonth(), day.getDate());
    onChange(next);
    setWeekAnchor(startOfDay(day));
    setCalendarMonthIfChanged(day.getFullYear(), day.getMonth());
  };

  return (
    <View style={[styles.container, style]}>
      {/* Top Label Row */}
      <View style={styles.topLabelRow}>
        <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>
          Date &amp; Time
        </Text>
        {onNow ? (
          <PillButton
            label="Now"
            variant="secondary"
            size="sm"
            onPress={() => {
              const now = new Date();
              setShowFullCalendar(false);
              setWeekAnchor(startOfDay(now));
              setCalendarMonthIfChanged(now.getFullYear(), now.getMonth());
              onNow();
            }}
          />
        ) : null}
      </View>

      {/* Month / Year Header + Week Nav */}
      <View style={styles.monthHeaderRow}>
        <Pressable
          onPress={() => {
            const nextOpen = !showFullCalendar;
            if (nextOpen) {
              setCalendarMonthIfChanged(
                weekAnchor.getFullYear(),
                weekAnchor.getMonth()
              );
            }
            setShowFullCalendar(nextOpen);
            onCalendarToggle?.(nextOpen);
          }}
          accessibilityRole="button"
          accessibilityLabel={
            showFullCalendar ? "Collapse to week strip" : "Expand full calendar"
          }
          style={({ pressed }) => [
            styles.monthToggleBtn,
            {
              borderRadius: radii.sm,
              backgroundColor: pressed ? colors.surface : "transparent",
            },
          ]}
        >
          <Text style={[styles.monthTitle, { color: colors.text }]}>
            {monthYearLabel}
          </Text>
          <View style={showFullCalendar ? styles.chevronUp : undefined}>
            <ChevronIcon
              size={11}
              color={colors.textSecondary}
              direction="down"
            />
          </View>
        </Pressable>

        {!showFullCalendar ? (
          <View style={styles.arrowGroup}>
            <Pressable
              onPress={() => shiftWeek(-7)}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 2 }}
              accessibilityRole="button"
              accessibilityLabel="Previous week"
              style={({ pressed }) => [
                styles.arrowBtn,
                {
                  borderRadius: radii.sm,
                  backgroundColor: pressed ? colors.surface : "transparent",
                },
              ]}
            >
              <ChevronIcon
                size={13}
                color={colors.textSecondary}
                direction="left"
              />
            </Pressable>
            <Pressable
              onPress={() => shiftWeek(7)}
              hitSlop={{ top: 10, bottom: 10, left: 2, right: 10 }}
              accessibilityRole="button"
              accessibilityLabel="Next week"
              style={({ pressed }) => [
                styles.arrowBtn,
                {
                  borderRadius: radii.sm,
                  backgroundColor: pressed ? colors.surface : "transparent",
                },
              ]}
            >
              <ChevronIcon
                size={13}
                color={colors.textSecondary}
                direction="right"
              />
            </Pressable>
          </View>
        ) : null}
      </View>

      {/* Week Strip OR Full Month Calendar */}
      {showFullCalendar ? (
        <Calendar
          mode="single"
          selected={value}
          month={calendarMonth}
          onMonthChange={setCalendarMonth}
          weekStartsOn={1}
          onSelect={(d) => {
            if (!d) {
              setShowFullCalendar(false);
              return;
            }
            handleSelectDate(d);
            setShowFullCalendar(false);
          }}
          style={styles.fullCalendar}
        />
      ) : (
        <View style={styles.weekStrip}>
          {weekDays.map((day) => {
            const isSelected = isSameDay(value, day);
            const isToday = isSameDay(today, day);

            return (
              <View key={day.toISOString()} style={styles.weekDayCol}>
                <Text
                  style={[styles.weekDayLabel, { color: colors.textSecondary }]}
                >
                  {SHORT_WEEKDAYS[day.getDay()]}
                </Text>
                <Pressable
                  onPress={() => handleSelectDate(day)}
                  accessibilityRole="button"
                  accessibilityLabel={day.toDateString()}
                  accessibilityState={{ selected: isSelected }}
                  style={({ pressed }) => [
                    styles.weekDayBtn,
                    !isSelected &&
                      pressed && { backgroundColor: colors.surface },
                    isToday &&
                      !isSelected && {
                        borderWidth: 1,
                        borderColor: colors.borderStrong,
                      },
                  ]}
                >
                  <SpringSelectionBg
                    active={isSelected}
                    reduceMotion={reduceMotion}
                    backgroundColor={colors.text}
                    borderRadius={10}
                  />
                  <Text
                    style={[
                      styles.weekDayNum,
                      {
                        color: isSelected ? colors.bg : colors.text,
                        fontFamily:
                          isSelected || isToday
                            ? FONT_FAMILY.semiBold
                            : FONT_FAMILY.medium,
                      },
                    ]}
                  >
                    {day.getDate()}
                  </Text>
                </Pressable>
              </View>
            );
          })}
        </View>
      )}

      {!showFullCalendar && children ? (
        <View style={[styles.slotWrap, { borderTopColor: colors.separator }]}>
          {children}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
  },
  topLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  sectionLabel: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 12.5,
  },
  monthHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  monthToggleBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 4,
    paddingHorizontal: 6,
    marginLeft: -6,
  },
  monthTitle: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 15.5,
    letterSpacing: -0.2,
  },
  chevronUp: {
    transform: [{ rotate: "180deg" }],
  },
  arrowGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  arrowBtn: {
    width: 28,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  weekStrip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  weekDayCol: {
    flex: 1,
    alignItems: "center",
  },
  weekDayLabel: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 11,
    marginBottom: 6,
  },
  weekDayBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    position: "relative",
  },
  weekDayNum: {
    fontSize: 13.5,
    fontVariant: ["tabular-nums"],
  },
  fullCalendar: {
    marginTop: 2,
  },
  slotWrap: {
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
  },
});
