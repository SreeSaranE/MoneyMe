import type { TransactionDirection } from "@/features/parser/types";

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

export type ThemePreference = "system" | "light" | "dark";

export const TRANSACTION_ACCOUNTS = [
  "GPay",
  "UPI Lite",
  "PhonePe",
  "Cash",
  "HDFC Bank",
  "Card",
] as const;

export type TransactionAccount = (typeof TRANSACTION_ACCOUNTS)[number];

export interface AppSettings {
  themeMode: ThemePreference;
  displayName: string;
}

export interface CategoryRecord {
  id: number;
  name: string;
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
  recipientId: number;
  categoryId: number | null;
  occurredAt: number;
  fingerprint: string;
  rawShareTitle: string | null;
  source: TransactionSource;
  account: string;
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
