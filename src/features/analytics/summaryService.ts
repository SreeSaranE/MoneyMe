import type { TransactionWithDetails } from "@/data/db/types";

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
  amountMinor: number;
  transactionCount: number;
  percentage: number; // 0-100 rounded to 1 decimal place
}

export interface MonthlySummary {
  month: MonthBucket;
  totalDebitMinor: number;
  totalCreditMinor: number;
  netMinor: number;
  transactionCount: number;
  debitCount: number;
  creditCount: number;
  categoryBreakdown: CategorySpendItem[];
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

export function getMonthBucketFromEpoch(epochMs: number): MonthBucket {
  const date = new Date(epochMs);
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
  const map = new Map<string, MonthBucket>();
  const current = getMonthBucketFromEpoch(nowMs);
  map.set(current.key, current);

  for (const tx of transactions) {
    const bucket = getMonthBucketFromEpoch(tx.occurredAt);
    if (!map.has(bucket.key)) {
      map.set(bucket.key, bucket);
    }
  }

  return Array.from(map.values()).sort((a, b) => {
    if (a.year !== b.year) {
      return b.year - a.year;
    }
    return b.month - a.month;
  });
}

/**
 * Computes spending/income totals and per-category breakdown for a given month.
 */
export function computeMonthlySummary(
  transactions: readonly TransactionWithDetails[],
  target: Pick<MonthBucket, "year" | "month">
): MonthlySummary {
  const bucket = buildMonthBucket(target.year, target.month);

  let totalDebitMinor = 0;
  let totalCreditMinor = 0;
  let debitCount = 0;
  let creditCount = 0;

  const categoryTotals = new Map<
    string,
    {
      categoryId: number | null;
      categoryName: string;
      categoryColor: string;
      amountMinor: number;
      transactionCount: number;
    }
  >();

  for (const tx of transactions) {
    const d = new Date(tx.occurredAt);
    if (d.getFullYear() !== target.year || d.getMonth() !== target.month) {
      continue;
    }

    if (tx.direction === "credit") {
      totalCreditMinor += tx.amountMinor;
      creditCount += 1;
      continue;
    }

    totalDebitMinor += tx.amountMinor;
    debitCount += 1;

    const key = tx.categoryId === null ? "uncategorized" : String(tx.categoryId);
    const existing = categoryTotals.get(key);
    if (existing) {
      existing.amountMinor += tx.amountMinor;
      existing.transactionCount += 1;
    } else {
      categoryTotals.set(key, {
        categoryId: tx.categoryId,
        categoryName: tx.categoryName ?? "Uncategorized",
        categoryColor: tx.categoryColor ?? "#D97706",
        amountMinor: tx.amountMinor,
        transactionCount: 1,
      });
    }
  }

  const categoryBreakdown: CategorySpendItem[] = Array.from(
    categoryTotals.values()
  )
    .sort((a, b) => b.amountMinor - a.amountMinor)
    .map((item) => ({
      ...item,
      percentage:
        totalDebitMinor > 0
          ? Math.round((item.amountMinor / totalDebitMinor) * 1000) / 10
          : 0,
    }));

  return {
    month: bucket,
    totalDebitMinor,
    totalCreditMinor,
    netMinor: totalCreditMinor - totalDebitMinor,
    transactionCount: debitCount + creditCount,
    debitCount,
    creditCount,
    categoryBreakdown,
  };
}
