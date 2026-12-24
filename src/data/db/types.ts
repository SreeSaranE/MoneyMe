import type {
  CashflowDirection,
  TransactionDirection,
} from "@/features/parser/types";

export type SqliteBindValue = string | number | null | Uint8Array;

export interface SqliteRunResult {
  changes: number;
  lastInsertRowId: number;
}

/**
 * Minimal synchronous SQLite interface implemented by both expo-sqlite in the
 * mobile app and node:sqlite in unit tests.
 */
export interface SqliteExecutor {
  execSync(source: string): void;
  runSync(
    source: string,
    params?: readonly SqliteBindValue[]
  ): SqliteRunResult;
  getFirstSync<T>(
    source: string,
    params?: readonly SqliteBindValue[]
  ): T | null;
  getAllSync<T>(source: string, params?: readonly SqliteBindValue[]): T[];
  withTransactionSync<T>(fn: () => T): T;
}

export type TransactionSource = "gpay_share" | "manual";

export const TRANSACTION_ACCOUNTS = [
  "GPay",
  "UPI Lite",
  "PhonePe",
  "Cash",
  "HDFC Bank",
  "Card",
] as const;

export interface CategoryRecord {
  id: number;
  name: string;
  direction: CashflowDirection;
  color: string | null;
  icon: string | null;
  isDefault: boolean;
  createdAt: number;
}

export interface RecipientRecord {
  id: number;
  normalizedName: string;
  displayName: string;
  categoryId: number | null;
  creditCategoryId: number | null;
  lastSeenAt: number;
}

export interface TransactionProduct {
  name: string;
  amount: string;
}

export interface TransactionRecord {
  id: number;
  amountMinor: number;
  currency: string;
  direction: TransactionDirection;
  recipientId: number | null;
  categoryId: number | null;
  occurredAt: number;
  fingerprint: string;
  rawShareTitle: string | null;
  source: TransactionSource;
  account: string;
  toAccount: string | null;
  description: string | null;
  products: TransactionProduct[];
  createdAt: number;
}

export interface TransactionWithDetails extends TransactionRecord {
  recipientDisplayName: string;
  recipientNormalizedName: string;
  categoryName: string | null;
  categoryColor: string | null;
  categoryIcon: string | null;
}

export type RecurringInterval = "daily" | "weekly" | "monthly" | "yearly";
export type RecurringReminderDays = 0 | 1 | 3 | null;

export interface RecurringPaymentRecord {
  id: number;
  name: string;
  normalizedName: string;
  amountMinor: number;
  currency: string;
  direction: CashflowDirection;
  interval: RecurringInterval;
  dayOfMonth: number | null;
  dayOfWeek: number | null;
  monthOfYear: number | null;
  startDate: number;
  account: string;
  categoryId: number | null;
  note: string | null;
  autoLog: boolean;
  reminderDaysBefore: RecurringReminderDays;
  isPaused: boolean;
  lastLoggedCycle: string | null;
  lastLoggedAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface RecurringPaymentWithDetails extends RecurringPaymentRecord {
  categoryName: string | null;
  categoryColor: string | null;
  categoryIcon: string | null;
}
