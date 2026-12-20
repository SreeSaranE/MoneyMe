import type { TransactionWithDetails } from "@/data/db/types";
import { normalizeAccountLabel } from "@/features/onboarding/accountsCatalog";

const MONTHS = [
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

const FULL_MONTHS = [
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

const DAY_INITIALS = ["S", "M", "T", "W", "T", "F", "S"] as const;

export interface MonthBucket {
  year: number;
  month: number; // 0-indexed (0 = Jan, 11 = Dec)
  key: string; // "YYYY-MM"
  label: string; // "Dec 2026"
}

export interface CategorySpendItem {
  categoryId: number | null;
  categoryName: string;
  categoryColor: string;
  categoryIcon: string | null;
  amountMinor: number;
  transactionCount: number;
  percentage: number; // 0-100 rounded to 1 decimal place
}

export interface MonthlySummary {
  month: MonthBucket;
  totalDebitMinor: number;
  totalCreditMinor: number;
  netMinor: number;
  avgDebitMinor: number;
  transactionCount: number;
  debitCount: number;
  creditCount: number;
  categoryBreakdown: CategorySpendItem[];
  incomeCategoryBreakdown: CategorySpendItem[];
}

export interface DailySpendPoint {
  dateKey: string;
  dayLabel: string;
  amountMinor: number;
  isToday: boolean;
}

export interface Last7DaysSummary {
  days: DailySpendPoint[];
  peakMinor: number;
  totalMinor: number;
}

export interface TransactionMonthSection {
  key: string;
  title: string;
  data: TransactionWithDetails[];
}

export interface AccountSummaryItem {
  account: string;
  isOwned: boolean;
  totalDebitMinor: number;
  totalCreditMinor: number;
  transferInMinor: number;
  transferOutMinor: number;
  netMinor: number;
  debitCount: number;
  creditCount: number;
  transferCount: number;
  transactionCount: number;
}

export interface AccountSummarySnapshot {
  items: AccountSummaryItem[];
  totalDebitMinor: number;
  totalCreditMinor: number;
  totalTransferMinor: number;
  netMinor: number;
  transferCount: number;
  transactionCount: number;
}

export function buildMonthBucket(year: number, month: number): MonthBucket {
  const mm = String(month + 1).padStart(2, "0");
  return {
    year,
    month,
    key: `${year}-${mm}`,
    label: `${MONTHS[month]} ${year}`,
  };
}

function toValidDate(epochMs: number): Date {
  if (!Number.isFinite(epochMs)) {
    return new Date();
  }
  const date = new Date(epochMs);
  return Number.isNaN(date.getTime()) ? new Date() : date;
}

export function getMonthBucketFromEpoch(epochMs: number): MonthBucket {
  const date = toValidDate(epochMs);
  return buildMonthBucket(date.getFullYear(), date.getMonth());
}

/**
 * Returns distinct months present in transactions plus the current month,
 * ordered newest first.
 */
export function getAvailableMonths(
  transactions: readonly TransactionWithDetails[],
  nowMs: number = Date.now()
): MonthBucket[] {
  const nowDate = toValidDate(nowMs);
  const nowYear = nowDate.getFullYear();
  const nowMonth = nowDate.getMonth();

  const seen = new Map<number, MonthBucket>();
  seen.set(nowYear * 12 + nowMonth, buildMonthBucket(nowYear, nowMonth));

  for (const tx of transactions) {
    if (!Number.isFinite(tx.occurredAt)) {
      continue;
    }
    const d = new Date(tx.occurredAt);
    if (Number.isNaN(d.getTime())) {
      continue;
    }
    const year = d.getFullYear();
    const month = d.getMonth();
    const numericKey = year * 12 + month;
    if (!seen.has(numericKey)) {
      seen.set(numericKey, buildMonthBucket(year, month));
    }
  }

  return Array.from(seen.entries())
    .sort((a, b) => b[0] - a[0])
    .map((entry) => entry[1]);
}

interface CategoryTotalAccumulator {
  categoryId: number | null;
  categoryName: string;
  categoryColor: string;
  categoryIcon: string | null;
  amountMinor: number;
  transactionCount: number;
}

function accumulateCategoryTotal(
  totals: Map<string, CategoryTotalAccumulator>,
  tx: TransactionWithDetails
): void {
  const key = tx.categoryId === null ? "uncategorized" : String(tx.categoryId);
  const existing = totals.get(key);
  if (existing) {
    existing.amountMinor += tx.amountMinor;
    existing.transactionCount += 1;
    return;
  }

  totals.set(key, {
    categoryId: tx.categoryId,
    categoryName: tx.categoryName ?? "Uncategorized",
    categoryColor: tx.categoryColor ?? "#D97706",
    categoryIcon: tx.categoryIcon ?? null,
    amountMinor: tx.amountMinor,
    transactionCount: 1,
  });
}

function finalizeCategoryBreakdown(
  totals: Map<string, CategoryTotalAccumulator>,
  totalMinor: number
): CategorySpendItem[] {
  return Array.from(totals.values())
    .sort(
      (a, b) =>
        b.amountMinor - a.amountMinor ||
        b.transactionCount - a.transactionCount ||
        a.categoryName.localeCompare(b.categoryName)
    )
    .map((item) => ({
      ...item,
      percentage:
        totalMinor > 0
          ? Math.round((item.amountMinor / totalMinor) * 1000) / 10
          : 0,
    }));
}

export function getMsUntilNextLocalMidnight(nowMs: number = Date.now()): number {
  const now = toValidDate(nowMs);
  const nextMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1
  ).getTime();
  return Math.max(1000, nextMidnight - now.getTime() + 1000);
}

/**
 * Computes spending/income totals and per-category breakdowns for a given month.
 */
export function computeMonthlySummary(
  transactions: readonly TransactionWithDetails[],
  target: Pick<MonthBucket, "year" | "month">,
  options?: { sortedDesc?: boolean }
): MonthlySummary {
  const bucket = buildMonthBucket(target.year, target.month);
  const monthStartMs = new Date(target.year, target.month, 1).getTime();
  const monthEndMs = new Date(target.year, target.month + 1, 1).getTime();

  let totalDebitMinor = 0;
  let totalCreditMinor = 0;
  let debitCount = 0;
  let creditCount = 0;

  const debitCategoryTotals = new Map<string, CategoryTotalAccumulator>();
  const creditCategoryTotals = new Map<string, CategoryTotalAccumulator>();

  for (const tx of transactions) {
    if (!Number.isFinite(tx.occurredAt)) {
      continue;
    }
    if (tx.occurredAt < monthStartMs) {
      if (options?.sortedDesc === true) {
        break;
      }
      continue;
    }
    if (tx.occurredAt >= monthEndMs || tx.direction === "transfer") {
      continue;
    }

    if (tx.direction === "credit") {
      totalCreditMinor += tx.amountMinor;
      creditCount += 1;
      accumulateCategoryTotal(creditCategoryTotals, tx);
      continue;
    }

    totalDebitMinor += tx.amountMinor;
    debitCount += 1;
    accumulateCategoryTotal(debitCategoryTotals, tx);
  }

  const categoryBreakdown = finalizeCategoryBreakdown(
    debitCategoryTotals,
    totalDebitMinor
  );
  const incomeCategoryBreakdown = finalizeCategoryBreakdown(
    creditCategoryTotals,
    totalCreditMinor
  );

  return {
    month: bucket,
    totalDebitMinor,
    totalCreditMinor,
    netMinor: totalCreditMinor - totalDebitMinor,
    avgDebitMinor: debitCount > 0 ? Math.round(totalDebitMinor / debitCount) : 0,
    transactionCount: debitCount + creditCount,
    debitCount,
    creditCount,
    categoryBreakdown,
    incomeCategoryBreakdown,
  };
}

/**
 * Computes daily debit spend for the last 7 local calendar days ending on nowMs.
 */
export function computeLast7DaysSpend(
  transactions: readonly TransactionWithDetails[],
  nowMs: number = Date.now(),
  options?: { sortedDesc?: boolean }
): Last7DaysSummary {
  const anchor = toValidDate(nowMs);
  const anchorYear = anchor.getFullYear();
  const anchorMonth = anchor.getMonth();
  const anchorDate = anchor.getDate();

  const dayStarts: number[] = [];
  const days: DailySpendPoint[] = [];

  for (let offset = -6; offset <= 0; offset += 1) {
    const d = new Date(anchorYear, anchorMonth, anchorDate + offset);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const dayStr = String(d.getDate()).padStart(2, "0");
    dayStarts.push(d.getTime());
    days.push({
      dateKey: `${y}-${m}-${dayStr}`,
      dayLabel: DAY_INITIALS[d.getDay()],
      amountMinor: 0,
      isToday: offset === 0,
    });
  }

  const windowStartMs = dayStarts[0];
  const windowEndMs = new Date(
    anchorYear,
    anchorMonth,
    anchorDate + 1
  ).getTime();

  for (const tx of transactions) {
    if (!Number.isFinite(tx.occurredAt)) {
      continue;
    }
    if (tx.occurredAt < windowStartMs) {
      if (options?.sortedDesc === true) {
        break;
      }
      continue;
    }
    if (tx.direction !== "debit" || tx.occurredAt >= windowEndMs) {
      continue;
    }

    for (let i = 6; i >= 0; i -= 1) {
      if (tx.occurredAt >= dayStarts[i]) {
        days[i].amountMinor += tx.amountMinor;
        break;
      }
    }
  }

  let peakMinor = 0;
  let totalMinor = 0;
  for (const day of days) {
    if (day.amountMinor > peakMinor) {
      peakMinor = day.amountMinor;
    }
    totalMinor += day.amountMinor;
  }

  return { days, peakMinor, totalMinor };
}

/**
 * Groups transactions into newest-first month sections ("December 2026")
 * while preserving the input order within each month.
 */
export function groupTransactionsByMonth(
  transactions: readonly TransactionWithDetails[]
): TransactionMonthSection[] {
  const sectionsByKey = new Map<number, TransactionMonthSection>();

  for (const tx of transactions) {
    if (!Number.isFinite(tx.occurredAt)) {
      continue;
    }
    const d = new Date(tx.occurredAt);
    if (Number.isNaN(d.getTime())) {
      continue;
    }
    const year = d.getFullYear();
    const month = d.getMonth();
    const numericKey = year * 12 + month;

    let section = sectionsByKey.get(numericKey);
    if (!section) {
      section = {
        key: `${year}-${String(month + 1).padStart(2, "0")}`,
        title: `${FULL_MONTHS[month]} ${year}`,
        data: [],
      };
      sectionsByKey.set(numericKey, section);
    }
    section.data.push(tx);
  }

  return Array.from(sectionsByKey.entries())
    .sort((a, b) => b[0] - a[0])
    .map((entry) => entry[1]);
}

interface AccountSummaryAccumulator {
  account: string;
  isOwned: boolean;
  totalDebitMinor: number;
  totalCreditMinor: number;
  transferInMinor: number;
  transferOutMinor: number;
  debitCount: number;
  creditCount: number;
  transferCount: number;
}

function resolveAccountLabel(raw: string): string {
  return normalizeAccountLabel(raw) || "GPay";
}

function ensureAccountBucket(
  buckets: Map<string, AccountSummaryAccumulator>,
  rawLabel: string,
  isOwned: boolean
): AccountSummaryAccumulator {
  const accountLabel = resolveAccountLabel(rawLabel);
  const key = accountLabel.toLowerCase();
  let bucket = buckets.get(key);
  if (!bucket) {
    bucket = {
      account: accountLabel,
      isOwned,
      totalDebitMinor: 0,
      totalCreditMinor: 0,
      transferInMinor: 0,
      transferOutMinor: 0,
      debitCount: 0,
      creditCount: 0,
      transferCount: 0,
    };
    buckets.set(key, bucket);
  }
  return bucket;
}

/**
 * Case-insensitive, whitespace-normalized match between a transaction account
 * (or transfer destination account) and an active filter account label.
 */
export function matchesAccountFilter(
  txAccount: string,
  filterAccount: string,
  txToAccount?: string | null
): boolean {
  const normalizedFilter = normalizeAccountLabel(filterAccount);
  if (!normalizedFilter) {
    return false;
  }
  const filterLower = normalizedFilter.toLowerCase();
  if (resolveAccountLabel(txAccount).toLowerCase() === filterLower) {
    return true;
  }
  if (txToAccount) {
    const normalizedTo = normalizeAccountLabel(txToAccount);
    if (normalizedTo && normalizedTo.toLowerCase() === filterLower) {
      return true;
    }
  }
  return false;
}

/**
 * Aggregates debit/credit/transfer totals and counts per account, optionally
 * scoped to a single calendar month. Preserves `ownedAccounts` order even with
 * zero activity and appends any historical non-owned accounts found in the period.
 */
export function computeAccountSummaries(
  transactions: readonly TransactionWithDetails[],
  ownedAccounts: readonly string[],
  targetMonth: Pick<MonthBucket, "year" | "month"> | null = null
): AccountSummarySnapshot {
  const buckets = new Map<string, AccountSummaryAccumulator>();

  for (const rawAccount of ownedAccounts) {
    const normalized = normalizeAccountLabel(rawAccount);
    if (!normalized) {
      continue;
    }
    ensureAccountBucket(buckets, normalized, true);
  }

  const monthStartMs =
    targetMonth !== null
      ? new Date(targetMonth.year, targetMonth.month, 1).getTime()
      : 0;
  const monthEndMs =
    targetMonth !== null
      ? new Date(targetMonth.year, targetMonth.month + 1, 1).getTime()
      : 0;

  let uniqueTransferCount = 0;
  let totalTransferMinor = 0;
  let uniqueCashflowCount = 0;

  for (const tx of transactions) {
    if (!Number.isFinite(tx.occurredAt)) {
      continue;
    }
    const occurredDate = new Date(tx.occurredAt);
    if (Number.isNaN(occurredDate.getTime())) {
      continue;
    }
    if (
      targetMonth !== null &&
      (tx.occurredAt < monthStartMs || tx.occurredAt >= monthEndMs)
    ) {
      continue;
    }

    if (tx.direction === "transfer") {
      const fromBucket = ensureAccountBucket(buckets, tx.account, false);
      fromBucket.transferOutMinor += tx.amountMinor;
      fromBucket.transferCount += 1;

      const normalizedTo = tx.toAccount
        ? normalizeAccountLabel(tx.toAccount)
        : "";
      if (normalizedTo) {
        const toBucket = ensureAccountBucket(buckets, normalizedTo, false);
        toBucket.transferInMinor += tx.amountMinor;
        toBucket.transferCount += 1;
      }

      totalTransferMinor += tx.amountMinor;
      uniqueTransferCount += 1;
      continue;
    }

    const bucket = ensureAccountBucket(buckets, tx.account, false);
    if (tx.direction === "credit") {
      bucket.totalCreditMinor += tx.amountMinor;
      bucket.creditCount += 1;
    } else {
      bucket.totalDebitMinor += tx.amountMinor;
      bucket.debitCount += 1;
    }
    uniqueCashflowCount += 1;
  }

  const items: AccountSummaryItem[] = [];
  let totalDebitMinor = 0;
  let totalCreditMinor = 0;

  for (const bucket of buckets.values()) {
    const itemTransactionCount =
      bucket.debitCount + bucket.creditCount + bucket.transferCount;
    const netMinor =
      bucket.totalCreditMinor -
      bucket.totalDebitMinor +
      bucket.transferInMinor -
      bucket.transferOutMinor;
    items.push({
      account: bucket.account,
      isOwned: bucket.isOwned,
      totalDebitMinor: bucket.totalDebitMinor,
      totalCreditMinor: bucket.totalCreditMinor,
      transferInMinor: bucket.transferInMinor,
      transferOutMinor: bucket.transferOutMinor,
      netMinor,
      debitCount: bucket.debitCount,
      creditCount: bucket.creditCount,
      transferCount: bucket.transferCount,
      transactionCount: itemTransactionCount,
    });
    totalDebitMinor += bucket.totalDebitMinor;
    totalCreditMinor += bucket.totalCreditMinor;
  }

  return {
    items,
    totalDebitMinor,
    totalCreditMinor,
    totalTransferMinor,
    netMinor: totalCreditMinor - totalDebitMinor,
    transferCount: uniqueTransferCount,
    transactionCount: uniqueCashflowCount + uniqueTransferCount,
  };
}
