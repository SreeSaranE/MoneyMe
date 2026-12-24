import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { ChevronIcon } from "@/components/ui/Icons";
import {
  addMonths,
  buildMonthGrid,
  isBefore,
  isSameDay,
  isSameMonth,
  isWithinRange,
  MONTH_NAMES,
  startOfDay,
  toDateKey,
  toMonthKey,
  WEEKDAY_LABELS_MON,
  WEEKDAY_LABELS_SUN,
  type CalendarEvent,
  type CalendarMode,
  type DateRange,
} from "@/components/ui/calendarUtils";
import { useReduceMotion } from "@/hooks/useReduceMotion";
import { FONT_FAMILY, useTheme } from "@/theme";

interface CalendarSharedProps {
  month?: Date;
  defaultMonth?: Date;
  onMonthChange?: (month: Date) => void;
  weekStartsOn?: 0 | 1;
  disabled?: (date: Date) => boolean;
  bookedDates?: Date[];
  events?: CalendarEvent[];
  quickNav?: boolean;
  style?: StyleProp<ViewStyle>;
}

export interface CalendarSingleProps extends CalendarSharedProps {
  mode?: "single";
  selected?: Date;
  defaultSelected?: Date;
  onSelect?: (date: Date | undefined) => void;
}

export interface CalendarMultipleProps extends CalendarSharedProps {
  mode: "multiple";
  selected?: Date[];
  defaultSelected?: Date[];
  onSelect?: (dates: Date[]) => void;
}

export interface CalendarRangeProps extends CalendarSharedProps {
  mode: "range";
  selected?: DateRange;
  defaultSelected?: DateRange;
  onSelect?: (range: DateRange | undefined) => void;
}

export type CalendarProps =
  | CalendarSingleProps
  | CalendarMultipleProps
  | CalendarRangeProps;

type NavView = "days" | "months" | "years";

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const EMPTY_DATES: Date[] = [];

