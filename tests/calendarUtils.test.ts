import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  addMonths,
  buildMonthGrid,
  getWeekDays,
  isBefore,
  isSameDay,
  isSameMonth,
  isWithinRange,
  toDateKey,
  toMonthKey,
} from "@/components/ui/calendarUtils";

describe("calendarUtils", () => {
  it("buildMonthGrid returns 42 dates for Sunday-start months", () => {
    // February 2024 starts on Thursday (day 4), leap year (29 days)
    const grid = buildMonthGrid(new Date(2024, 1, 1), 0);
    assert.equal(grid.length, 42);
    // Leading Sunday is Jan 28, 2024
    assert.equal(grid[0].getFullYear(), 2024);
    assert.equal(grid[0].getMonth(), 0);
    assert.equal(grid[0].getDate(), 28);
    // Feb 1 is at index 4
    assert.equal(grid[4].getMonth(), 1);
    assert.equal(grid[4].getDate(), 1);
    // Feb 29 is at index 32
    assert.equal(grid[32].getMonth(), 1);
    assert.equal(grid[32].getDate(), 29);
    // Trailing day at index 41 is March 9, 2024
    assert.equal(grid[41].getMonth(), 2);
    assert.equal(grid[41].getDate(), 9);
  });

  it("buildMonthGrid returns 42 dates for Monday-start months", () => {
    // February 2024 starts on Thursday -> 3 leading days (Mon Jan 29..Wed Jan 31)
    const grid = buildMonthGrid(new Date(2024, 1, 1), 1);
    assert.equal(grid.length, 42);
    assert.equal(grid[0].getMonth(), 0);
    assert.equal(grid[0].getDate(), 29);
    assert.equal(grid[3].getMonth(), 1);
    assert.equal(grid[3].getDate(), 1);
    assert.equal(grid[31].getMonth(), 1);
    assert.equal(grid[31].getDate(), 29);
    assert.equal(grid[41].getMonth(), 2);
    assert.equal(grid[41].getDate(), 10);
  });

  it("isSameDay compares calendar date ignoring time", () => {
    const a = new Date(2026, 5, 15, 9, 30);
    const b = new Date(2026, 5, 15, 22, 45);
    const c = new Date(2026, 5, 16, 9, 30);
    assert.equal(isSameDay(a, b), true);
    assert.equal(isSameDay(a, c), false);
    assert.equal(isSameDay(undefined, a), false);
  });

  it("isSameMonth compares year and month", () => {
    assert.equal(
      isSameMonth(new Date(2026, 0, 1), new Date(2026, 0, 31)),
      true
    );
    assert.equal(
      isSameMonth(new Date(2026, 0, 1), new Date(2025, 0, 1)),
      false
    );
  });

  it("addMonths shifts across year boundaries and normalizes to day 1", () => {
    const jan = addMonths(new Date(2025, 11, 20), 1);
    assert.equal(jan.getFullYear(), 2026);
    assert.equal(jan.getMonth(), 0);
    assert.equal(jan.getDate(), 1);

    const dec = addMonths(new Date(2026, 0, 15), -1);
    assert.equal(dec.getFullYear(), 2025);
    assert.equal(dec.getMonth(), 11);
    assert.equal(dec.getDate(), 1);
  });

  it("isBefore compares start-of-day timestamps", () => {
    assert.equal(
      isBefore(new Date(2026, 3, 10, 23, 59), new Date(2026, 3, 11, 0, 0)),
      true
    );
    assert.equal(
      isBefore(new Date(2026, 3, 10, 8, 0), new Date(2026, 3, 10, 20, 0)),
      false
    );
  });

  it("isWithinRange handles normal and reversed endpoints exclusively", () => {
    const start = new Date(2026, 3, 10);
    const end = new Date(2026, 3, 15);

    assert.equal(
      isWithinRange(new Date(2026, 3, 12), { from: start, to: end }),
      true
    );
    assert.equal(
      isWithinRange(new Date(2026, 3, 12), { from: end, to: start }),
      true
    );
    assert.equal(isWithinRange(start, { from: start, to: end }), false);
    assert.equal(isWithinRange(end, { from: start, to: end }), false);
    assert.equal(
      isWithinRange(new Date(2026, 3, 12), { from: start }),
      false
    );
  });

  it("getWeekDays returns 7 consecutive days Mon-Sun including when anchor is Sunday", () => {
    // 2026-12-13 is Sunday -> week is Mon Dec 7 .. Sun Dec 13
    const week = getWeekDays(new Date(2026, 11, 13, 18, 45));
    assert.equal(week.length, 7);
    assert.equal(week[0].getDay(), 1);
    assert.equal(week[0].getDate(), 7);
    assert.equal(week[6].getDay(), 0);
    assert.equal(week[6].getDate(), 13);
    assert.equal(week[0].getHours(), 0);
    const midWeek = getWeekDays(new Date(2026, 11, 9, 10, 0));
    assert.equal(midWeek[0].getDate(), 7);
    assert.equal(midWeek[6].getDate(), 13);

    const monday = getWeekDays(new Date(2026, 11, 7, 23, 59));
    assert.equal(monday[0].getDate(), 7);
    assert.equal(monday[6].getDate(), 13);
  });

  it("buildMonthGrid wraps across year boundaries in January and December", () => {
    // Jan 2026 starts on Thursday -> Sunday-start leads with Sun Dec 28, 2025.
    const janGrid = buildMonthGrid(new Date(2026, 0, 1), 0);
    assert.equal(janGrid[0].getFullYear(), 2025);
    assert.equal(janGrid[0].getMonth(), 11);
    assert.equal(janGrid[0].getDate(), 28);

    // Dec 2026 ends on Thursday -> Monday-start trails into Jan 2027.
    const decGrid = buildMonthGrid(new Date(2026, 11, 1), 1);
    assert.equal(decGrid[41].getFullYear(), 2027);
    assert.equal(decGrid[41].getMonth(), 0);
  });

  it("constructs each month and week cell independently at start-of-day across month/year boundaries (L8)", () => {
    const grid = buildMonthGrid(new Date(2026, 0, 1, 18, 45), 0);
    assert.equal(grid.length, 42);
    for (let i = 0; i < grid.length; i += 1) {
      assert.equal(grid[i].getHours(), 0);
      assert.equal(grid[i].getMinutes(), 0);
      assert.equal(grid[i].getSeconds(), 0);
      if (i > 0) {
        const prev = new Date(
          grid[i - 1].getFullYear(),
          grid[i - 1].getMonth(),
          grid[i - 1].getDate() + 1
        );
        assert.equal(isSameDay(grid[i], prev), true);
      }
    }

    const crossYearWeek = getWeekDays(new Date(2026, 0, 1, 23, 59));
    assert.equal(crossYearWeek.length, 7);
    assert.equal(crossYearWeek[0].getFullYear(), 2025);
    assert.equal(crossYearWeek[0].getMonth(), 11);
    assert.equal(crossYearWeek[0].getDate(), 29);
    assert.equal(crossYearWeek[6].getFullYear(), 2026);
    assert.equal(crossYearWeek[6].getMonth(), 0);
    assert.equal(crossYearWeek[6].getDate(), 4);
    for (const d of crossYearWeek) {
      assert.equal(d.getHours(), 0);
      assert.equal(d.getMinutes(), 0);
    }
  });

  it("toDateKey ignores time-of-day and distinguishes days, months, and years", () => {
    const morning = new Date(2026, 11, 16, 8, 5);
    const lateNight = new Date(2026, 11, 16, 23, 59);
    const nextDay = new Date(2026, 11, 17, 8, 5);
    const prevMonth = new Date(2026, 10, 16, 8, 5);
    const prevYear = new Date(2025, 11, 16, 8, 5);

    assert.equal(toDateKey(morning), toDateKey(lateNight));
    assert.notEqual(toDateKey(morning), toDateKey(nextDay));
    assert.notEqual(toDateKey(morning), toDateKey(prevMonth));
    assert.notEqual(toDateKey(morning), toDateKey(prevYear));
  });

  it("toMonthKey ignores day-of-month and time-of-day and distinguishes months and years", () => {
    const monthStart = new Date(2026, 11, 1, 0, 0);
    const monthEnd = new Date(2026, 11, 31, 23, 59);
    const prevMonth = new Date(2026, 10, 1, 0, 0);
    const prevYear = new Date(2025, 11, 1, 0, 0);

    assert.equal(toMonthKey(monthStart), toMonthKey(monthEnd));
    assert.notEqual(toMonthKey(monthStart), toMonthKey(prevMonth));
    assert.notEqual(toMonthKey(monthStart), toMonthKey(prevYear));
  });
});
