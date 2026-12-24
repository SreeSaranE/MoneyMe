import type {
  RecurringInterval,
  RecurringPaymentWithDetails,
  RecurringReminderDays,
  SqliteExecutor,
} from "@/data/db/types";
import { getCategoryById } from "@/data/repositories/categoryRepository";
import { normalizeAccountLabel } from "@/features/onboarding/accountsCatalog";
import {
  cleanRecipientDisplayName,
  isValidTimestampMs,
  normalizeRecipientName,
} from "@/features/parser/normalizer";
import type { CashflowDirection } from "@/features/parser/types";

export interface CreateRecurringPaymentInput {
  name: string;
  amountMinor: number;
  currency?: string;
  direction: CashflowDirection;
  interval: RecurringInterval;
  dayOfMonth?: number | null;
  dayOfWeek?: number | null;
  monthOfYear?: number | null;
  startDate: number;
  account?: string;
  categoryId?: number | null;
  note?: string | null;
  autoLog?: boolean;
  reminderDaysBefore?: RecurringReminderDays;
  isPaused?: boolean;
}

export interface UpdateRecurringPaymentInput {
  name?: string;
  amountMinor?: number;
  currency?: string;
  direction?: CashflowDirection;
  interval?: RecurringInterval;
  dayOfMonth?: number | null;
  dayOfWeek?: number | null;
  monthOfYear?: number | null;
  startDate?: number;
  account?: string;
  categoryId?: number | null;
  note?: string | null;
  autoLog?: boolean;
  reminderDaysBefore?: RecurringReminderDays;
  isPaused?: boolean;
}

interface RawRecurringPaymentRow {
  id: number;
  name: string;
  normalized_name: string;
  amount_minor: number;
  currency: string;
  direction: CashflowDirection;
  interval: RecurringInterval;
  day_of_month: number | null;
  day_of_week: number | null;
  month_of_year: number | null;
  start_date: number;
  account: string;
  category_id: number | null;
  note: string | null;
  auto_log: number;
  reminder_days_before: number | null;
  is_paused: number;
  last_logged_cycle: string | null;
  last_logged_at: number | null;
  created_at: number;
  updated_at: number;
  category_name: string | null;
  category_color: string | null;
  category_icon: string | null;
}

const VALID_INTERVALS = new Set<RecurringInterval>([
  "daily",
  "weekly",
  "monthly",
  "yearly",
]);