export function Calendar(props: CalendarProps) {
  const {
    mode = "single",
    month: controlledMonth,
    defaultMonth,
    onMonthChange,
    weekStartsOn = 0,
    disabled,
    bookedDates,
    events,
    quickNav = true,
    style,
    selected,
    defaultSelected,
    onSelect,
  } = props as CalendarSharedProps & {
    mode?: CalendarMode;
    selected?: Date | Date[] | DateRange;
    defaultSelected?: Date | Date[] | DateRange;
    onSelect?: (
      value: Date | undefined | Date[] | DateRange | undefined
    ) => void;
  };

  const { colors, radii } = useTheme();
  const today = useMemo(() => startOfDay(new Date()), []);
  const reduceMotion = useReduceMotion();

  const [internalMonth, setInternalMonth] = useState(() =>
    startOfDay(defaultMonth ?? controlledMonth ?? new Date())
  );
  const isMonthControlled = controlledMonth !== undefined;
  const displayedMonth = isMonthControlled ? controlledMonth : internalMonth;

  const [navView, setNavView] = useState<NavView>("days");
  const [direction, setDirection] = useState(1);
  const [yearAnchor, setYearAnchor] = useState(() =>
    displayedMonth.getFullYear()
  );

  const [internalSingle, setInternalSingle] = useState<Date | undefined>(
    mode === "single" ? (defaultSelected as Date | undefined) : undefined
  );
  const [internalMultiple, setInternalMultiple] = useState<Date[]>(
    mode === "multiple"
      ? ((defaultSelected as Date[] | undefined) ?? [])
      : []
  );
  const [internalRange, setInternalRange] = useState<DateRange | undefined>(
    mode === "range" ? (defaultSelected as DateRange | undefined) : undefined
  );

  const isSelectedControlled = "selected" in props;

  const currentSingle =
    mode === "single"
      ? ((isSelectedControlled ? selected : internalSingle) as Date | undefined)
      : undefined;
  const currentMultiple =
    mode === "multiple"
      ? ((isSelectedControlled ? (selected ?? EMPTY_DATES) : internalMultiple) as Date[])
      : EMPTY_DATES;
  const currentRange =
    mode === "range"
      ? ((isSelectedControlled ? selected : internalRange) as
          | DateRange
          | undefined)
      : undefined;

  const slideAnim = useRef(new Animated.Value(0)).current;
  const opacityAnim = useRef(new Animated.Value(1)).current;
  const monthKey = toMonthKey(displayedMonth);
  const prevMonthKeyRef = useRef(monthKey);
  const prevControlledMonthKeyRef = useRef(monthKey);
  const lastInternalMonthKeyRef = useRef<string | null>(null);
  const prevNavViewRef = useRef<NavView>(navView);
  const directionRef = useRef(direction);
  directionRef.current = direction;

  useEffect(() => {
    const monthChanged = prevMonthKeyRef.current !== monthKey;
    const viewChanged = prevNavViewRef.current !== navView;

    prevMonthKeyRef.current = monthKey;
    prevNavViewRef.current = navView;

    if (reduceMotion) {
      opacityAnim.stopAnimation();
      slideAnim.stopAnimation();
      opacityAnim.setValue(1);
      slideAnim.setValue(0);
      return;
    }

    if (!monthChanged && !viewChanged) {
      return;
    }

    opacityAnim.setValue(0);
    if (monthChanged && navView === "days") {
      slideAnim.setValue(directionRef.current * 12);
      const anim = Animated.parallel([
        Animated.timing(opacityAnim, {
          toValue: 1,
          duration: 180,
          easing: EASE_OUT,
          useNativeDriver: true,
        }),
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 180,
          easing: EASE_OUT,
          useNativeDriver: true,
        }),
      ]);
      anim.start();
      return () => {
        anim.stop();
      };
    } else {
      slideAnim.setValue(0);
      const anim = Animated.timing(opacityAnim, {
        toValue: 1,
        duration: 150,
        easing: EASE_OUT,
        useNativeDriver: true,
      });
      anim.start();
      return () => {
        anim.stop();
      };
    }
  }, [monthKey, navView, reduceMotion, opacityAnim, slideAnim]);

  useEffect(() => {
    return () => {
      opacityAnim.stopAnimation();
      slideAnim.stopAnimation();
    };
  }, [opacityAnim, slideAnim]);

  const setMonth = useCallback(
    (next: Date, dir: number) => {
      setDirection(dir);
      lastInternalMonthKeyRef.current = toMonthKey(next);
      if (!isMonthControlled) {
        setInternalMonth(next);
      }
      onMonthChange?.(next);
    },
    [isMonthControlled, onMonthChange]
  );

  const openYearsView = () => {
    setYearAnchor(displayedMonth.getFullYear());
    setNavView((prev) => (prev === "years" ? "days" : "years"));
  };

  const bookedDateKeys = useMemo(() => {
    const set = new Set<string>();
    if (bookedDates) {
      for (const b of bookedDates) {
        set.add(toDateKey(b));
      }
    }
    return set;
  }, [bookedDates]);

  const eventByDateKey = useMemo(() => {
    const map = new Map<string, CalendarEvent>();
    if (events) {
      for (const ev of events) {
        const key = toDateKey(ev.date);
        if (!map.has(key)) {
          map.set(key, ev);
        }
      }
    }
    return map;
  }, [events]);

  const multipleSelectedKeys = useMemo(() => {
    const set = new Set<string>();
    if (mode === "multiple") {
      for (const d of currentMultiple) {
        set.add(toDateKey(d));
      }
    }
    return set;
  }, [mode, currentMultiple]);

  const isDisabledByKey = (date: Date, dateKey: string) =>
    bookedDateKeys.has(dateKey) || (disabled?.(date) ?? false);

  const handleSelectDay = (date: Date) => {
    if (isDisabledByKey(date, toDateKey(date))) {
      return;
    }

    if (mode === "single") {
      const next = isSameDay(currentSingle, date) ? undefined : date;
      if (!isSelectedControlled) {
        setInternalSingle(next);
      }
      (onSelect as CalendarSingleProps["onSelect"])?.(next);
      return;
    }

    if (mode === "multiple") {
      const exists = currentMultiple.some((d) => isSameDay(d, date));
      const next = exists
        ? currentMultiple.filter((d) => !isSameDay(d, date))
        : [...currentMultiple, date];
      if (!isSelectedControlled) {
        setInternalMultiple(next);
      }
      (onSelect as CalendarMultipleProps["onSelect"])?.(next);
      return;
    }

    const from = currentRange?.from;
    const to = currentRange?.to;
    let next: DateRange;
    if (!from || (from && to)) {
      next = { from: date, to: undefined };
    } else if (isBefore(date, from)) {
      next = { from: date, to: from };
    } else {
      next = { from, to: date };
    }
    if (!isSelectedControlled) {
      setInternalRange(next);
    }
    (onSelect as CalendarRangeProps["onSelect"])?.(next);
  };

  const goToMonth = (offset: number) => {
    if (navView !== "days") {
      setNavView("days");
    }
    setMonth(addMonths(displayedMonth, offset), offset >= 0 ? 1 : -1);
  };

  const weekdayLabels =
    weekStartsOn === 1 ? WEEKDAY_LABELS_MON : WEEKDAY_LABELS_SUN;
  const displayedYear = displayedMonth.getFullYear();
  const displayedMonthIndex = displayedMonth.getMonth();

  // Reset picker view to days only when controlled `month` jumps externally (e.g. Now).
  useEffect(() => {
    if (!isMonthControlled || prevControlledMonthKeyRef.current === monthKey) {
      return;
    }
    prevControlledMonthKeyRef.current = monthKey;
    if (lastInternalMonthKeyRef.current === monthKey) {
      lastInternalMonthKeyRef.current = null;
      return;
    }
    lastInternalMonthKeyRef.current = null;
    setNavView("days");
    setYearAnchor(displayedYear);
  }, [isMonthControlled, monthKey, displayedYear]);
  const grid = useMemo(
    () =>
      buildMonthGrid(
        new Date(displayedYear, displayedMonthIndex, 1),
        weekStartsOn
      ),
    [displayedYear, displayedMonthIndex, weekStartsOn]
  );

  const weeks = useMemo(() => {
    const rows: Date[][] = [];
    for (let i = 0; i < grid.length; i += 7) {
      rows.push(grid.slice(i, i + 7));
    }
    return rows;
  }, [grid]);

  const normalizedRange = useMemo<DateRange | undefined>(() => {
    if (mode !== "range" || !currentRange) {
      return undefined;
    }
    const { from, to } = currentRange;
    if (from && to && isBefore(to, from)) {
      return { from: to, to: from };
    }
    return currentRange;
  }, [mode, currentRange]);

  const showRangeBand =
    mode === "range" &&
    Boolean(normalizedRange?.from) &&
    Boolean(normalizedRange?.to) &&
    !isSameDay(normalizedRange?.from, normalizedRange?.to);

  return (
    <View
      style={[
        styles.container,
        {
          borderRadius: radii.xl,
          borderColor: colors.separator,
          backgroundColor: colors.card,
        },
        style,
      ]}
    >
      {/* Header */}
      <View style={styles.header}>
        <Pressable
          onPress={() => goToMonth(-1)}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Previous month"
          style={({ pressed }) => [
            styles.navBtn,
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

        <View style={styles.quickNavGroup}>
          <Pressable
            disabled={!quickNav}
            onPress={() =>
              setNavView((prev) => (prev === "months" ? "days" : "months"))
            }
            accessibilityRole="button"
            accessibilityLabel="Show month picker"
            style={({ pressed }) => [
              styles.quickNavBtn,
              {
                borderRadius: radii.sm,
                backgroundColor:
                  navView === "months" || (quickNav && pressed)
                    ? colors.surface
                    : "transparent",
              },
            ]}
          >
            <Text style={[styles.quickNavText, { color: colors.text }]}>
              {MONTH_NAMES[displayedMonth.getMonth()]}
            </Text>
          </Pressable>

          <Pressable
            disabled={!quickNav}
            onPress={() => {
              if (navView === "months") {
                openYearsView();
              } else {
                setNavView("months");
              }
            }}
            accessibilityRole="button"
            accessibilityLabel="Toggle month or year picker"
            style={styles.quickNavSepBtn}
          >
            <Text
              style={[
                styles.quickNavSep,
                { color: colors.textTertiary },
              ]}
            >
              |
            </Text>
          </Pressable>

          <Pressable
            disabled={!quickNav}
            onPress={openYearsView}
            accessibilityRole="button"
            accessibilityLabel="Show year picker"
            style={({ pressed }) => [
              styles.quickNavBtn,
              {
                borderRadius: radii.sm,
                backgroundColor:
                  navView === "years" || (quickNav && pressed)
                    ? colors.surface
                    : "transparent",
              },
            ]}
          >
            <Text style={[styles.quickNavText, { color: colors.text }]}>
              {displayedMonth.getFullYear()}
            </Text>
          </Pressable>
        </View>

        <Pressable
          onPress={() => goToMonth(1)}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Next month"
          style={({ pressed }) => [
            styles.navBtn,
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

      {/* Body */}
      <View style={styles.bodyClip}>
        <Animated.View
          style={{
            opacity: opacityAnim,
            transform: [{ translateX: slideAnim }],
          }}
        >
          {navView === "days" ? (
            <View>
              <View style={styles.weekdayRow}>
                {weekdayLabels.map((label, i) => (
                  <View key={`${label}-${i}`} style={styles.weekdayCell}>
                    <Text
                      style={[
                        styles.weekdayText,
                        { color: colors.textSecondary },
                      ]}
                    >
                      {label}
                    </Text>
                  </View>
                ))}
              </View>

              <View style={styles.weeksWrap}>
                {weeks.map((week, weekIdx) => (
                  <View key={weekIdx} style={styles.weekRow}>
                    {week.map((date) => {
                      const dateKey = toDateKey(date);
                      const outsideMonth = !isSameMonth(date, displayedMonth);
                      const isToday = isSameDay(date, today);
                      const isBookedDay = bookedDateKeys.has(dateKey);
                      const event = eventByDateKey.get(dateKey);
                      const isDayDisabled =
                        isBookedDay || (disabled?.(date) ?? false);

                      let isSelected = false;
                      let isRangeStart = false;
                      let isRangeEnd = false;
                      let isInRange = false;

                      if (mode === "single") {
                        isSelected = isSameDay(currentSingle, date);
                      } else if (mode === "multiple") {
                        isSelected = multipleSelectedKeys.has(dateKey);
                      } else if (mode === "range" && normalizedRange) {
                        isRangeStart = isSameDay(normalizedRange.from, date);
                        isRangeEnd = isSameDay(normalizedRange.to, date);
                        isInRange = isWithinRange(date, normalizedRange);
                        isSelected = isRangeStart || isRangeEnd;
                      }

                      return (
                        <View key={dateKey} style={styles.dayCell}>
                          {showRangeBand &&
                          (isInRange || isRangeStart || isRangeEnd) ? (
                            <View
                              pointerEvents="none"
                              style={[
                                styles.rangeBand,
                                { backgroundColor: colors.surface },
                                isRangeStart
                                  ? styles.rangeBandStart
                                  : isRangeEnd
                                    ? styles.rangeBandEnd
                                    : styles.rangeBandFull,
                              ]}
                            />
                          ) : null}

                          <Pressable
                            disabled={isDayDisabled}
                            onPress={() => handleSelectDay(date)}
                            accessibilityRole="button"
                            accessibilityLabel={date.toDateString()}
                            accessibilityState={{
                              selected: isSelected,
                              disabled: isDayDisabled,
                            }}
                            style={({ pressed }) => [
                              styles.dayBtn,
                              { borderRadius: radii.pill },
                              !isSelected &&
                                !isDayDisabled &&
                                pressed && { backgroundColor: colors.surface },
                              isSelected && { backgroundColor: colors.text },
                              isToday &&
                                !isSelected && {
                                  borderWidth: 1,
                                  borderColor: colors.borderStrong,
                                },
                              isDayDisabled &&
                                !isBookedDay &&
                                styles.disabledBtn,
                              isBookedDay && styles.bookedBtn,
                            ]}
                          >
                            <Text
                              style={[
                                styles.dayText,
                                {
                                  color: isSelected
                                    ? colors.bg
                                    : outsideMonth
                                      ? colors.textTertiary
                                      : colors.text,
                                  fontFamily:
                                    isSelected || isToday
                                      ? FONT_FAMILY.semiBold
                                      : FONT_FAMILY.regular,
                                },
                                outsideMonth && !isSelected && styles.outsideText,
                                isBookedDay && styles.bookedText,
                              ]}
                            >
                              {date.getDate()}
                            </Text>
                            {event && !isSelected ? (
                              <View
                                style={[
                                  styles.eventDot,
                                  { backgroundColor: colors.textSecondary },
                                ]}
                              />
                            ) : null}
                          </Pressable>
                        </View>
                      );
                    })}
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          {navView === "months" ? (
            <View style={styles.pickerGrid}>
              {MONTH_NAMES.map((name, i) => {
                const active = i === displayedMonth.getMonth();
                return (
                  <View key={name} style={styles.pickerCell}>
                    <Pressable
                      onPress={() => {
                        setMonth(
                          new Date(displayedMonth.getFullYear(), i, 1),
                          1
                        );
                        setNavView("days");
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={name}
                      style={({ pressed }) => [
                        styles.pickerBtn,
                        { borderRadius: radii.sm },
                        !active &&
                          pressed && { backgroundColor: colors.surface },
                        active && { backgroundColor: colors.text },
                      ]}
                    >
                      <Text
                        style={[
                          styles.pickerText,
                          { color: active ? colors.bg : colors.text },
                        ]}
                      >
                        {name.slice(0, 3)}
                      </Text>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          ) : null}

          {navView === "years" ? (
            <View>
              <View style={styles.yearHeader}>
                <Pressable
                  onPress={() => setYearAnchor((y) => y - 12)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Previous years"
                  style={({ pressed }) => [
                    styles.navBtn,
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

                <Text
                  style={[
                    styles.yearRangeText,
                    { color: colors.textSecondary },
                  ]}
                >
                  {yearAnchor - 5}-{yearAnchor + 6}
                </Text>

                <Pressable
                  onPress={() => setYearAnchor((y) => y + 12)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Next years"
                  style={({ pressed }) => [
                    styles.navBtn,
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

              <View style={styles.pickerGrid}>
                {Array.from({ length: 12 }, (_, i) => yearAnchor - 5 + i).map(
                  (year) => {
                    const active = year === displayedMonth.getFullYear();
                    return (
                      <View key={year} style={styles.pickerCell}>
                        <Pressable
                          onPress={() => {
                            setMonth(
                              new Date(year, displayedMonth.getMonth(), 1),
                              1
                            );
                            setNavView("months");
                          }}
                          accessibilityRole="button"
                          accessibilityLabel={String(year)}
                          style={({ pressed }) => [
                            styles.pickerBtn,
                            { borderRadius: radii.sm },
                            !active &&
                              pressed && { backgroundColor: colors.surface },
                            active && { backgroundColor: colors.text },
                          ]}
                        >
                          <Text
                            style={[
                              styles.pickerText,
                              styles.tabular,
                              { color: active ? colors.bg : colors.text },
                            ]}
                          >
                            {year}
                          </Text>
                        </Pressable>
                      </View>
                    );
                  }
                )}
              </View>
            </View>
          ) : null}
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
    borderWidth: 1,
    padding: 12,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 4,
    marginBottom: 8,
  },
  navBtn: {
    width: 28,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  quickNavGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  quickNavBtn: {
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  quickNavText: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 13,
    letterSpacing: -0.15,
  },
  quickNavSepBtn: {
    paddingHorizontal: 2,
    paddingVertical: 4,
  },
  quickNavSep: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 13,
    opacity: 0.45,
  },
  bodyClip: {
    overflow: "hidden",
  },
  weekdayRow: {
    flexDirection: "row",
    marginBottom: 4,
  },
  weekdayCell: {
    width: "14.2857%",
    height: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  weekdayText: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 11,
  },
  weeksWrap: {
    gap: 2,
  },
  weekRow: {
    flexDirection: "row",
  },
  dayCell: {
    width: "14.2857%",
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  rangeBand: {
    position: "absolute",
    height: 32,
  },
  rangeBandFull: {
    left: 0,
    right: 0,
  },
  rangeBandStart: {
    left: "50%",
    right: 0,
  },
  rangeBandEnd: {
    left: 0,
    right: "50%",
  },
  dayBtn: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  dayText: {
    fontSize: 13,
    textAlign: "center",
    textAlignVertical: "center",
    includeFontPadding: false,
    fontVariant: ["tabular-nums"],
  },
  outsideText: {
    opacity: 0.45,
  },
  disabledBtn: {
    opacity: 0.3,
  },
  bookedBtn: {
    opacity: 0.45,
  },
  bookedText: {
    textDecorationLine: "line-through",
  },
  eventDot: {
    position: "absolute",
    bottom: 3,
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  pickerGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingVertical: 4,
  },
  pickerCell: {
    width: "33.3333%",
    padding: 2,
  },
  pickerBtn: {
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  pickerText: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 13,
    textAlign: "center",
    textAlignVertical: "center",
    includeFontPadding: false,
  },
  tabular: {
    fontVariant: ["tabular-nums"],
  },
  yearHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 2,
    marginBottom: 4,
  },
  yearRangeText: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 11,
    fontVariant: ["tabular-nums"],
  },
});
