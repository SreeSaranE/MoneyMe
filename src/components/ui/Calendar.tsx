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
  isSameDay,
  isSameMonth,
  MONTH_NAMES,
  startOfDay,
  toDateKey,
  toMonthKey,
  WEEKDAY_LABELS_MON,
  WEEKDAY_LABELS_SUN,
} from "@/components/ui/calendarUtils";
import { useReduceMotion } from "@/hooks/useReduceMotion";
import { FONT_FAMILY, useTheme } from "@/theme";

export interface CalendarProps {
  mode?: "single";
  month?: Date;
  defaultMonth?: Date;
  onMonthChange?: (month: Date) => void;
  weekStartsOn?: 0 | 1;
  disabled?: (date: Date) => boolean;
  quickNav?: boolean;
  selected?: Date;
  defaultSelected?: Date;
  onSelect?: (date: Date | undefined) => void;
  style?: StyleProp<ViewStyle>;
}

type NavView = "days" | "months" | "years";

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

export function Calendar(props: CalendarProps) {
  const {
    month: controlledMonth,
    defaultMonth,
    onMonthChange,
    weekStartsOn = 0,
    disabled,
    quickNav = true,
    style,
    selected,
    defaultSelected,
    onSelect,
  } = props;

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

  const [internalSelected, setInternalSelected] = useState<Date | undefined>(
    defaultSelected
  );

  const isSelectedControlled = "selected" in props;
  const currentSelected = isSelectedControlled ? selected : internalSelected;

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

  const handleSelectDay = (date: Date) => {
    if (disabled?.(date)) {
      return;
    }

    const next = isSameDay(currentSelected, date) ? undefined : date;
    if (!isSelectedControlled) {
      setInternalSelected(next);
    }
    onSelect?.(next);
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
                      const isDayDisabled = disabled?.(date) ?? false;
                      const isSelected = isSameDay(currentSelected, date);

                      return (
                        <View key={dateKey} style={styles.dayCell}>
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
                              isDayDisabled && styles.disabledBtn,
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
                              ]}
                            >
                              {date.getDate()}
                            </Text>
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
