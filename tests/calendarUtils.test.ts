import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  addMonths,
  buildMonthGrid,
  buildTimeSlots,
  formatTime12h,
  getDefaultWindowStartMinutes,
  getTimeZoneLabel,
  getWeekDays,
  isBefore,
  isSameDay,
  isSameMonth,
  isWithinRange,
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
  });

  it("formatTime12h formats midnight, noon, AM, and PM", () => {
    assert.equal(formatTime12h(0, 0), "12:00 AM");
    assert.equal(formatTime12h(12, 0), "12:00 PM");
    assert.equal(formatTime12h(4, 30), "4:30 AM");
    assert.equal(formatTime12h(20, 5), "8:05 PM");
  });

  it("buildTimeSlots builds 6 slots, wraps midnight, and preserves exactSelectedMinutes", () => {
    // Starts at 23:00 (1380) -> 23:00, 23:30, 00:00, 00:30, 01:00, 01:30
    const wrapped = buildTimeSlots(23 * 60);
    assert.equal(wrapped.length, 6);
    assert.equal(wrapped[0].label, "11:00 PM");
    assert.equal(wrapped[2].label, "12:00 AM");
    assert.equal(wrapped[5].label, "1:30 AM");

    // Preserve 8:29 AM (509 mins) inside window starting at 7:00 AM (420 mins)
    const exact = buildTimeSlots(7 * 60, 8 * 60 + 29);
    assert.equal(exact.length, 6);
    assert.equal(
      exact.some((s) => s.hours === 8 && s.minutes === 29 && s.label === "8:29 AM"),
      true
    );
  });

  it("getDefaultWindowStartMinutes and getTimeZoneLabel return deterministic values", () => {
    // 8:29 AM -> rounded down 30m = 8:00 AM (480) -> -60m = 7:00 AM (420)
    assert.equal(getDefaultWindowStartMinutes(new Date(2026, 11, 10, 8, 29)), 420);
    // 0:15 AM -> rounded down = 0 -> -60m wrapped = 23:00 (1380)
    assert.equal(getDefaultWindowStartMinutes(new Date(2026, 11, 10, 0, 15)), 1380);

    const tz = getTimeZoneLabel(new Date(2026, 11, 10));
    assert.match(tz, /^Local \(GMT[+-]\d+(:\d{2})?\)$/);
  });
});
