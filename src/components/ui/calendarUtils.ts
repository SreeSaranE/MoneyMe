export type CalendarMode = "single" | "range" | "multiple";

export interface DateRange {
  from?: Date;
  to?: Date;
}

export interface CalendarEvent {
  date: Date;
  label?: string;
}

export interface TimeSlotOption {
  hours: number;
  minutes: number;
  label: string;
}

export const MONTH_NAMES = [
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

export const SHORT_WEEKDAYS = [
  "Sun",
  "Mon",
  "Tue",
  "Wed",
  "Thu",
  "Fri",
  "Sat",
] as const;

export const WEEKDAY_LABELS_SUN = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"] as const;
export const WEEKDAY_LABELS_MON = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"] as const;

export function isSameDay(a?: Date, b?: Date): boolean {
  if (!a || !b) {
    return false;
  }
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function isSameMonth(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
}

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function addMonths(date: Date, amount: number): Date {
  return new Date(date.getFullYear(), date.getMonth() + amount, 1);
}

export function isBefore(a: Date, b: Date): boolean {
  return startOfDay(a).getTime() < startOfDay(b).getTime();
}

export function isWithinRange(date: Date, range: DateRange): boolean {
  if (!range.from || !range.to) {
    return false;
  }
  const t = startOfDay(date).getTime();
  const from = startOfDay(range.from).getTime();
  const to = startOfDay(range.to).getTime();
  return t > Math.min(from, to) && t < Math.max(from, to);
}

export function buildMonthGrid(month: Date, weekStartsOn: 0 | 1): Date[] {
  const firstOfMonth = new Date(month.getFullYear(), month.getMonth(), 1);
  const firstWeekday = firstOfMonth.getDay();
  const leading = weekStartsOn === 1 ? (firstWeekday + 6) % 7 : firstWeekday;
  const gridStart = new Date(firstOfMonth);
  gridStart.setDate(gridStart.getDate() - leading);

  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(gridStart);
    d.setDate(gridStart.getDate() + i);
    return d;
  });
}

const MINUTES_PER_DAY = 1440;

function modMinutes(m: number): number {
  return ((m % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
}

export function getWeekDays(anchorDate: Date): Date[] {
  const startOfWeek = startOfDay(anchorDate);
  const day = startOfWeek.getDay();
  const diff = startOfWeek.getDate() - day + (day === 0 ? -6 : 1);
  startOfWeek.setDate(diff);

  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(startOfWeek);
    d.setDate(startOfWeek.getDate() + i);
    return d;
  });
}

export function formatTime12h(hours24: number, minutes: number): string {
  const period = hours24 >= 12 ? "PM" : "AM";
  const h12 = hours24 % 12 || 12;
  const mm = String(minutes).padStart(2, "0");
  return `${h12}:${mm} ${period}`;
}

export function getDefaultWindowStartMinutes(date: Date): number {
  const total = date.getHours() * 60 + date.getMinutes();
  const roundedDown30 = Math.floor(total / 30) * 30;
  return modMinutes(roundedDown30 - 60);
}

export function buildTimeSlots(
  windowStartMinutes: number,
  exactSelectedMinutes?: number
): TimeSlotOption[] {
  const baseStart = modMinutes(windowStartMinutes);
  const slotMinutes = Array.from({ length: 6 }, (_, i) =>
    modMinutes(baseStart + i * 30)
  );

  if (exactSelectedMinutes !== undefined) {
    const target = modMinutes(exactSelectedMinutes);
    const offsetFromStart = modMinutes(target - baseStart);
    const alreadyPresent = slotMinutes.some((m) => m === target);
    if (!alreadyPresent && offsetFromStart < 180) {
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < 6; i++) {
        const dist = Math.abs(offsetFromStart - i * 30);
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = i;
        }
      }
      slotMinutes[bestIdx] = target;
    }
  }

  return slotMinutes.map((total) => {
    const hours = Math.floor(total / 60);
    const minutes = total % 60;
    return {
      hours,
      minutes,
      label: formatTime12h(hours, minutes),
    };
  });
}

export function getTimeZoneLabel(date: Date): string {
  const offsetMin = -date.getTimezoneOffset();
  const sign = offsetMin >= 0 ? "+" : "-";
  const absMin = Math.abs(offsetMin);
  const h = Math.floor(absMin / 60);
  const m = absMin % 60;
  const offsetStr =
    m === 0 ? `${sign}${h}` : `${sign}${h}:${String(m).padStart(2, "0")}`;
  return `Local (GMT${offsetStr})`;
}
