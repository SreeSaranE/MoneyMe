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
    avgDebitMinor: debitCount > 0 ? Math.round(totalDebitMinor / debitCount) : 0,
    transactionCount: debitCount + creditCount,
    debitCount,
    creditCount,
    categoryBreakdown,
  };
}

function toLocalDateKey(epochMs: number): string {
  const date = new Date(epochMs);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Computes daily debit spend for the last 7 local calendar days ending on nowMs.
 */
export function computeLast7DaysSpend(
  transactions: readonly TransactionWithDetails[],
  nowMs: number = Date.now()
): Last7DaysSummary {
  const anchor = new Date(nowMs);
  anchor.setHours(0, 0, 0, 0);

  const dailyTotals = new Map<string, number>();
  for (const tx of transactions) {
    if (tx.direction !== "debit") {
      continue;
    }
    const key = toLocalDateKey(tx.occurredAt);
    dailyTotals.set(key, (dailyTotals.get(key) ?? 0) + tx.amountMinor);
  }

  const days: DailySpendPoint[] = [];
  let peakMinor = 0;
  let totalMinor = 0;

  for (let offset = -6; offset <= 0; offset += 1) {
    const d = new Date(
      anchor.getFullYear(),
      anchor.getMonth(),
      anchor.getDate() + offset
    );
    const key = toLocalDateKey(d.getTime());
    const amountMinor = dailyTotals.get(key) ?? 0;
    if (amountMinor > peakMinor) {
      peakMinor = amountMinor;
    }
    totalMinor += amountMinor;
    days.push({
      dateKey: key,
      dayLabel: DAY_INITIALS[d.getDay()],
      amountMinor,
      isToday: offset === 0,
    });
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
  const sectionsByKey = new Map<
    string,
    { year: number; month: number; section: TransactionMonthSection }
  >();

  for (const tx of transactions) {
    const d = new Date(tx.occurredAt);
    const year = d.getFullYear();
    const month = d.getMonth();
    const key = `${year}-${String(month + 1).padStart(2, "0")}`;

    let entry = sectionsByKey.get(key);
    if (!entry) {
      entry = {
        year,
        month,
        section: {
          key,
          title: `${FULL_MONTHS[month]} ${year}`,
          data: [],
        },
      };
      sectionsByKey.set(key, entry);
    }
    entry.section.data.push(tx);
  }

  return Array.from(sectionsByKey.values())
    .sort((a, b) => {
      if (a.year !== b.year) {
        return b.year - a.year;
      }
      return b.month - a.month;
    })
    .map((entry) => entry.section);
}