function normalizeLocalStartOfDayMs(ms: number): number {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

function normalizeReminderDays(
  value: number | null | undefined
): RecurringReminderDays {
  if (value === undefined || value === null) {
    return null;
  }
  if (value === 0 || value === 1 || value === 3) {
    return value;
  }
  throw new Error(
    `Invalid reminderDaysBefore: ${String(value)}. Expected null, 0, 1, or 3.`
  );
}

function normalizeNote(raw: string | null | undefined): string | null {
  if (raw === undefined || raw === null) {
    return null;
  }
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function validateScheduleFields(params: {
  interval: RecurringInterval;
  dayOfMonth: number | null;
  dayOfWeek: number | null;
  monthOfYear: number | null;
}): {
  dayOfMonth: number | null;
  dayOfWeek: number | null;
  monthOfYear: number | null;
} {
  if (!VALID_INTERVALS.has(params.interval)) {
    throw new Error(`Invalid recurring interval: ${String(params.interval)}`);
  }

  if (params.interval === "daily") {
    return { dayOfMonth: null, dayOfWeek: null, monthOfYear: null };
  }

  if (params.interval === "weekly") {
    const dow = params.dayOfWeek;
    if (dow === null || !Number.isInteger(dow) || dow < 0 || dow > 6) {
      throw new Error("Weekly recurring payment requires a valid day of week.");
    }
    return { dayOfMonth: null, dayOfWeek: dow, monthOfYear: null };
  }

  if (params.interval === "monthly") {
    const dom = params.dayOfMonth;
    if (dom === null || !Number.isInteger(dom) || dom < 1 || dom > 31) {
      throw new Error(
        "Monthly recurring payment requires a day of month between 1 and 31."
      );
    }
    return { dayOfMonth: dom, dayOfWeek: null, monthOfYear: null };
  }

  // yearly
  const moy = params.monthOfYear;
  const dom = params.dayOfMonth;
  if (moy === null || !Number.isInteger(moy) || moy < 0 || moy > 11) {
    throw new Error(
      "Yearly recurring payment requires a month between January and December."
    );
  }
  if (dom === null || !Number.isInteger(dom) || dom < 1 || dom > 31) {
    throw new Error(
      "Yearly recurring payment requires a day between 1 and 31."
    );
  }
  return { dayOfMonth: dom, dayOfWeek: null, monthOfYear: moy };
}

function validateCategoryForDirection(
  db: SqliteExecutor,
  categoryId: number | null,
  direction: CashflowDirection
): void {
  if (categoryId === null) {
    return;
  }
  const category = getCategoryById(db, categoryId);
  if (!category) {
    throw new Error(`Category ${categoryId} not found.`);
  }
  if (category.direction !== direction) {
    throw new Error(
      `Category "${category.name}" is for ${category.direction} transactions, not ${direction}.`
    );
  }
}

function mapRow(row: RawRecurringPaymentRow): RecurringPaymentWithDetails {
  const reminder =
    row.reminder_days_before === 0 ||
    row.reminder_days_before === 1 ||
    row.reminder_days_before === 3
      ? row.reminder_days_before
      : null;

  return {
    id: row.id,
    name: row.name,
    normalizedName: row.normalized_name,
    amountMinor: row.amount_minor,
    currency: row.currency,
    direction: row.direction,
    interval: row.interval,
    dayOfMonth: row.day_of_month,
    dayOfWeek: row.day_of_week,
    monthOfYear: row.month_of_year,
    startDate: row.start_date,
    account: row.account,
    categoryId: row.category_id,
    note: row.note,
    autoLog: row.auto_log === 1,
    reminderDaysBefore: reminder,
    isPaused: row.is_paused === 1,
    lastLoggedCycle: row.last_logged_cycle,
    lastLoggedAt: row.last_logged_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    categoryName: row.category_name,
    categoryColor: row.category_color,
    categoryIcon: row.category_icon,
  };
}

const SELECT_WITH_DETAILS = `
  SELECT
    rp.id,
    rp.name,
    rp.normalized_name,
    rp.amount_minor,
    rp.currency,
    rp.direction,
    rp.interval,
    rp.day_of_month,
    rp.day_of_week,
    rp.month_of_year,
    rp.start_date,
    rp.account,
    rp.category_id,
    rp.note,
    rp.auto_log,
    rp.reminder_days_before,
    rp.is_paused,
    rp.last_logged_cycle,
    rp.last_logged_at,
    rp.created_at,
    rp.updated_at,
    c.name AS category_name,
    c.color AS category_color,
    c.icon AS category_icon
  FROM recurring_payments rp
  LEFT JOIN categories c ON c.id = rp.category_id
`;

export function listRecurringPayments(
  db: SqliteExecutor
): RecurringPaymentWithDetails[] {
  const rows = db.getAllSync<RawRecurringPaymentRow>(
    `${SELECT_WITH_DETAILS}
     ORDER BY rp.is_paused ASC, rp.created_at DESC, rp.id DESC`
  );
  return rows.map(mapRow);
}

export function getRecurringPaymentById(
  db: SqliteExecutor,
  id: number
): RecurringPaymentWithDetails | null {
  const row = db.getFirstSync<RawRecurringPaymentRow>(
    `${SELECT_WITH_DETAILS} WHERE rp.id = ?`,
    [id]
  );
  return row ? mapRow(row) : null;
}

export function createRecurringPayment(
  db: SqliteExecutor,
  input: CreateRecurringPaymentInput,
  nowMs: number = Date.now()
): RecurringPaymentWithDetails {
  const cleanedName = cleanRecipientDisplayName(input.name);
  const normalizedName = normalizeRecipientName(cleanedName);
  if (!cleanedName || !normalizedName) {
    throw new Error("Enter a payment name.");
  }

  if (!Number.isSafeInteger(input.amountMinor) || input.amountMinor <= 0) {
    throw new Error("Enter a positive amount.");
  }

  if (input.direction !== "debit" && input.direction !== "credit") {
    throw new Error(`Invalid direction: ${String(input.direction)}`);
  }

  if (!isValidTimestampMs(input.startDate)) {
    throw new Error("Invalid start date.");
  }

  const schedule = validateScheduleFields({
    interval: input.interval,
    dayOfMonth: input.dayOfMonth ?? null,
    dayOfWeek: input.dayOfWeek ?? null,
    monthOfYear: input.monthOfYear ?? null,
  });

  const categoryId = input.categoryId ?? null;
  validateCategoryForDirection(db, categoryId, input.direction);

  const account = normalizeAccountLabel(input.account ?? "GPay") || "GPay";
  const currency = (input.currency?.trim() || "INR").toUpperCase();
  const note = normalizeNote(input.note);
  const reminderDaysBefore = normalizeReminderDays(input.reminderDaysBefore);
  const startDate = normalizeLocalStartOfDayMs(input.startDate);
  const autoLog = input.autoLog ? 1 : 0;
  const isPaused = input.isPaused ? 1 : 0;

  const result = db.runSync(
    `INSERT INTO recurring_payments (
       name,
       normalized_name,
       amount_minor,
       currency,
       direction,
       interval,
       day_of_month,
       day_of_week,
       month_of_year,
       start_date,
       account,
       category_id,
       note,
       auto_log,
       reminder_days_before,
       is_paused,
       last_logged_cycle,
       last_logged_at,
       created_at,
       updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?)`,
    [
      cleanedName,
      normalizedName,
      input.amountMinor,
      currency,
      input.direction,
      input.interval,
      schedule.dayOfMonth,
      schedule.dayOfWeek,
      schedule.monthOfYear,
      startDate,
      account,
      categoryId,
      note,
      autoLog,
      reminderDaysBefore,
      isPaused,
      nowMs,
      nowMs,
    ]
  );

  const created = getRecurringPaymentById(db, result.lastInsertRowId);
  if (!created) {
    throw new Error("Failed to read back created recurring payment.");
  }
  return created;
}

export function updateRecurringPayment(
  db: SqliteExecutor,
  id: number,
  patch: UpdateRecurringPaymentInput,
  nowMs: number = Date.now()
): RecurringPaymentWithDetails | null {
  const existing = getRecurringPaymentById(db, id);
  if (!existing) {
    return null;
  }

  const nextName =
    patch.name !== undefined
      ? cleanRecipientDisplayName(patch.name)
      : existing.name;
  const nextNormalizedName = normalizeRecipientName(nextName);
  if (!nextName || !nextNormalizedName) {
    throw new Error("Enter a payment name.");
  }

  const nextAmountMinor =
    patch.amountMinor !== undefined ? patch.amountMinor : existing.amountMinor;
  if (!Number.isSafeInteger(nextAmountMinor) || nextAmountMinor <= 0) {
    throw new Error("Enter a positive amount.");
  }

  const nextDirection =
    patch.direction !== undefined ? patch.direction : existing.direction;
  if (nextDirection !== "debit" && nextDirection !== "credit") {
    throw new Error(`Invalid direction: ${String(nextDirection)}`);
  }

  const nextInterval =
    patch.interval !== undefined ? patch.interval : existing.interval;

  const schedule = validateScheduleFields({
    interval: nextInterval,
    dayOfMonth:
      patch.dayOfMonth !== undefined ? patch.dayOfMonth : existing.dayOfMonth,
    dayOfWeek:
      patch.dayOfWeek !== undefined ? patch.dayOfWeek : existing.dayOfWeek,
    monthOfYear:
      patch.monthOfYear !== undefined
        ? patch.monthOfYear
        : existing.monthOfYear,
  });

  const nextStartDateRaw =
    patch.startDate !== undefined ? patch.startDate : existing.startDate;
  if (!isValidTimestampMs(nextStartDateRaw)) {
    throw new Error("Invalid start date.");
  }
  const nextStartDate = normalizeLocalStartOfDayMs(nextStartDateRaw);

  const nextCategoryId =
    patch.categoryId !== undefined ? patch.categoryId : existing.categoryId;
  validateCategoryForDirection(db, nextCategoryId, nextDirection);

  const nextAccount =
    patch.account !== undefined
      ? normalizeAccountLabel(patch.account) || "GPay"
      : existing.account;
  const nextCurrency =
    patch.currency !== undefined
      ? (patch.currency.trim() || "INR").toUpperCase()
      : existing.currency;
  const nextNote =
    patch.note !== undefined ? normalizeNote(patch.note) : existing.note;
  const nextAutoLog =
    patch.autoLog !== undefined ? patch.autoLog : existing.autoLog;
  const nextReminder =
    patch.reminderDaysBefore !== undefined
      ? normalizeReminderDays(patch.reminderDaysBefore)
      : existing.reminderDaysBefore;
  const nextPaused =
    patch.isPaused !== undefined ? patch.isPaused : existing.isPaused;

  db.runSync(
    `UPDATE recurring_payments
     SET
       name = ?,
       normalized_name = ?,
       amount_minor = ?,
       currency = ?,
       direction = ?,
       interval = ?,
       day_of_month = ?,
       day_of_week = ?,
       month_of_year = ?,
       start_date = ?,
       account = ?,
       category_id = ?,
       note = ?,
       auto_log = ?,
       reminder_days_before = ?,
       is_paused = ?,
       updated_at = ?
     WHERE id = ?`,
    [
      nextName,
      nextNormalizedName,
      nextAmountMinor,
      nextCurrency,
      nextDirection,
      nextInterval,
      schedule.dayOfMonth,
      schedule.dayOfWeek,
      schedule.monthOfYear,
      nextStartDate,
      nextAccount,
      nextCategoryId,
      nextNote,
      nextAutoLog ? 1 : 0,
      nextReminder,
      nextPaused ? 1 : 0,
      nowMs,
      id,
    ]
  );

  return getRecurringPaymentById(db, id);
}

export function setRecurringPaymentPaused(
  db: SqliteExecutor,
  id: number,
  isPaused: boolean,
  nowMs: number = Date.now()
): RecurringPaymentWithDetails | null {
  const result = db.runSync(
    `UPDATE recurring_payments
     SET is_paused = ?, updated_at = ?
     WHERE id = ?`,
    [isPaused ? 1 : 0, nowMs, id]
  );
  if (result.changes === 0) {
    return null;
  }
  return getRecurringPaymentById(db, id);
}

export function markRecurringPaymentLogged(
  db: SqliteExecutor,
  id: number,
  cycleKey: string,
  loggedAtMs: number
): RecurringPaymentWithDetails | null {
  const result = db.runSync(
    `UPDATE recurring_payments
     SET last_logged_cycle = ?, last_logged_at = ?, updated_at = ?
     WHERE id = ?`,
    [cycleKey, loggedAtMs, loggedAtMs, id]
  );
  if (result.changes === 0) {
    return null;
  }
  return getRecurringPaymentById(db, id);
}

export function deleteRecurringPayment(db: SqliteExecutor, id: number): boolean {
  const result = db.runSync("DELETE FROM recurring_payments WHERE id = ?", [id]);
  return result.changes > 0;
}
