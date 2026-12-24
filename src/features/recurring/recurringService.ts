import type {
  RecurringInterval,
  RecurringPaymentWithDetails,
  SqliteExecutor,
  TransactionWithDetails,
} from "@/data/db/types";
import {
  getRecurringPaymentById,
  listRecurringPayments,
  markRecurringPaymentLogged,
} from "@/data/repositories/recurringRepository";
import { recordTransaction } from "@/data/repositories/transactionRepository";

export const RECURRING_SHORT_MONTHS = [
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

export const RECURRING_WEEKDAYS = [
  "Sun",
  "Mon",
  "Tue",
  "Wed",
  "Thu",
  "Fri",
  "Sat",
] as const;

export const RECURRING_WEEKDAYS_FULL = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

export interface RecurringNextDue {
  item: RecurringPaymentWithDetails;
  dueDate: Date;
  daysUntil: number;
}

export interface RecurringSummary {
  activeCount: number;
  pausedCount: number;
  monthlyExpenseMinor: number;
  monthlyIncomeMinor: number;
  monthlyNetMinor: number;
  nextDue: RecurringNextDue | null;
}

export type RecurringCountdownTone = "paid" | "paused" | "dueSoon" | "neutral";

export interface RecurringCountdown {
  label: string;
  tone: RecurringCountdownTone;
}

export interface LogRecurringResult {
  status: "created" | "duplicate";
  transaction: TransactionWithDetails;
  recurring: RecurringPaymentWithDetails;
}

export interface AutoLogRecurringResult {
  loggedCount: number;
  loggedNames: string[];
}

export function getDaysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

export function toLocalStartOfDay(ms: number): Date {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function diffCalendarDays(fromDate: Date, toDate: Date): number {
  const utcFrom = Date.UTC(
    fromDate.getFullYear(),
    fromDate.getMonth(),
    fromDate.getDate()
  );
  const utcTo = Date.UTC(
    toDate.getFullYear(),
    toDate.getMonth(),
    toDate.getDate()
  );
  return Math.round((utcTo - utcFrom) / 86_400_000);
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

export function getCycleKeyForDate(
  interval: RecurringInterval,
  date: Date
): string {
  const y = date.getFullYear();
  const m = pad2(date.getMonth() + 1);
  const d = pad2(date.getDate());
  if (interval === "monthly") {
    return `${y}-${m}`;
  }
  if (interval === "yearly") {
    return `${y}`;
  }
  return `${y}-${m}-${d}`;
}

export function getNextDueDate(
  item: Pick<
    RecurringPaymentWithDetails,
    "interval" | "dayOfMonth" | "dayOfWeek" | "monthOfYear" | "startDate"
  >,
  nowMs: number = Date.now()
): Date {
  const today = toLocalStartOfDay(nowMs);
  const start = toLocalStartOfDay(item.startDate);
  const anchor = start.getTime() > today.getTime() ? start : today;

  const y = anchor.getFullYear();
  const m = anchor.getMonth();
  const d = anchor.getDate();

  if (item.interval === "daily") {
    return anchor;
  }

  if (item.interval === "weekly") {
    const targetDow = item.dayOfWeek ?? anchor.getDay();
    const offset = (targetDow - anchor.getDay() + 7) % 7;
    return new Date(y, m, d + offset);
  }

  if (item.interval === "yearly") {
    const targetMonth = item.monthOfYear ?? 0;
    const rawDay = item.dayOfMonth ?? 1;
    const candidateThisYear = new Date(
      y,
      targetMonth,
      Math.min(rawDay, getDaysInMonth(y, targetMonth))
    );
    if (candidateThisYear.getTime() >= anchor.getTime()) {
      return candidateThisYear;
    }
    return new Date(
      y + 1,
      targetMonth,
      Math.min(rawDay, getDaysInMonth(y + 1, targetMonth))
    );
  }

  // monthly
  const rawDay = item.dayOfMonth ?? 1;
  const candidateThisMonth = new Date(
    y,
    m,
    Math.min(rawDay, getDaysInMonth(y, m))
  );
  if (candidateThisMonth.getTime() >= anchor.getTime()) {
    return candidateThisMonth;
  }
  const nextMonthDate = new Date(y, m + 1, 1);
  return new Date(
    nextMonthDate.getFullYear(),
    nextMonthDate.getMonth(),
    Math.min(
      rawDay,
      getDaysInMonth(nextMonthDate.getFullYear(), nextMonthDate.getMonth())
    )
  );
}

export function getMostRecentDueDateOnOrBefore(
  item: Pick<
    RecurringPaymentWithDetails,
    "interval" | "dayOfMonth" | "dayOfWeek" | "monthOfYear" | "startDate"
  >,
  nowMs: number = Date.now()
): Date | null {
  const today = toLocalStartOfDay(nowMs);
  const start = toLocalStartOfDay(item.startDate);
  if (start.getTime() > today.getTime()) {
    return null;
  }

  const y = today.getFullYear();
  const m = today.getMonth();
  const d = today.getDate();

  let candidate: Date;

  if (item.interval === "daily") {
    candidate = today;
  } else if (item.interval === "weekly") {
    const targetDow = item.dayOfWeek ?? today.getDay();
    const back = (today.getDay() - targetDow + 7) % 7;
    candidate = new Date(y, m, d - back);
  } else if (item.interval === "yearly") {
    const targetMonth = item.monthOfYear ?? 0;
    const rawDay = item.dayOfMonth ?? 1;
    const thisYear = new Date(
      y,
      targetMonth,
      Math.min(rawDay, getDaysInMonth(y, targetMonth))
    );
    candidate =
      thisYear.getTime() <= today.getTime()
        ? thisYear
        : new Date(
            y - 1,
            targetMonth,
            Math.min(rawDay, getDaysInMonth(y - 1, targetMonth))
          );
  } else {
    // monthly
    const rawDay = item.dayOfMonth ?? 1;
    const thisMonth = new Date(y, m, Math.min(rawDay, getDaysInMonth(y, m)));
    if (thisMonth.getTime() <= today.getTime()) {
      candidate = thisMonth;
    } else {
      const prevMonth = new Date(y, m - 1, 1);
      candidate = new Date(
        prevMonth.getFullYear(),
        prevMonth.getMonth(),
        Math.min(
          rawDay,
          getDaysInMonth(prevMonth.getFullYear(), prevMonth.getMonth())
        )
      );
    }
  }

  return candidate.getTime() >= start.getTime() ? candidate : null;
}

export function isPaidForCurrentCycle(
  item: Pick<
    RecurringPaymentWithDetails,
    | "interval"
    | "dayOfMonth"
    | "dayOfWeek"
    | "monthOfYear"
    | "startDate"
    | "lastLoggedCycle"
  >,
  nowMs: number = Date.now()
): boolean {
  if (!item.lastLoggedCycle) {
    return false;
  }
  const today = toLocalStartOfDay(nowMs);
  const nextDue = getNextDueDate(item, nowMs);

  if (item.interval === "daily") {
    return item.lastLoggedCycle === getCycleKeyForDate("daily", today);
  }

  if (item.interval === "monthly") {
    return (
      item.lastLoggedCycle === getCycleKeyForDate("monthly", today) ||
      item.lastLoggedCycle === getCycleKeyForDate("monthly", nextDue)
    );
  }

  if (item.interval === "yearly") {
    return (
      item.lastLoggedCycle === getCycleKeyForDate("yearly", today) ||
      item.lastLoggedCycle === getCycleKeyForDate("yearly", nextDue)
    );
  }

  // weekly
  if (item.lastLoggedCycle === getCycleKeyForDate("weekly", nextDue)) {
    return true;
  }
  const recentDue = getMostRecentDueDateOnOrBefore(item, nowMs);
  if (recentDue && diffCalendarDays(recentDue, today) < 7) {
    return item.lastLoggedCycle === getCycleKeyForDate("weekly", recentDue);
  }
  return false;
}

export function computeMonthlyEquivalentMinor(
  amountMinor: number,
  interval: RecurringInterval
): number {
  switch (interval) {
    case "daily":
      return amountMinor * 30;
    case "weekly":
      return Math.round((amountMinor * 52) / 12);
    case "yearly":
      return Math.round(amountMinor / 12);
    case "monthly":
    default:
      return amountMinor;
  }
}

export function computeRecurringSummary(
  items: readonly RecurringPaymentWithDetails[],
  nowMs: number = Date.now()
): RecurringSummary {
  const today = toLocalStartOfDay(nowMs);
  let activeCount = 0;
  let pausedCount = 0;
  let monthlyExpenseMinor = 0;
  let monthlyIncomeMinor = 0;

  const activeCandidates: {
    item: RecurringPaymentWithDetails;
    dueDate: Date;
    daysUntil: number;
    paid: boolean;
  }[] = [];

  for (const item of items) {
    if (item.isPaused) {
      pausedCount += 1;
      continue;
    }
    activeCount += 1;
    const monthly = computeMonthlyEquivalentMinor(
      item.amountMinor,
      item.interval
    );
    if (item.direction === "credit") {
      monthlyIncomeMinor += monthly;
    } else {
      monthlyExpenseMinor += monthly;
    }

    const dueDate = getNextDueDate(item, nowMs);
    activeCandidates.push({
      item,
      dueDate,
      daysUntil: diffCalendarDays(today, dueDate),
      paid: isPaidForCurrentCycle(item, nowMs),
    });
  }

  const byDue = (
    a: (typeof activeCandidates)[number],
    b: (typeof activeCandidates)[number]
  ) => a.daysUntil - b.daysUntil || a.item.name.localeCompare(b.item.name);

  const unpaidDebit = activeCandidates
    .filter((c) => !c.paid && c.item.direction === "debit")
    .sort(byDue)[0];
  const unpaidCredit = activeCandidates
    .filter((c) => !c.paid && c.item.direction === "credit")
    .sort(byDue)[0];
  const anyActive = activeCandidates.sort(byDue)[0];
  const chosen = unpaidDebit ?? unpaidCredit ?? anyActive ?? null;

  return {
    activeCount,
    pausedCount,
    monthlyExpenseMinor,
    monthlyIncomeMinor,
    monthlyNetMinor: monthlyIncomeMinor - monthlyExpenseMinor,
    nextDue: chosen
      ? {
          item: chosen.item,
          dueDate: chosen.dueDate,
          daysUntil: chosen.daysUntil,
        }
      : null,
  };
}

export function sortRecurringPayments(
  items: readonly RecurringPaymentWithDetails[],
  nowMs: number = Date.now()
): RecurringPaymentWithDetails[] {
  const today = toLocalStartOfDay(nowMs);
  return [...items].sort((a, b) => {
    if (a.isPaused !== b.isPaused) {
      return a.isPaused ? 1 : -1;
    }
    const daysA = diffCalendarDays(today, getNextDueDate(a, nowMs));
    const daysB = diffCalendarDays(today, getNextDueDate(b, nowMs));
    if (daysA !== daysB) {
      return daysA - daysB;
    }
    const paidA = isPaidForCurrentCycle(a, nowMs);
    const paidB = isPaidForCurrentCycle(b, nowMs);
    if (paidA !== paidB) {
      return paidA ? 1 : -1;
    }
    return a.name.localeCompare(b.name);
  });
}

function ordinalDay(day: number): string {
  const mod100 = day % 100;
  if (mod100 >= 11 && mod100 <= 13) {
    return `${day}th`;
  }
  switch (day % 10) {
    case 1:
      return `${day}st`;
    case 2:
      return `${day}nd`;
    case 3:
      return `${day}rd`;
    default:
      return `${day}th`;
  }
}

export function formatPayDateLabel(
  item: Pick<
    RecurringPaymentWithDetails,
    "interval" | "dayOfMonth" | "dayOfWeek" | "monthOfYear"
  >
): string {
  if (item.interval === "daily") {
    return "Every day";
  }
  if (item.interval === "weekly") {
    return `Every ${RECURRING_WEEKDAYS[item.dayOfWeek ?? 0]}`;
  }
  if (item.interval === "yearly") {
    const mon = RECURRING_SHORT_MONTHS[item.monthOfYear ?? 0] ?? "Jan";
    return `${item.dayOfMonth ?? 1} ${mon}`;
  }
  return ordinalDay(item.dayOfMonth ?? 1);
}

export function formatIntervalLabel(interval: RecurringInterval): string {
  switch (interval) {
    case "daily":
      return "Daily";
    case "weekly":
      return "Weekly";
    case "monthly":
      return "Monthly";
    case "yearly":
      return "Yearly";
  }
}

export function formatDueCountdown(
  item: RecurringPaymentWithDetails,
  nowMs: number = Date.now()
): RecurringCountdown {
  if (item.isPaused) {
    return { label: "Paused", tone: "paused" };
  }
  if (isPaidForCurrentCycle(item, nowMs)) {
    return { label: "Paid", tone: "paid" };
  }
  const today = toLocalStartOfDay(nowMs);
  const days = diffCalendarDays(today, getNextDueDate(item, nowMs));
  if (days <= 0) {
    return { label: "Today", tone: "dueSoon" };
  }
  if (days === 1) {
    return { label: "Tomorrow", tone: "dueSoon" };
  }
  if (days <= 5) {
    return { label: `In ${days}d`, tone: "dueSoon" };
  }
  return { label: `In ${days}d`, tone: "neutral" };
}

export function formatNextDueHint(
  nextDue: RecurringNextDue | null
): string | null {
  if (!nextDue) {
    return null;
  }
  const when =
    nextDue.daysUntil <= 0
      ? "today"
      : nextDue.daysUntil === 1
        ? "tomorrow"
        : `in ${nextDue.daysUntil}d`;
  return `Next: ${nextDue.item.name} ${when}`;
}

function advanceOneCycleFromDate(
  item: Pick<
    RecurringPaymentWithDetails,
    "interval" | "dayOfMonth" | "monthOfYear"
  >,
  dueDate: Date
): Date {
  const y = dueDate.getFullYear();
  const m = dueDate.getMonth();
  const d = dueDate.getDate();
  if (item.interval === "daily") {
    return new Date(y, m, d + 1);
  }
  if (item.interval === "weekly") {
    return new Date(y, m, d + 7);
  }
  if (item.interval === "yearly") {
    const mon = item.monthOfYear ?? m;
    const rawDay = item.dayOfMonth ?? d;
    return new Date(
      y + 1,
      mon,
      Math.min(rawDay, getDaysInMonth(y + 1, mon))
    );
  }
  const nextMonth = new Date(y, m + 1, 1);
  const rawDay = item.dayOfMonth ?? d;
  return new Date(
    nextMonth.getFullYear(),
    nextMonth.getMonth(),
    Math.min(
      rawDay,
      getDaysInMonth(nextMonth.getFullYear(), nextMonth.getMonth())
    )
  );
}

/**
 * Computes the next local 9:00 AM notification timestamp for a recurring item.
 * Returns null if paused or reminders are disabled.
 */
export function computeNextReminderTriggerMs(
  item: RecurringPaymentWithDetails,
  nowMs: number = Date.now()
): number | null {
  if (item.isPaused || item.reminderDaysBefore === null) {
    return null;
  }

  let dueDate = getNextDueDate(item, nowMs);
  if (isPaidForCurrentCycle(item, nowMs)) {
    dueDate = advanceOneCycleFromDate(item, dueDate);
  }

  const buildTriggerAt9am = (targetDue: Date) =>
    new Date(
      targetDue.getFullYear(),
      targetDue.getMonth(),
      targetDue.getDate() - item.reminderDaysBefore!,
      9,
      0,
      0,
      0
    ).getTime();

  let triggerMs = buildTriggerAt9am(dueDate);
  let guard = 0;
  while (triggerMs <= nowMs && guard < 12) {
    dueDate = advanceOneCycleFromDate(item, dueDate);
    triggerMs = buildTriggerAt9am(dueDate);
    guard += 1;
  }

  return triggerMs > nowMs ? triggerMs : null;
}

export function logRecurringPaymentAsTransaction(
  db: SqliteExecutor,
  recurringId: number,
  nowMs: number = Date.now()
): LogRecurringResult {
  return db.withTransactionSync(() => {
    const item = getRecurringPaymentById(db, recurringId);
    if (!item) {
      throw new Error("Recurring payment not found.");
    }

    const nextDue = getNextDueDate(item, nowMs);
    const cycleKey = getCycleKeyForDate(item.interval, nextDue);

    const recorded = recordTransaction(db, {
      amountMinor: item.amountMinor,
      currency: item.currency,
      direction: item.direction,
      recipientDisplayName: item.name,
      occurredAt: nowMs,
      categoryIdOverride: item.categoryId ?? undefined,
      source: "manual",
      account: item.account,
      description: item.note,
    });

    const updatedRecurring = markRecurringPaymentLogged(
      db,
      item.id,
      cycleKey,
      nowMs
    );
    if (!updatedRecurring) {
      throw new Error("Failed to update recurring payment log status.");
    }

    return {
      status: recorded.status,
      transaction: recorded.transaction,
      recurring: updatedRecurring,
    };
  });
}

export function processDueAutoLogRecurring(
  db: SqliteExecutor,
  nowMs: number = Date.now()
): AutoLogRecurringResult {
  return db.withTransactionSync(() => {
    const items = listRecurringPayments(db);
    const loggedNames: string[] = [];

    for (const item of items) {
      if (item.isPaused || !item.autoLog) {
        continue;
      }

      const dueDate = getMostRecentDueDateOnOrBefore(item, nowMs);
      if (!dueDate) {
        continue;
      }

      const cycleKey = getCycleKeyForDate(item.interval, dueDate);
      if (item.lastLoggedCycle !== null && cycleKey <= item.lastLoggedCycle) {
        continue;
      }

      const dueAt9am = new Date(
        dueDate.getFullYear(),
        dueDate.getMonth(),
        dueDate.getDate(),
        9,
        0,
        0,
        0
      ).getTime();
      const occurredAt = Math.min(dueAt9am, nowMs);

      recordTransaction(db, {
        amountMinor: item.amountMinor,
        currency: item.currency,
        direction: item.direction,
        recipientDisplayName: item.name,
        occurredAt,
        categoryIdOverride: item.categoryId ?? undefined,
        source: "manual",
        account: item.account,
        description: item.note ?? "Recurring payment",
      });

      markRecurringPaymentLogged(db, item.id, cycleKey, nowMs);
      loggedNames.push(item.name);
    }

    return {
      loggedCount: loggedNames.length,
      loggedNames,
    };
  });
}
