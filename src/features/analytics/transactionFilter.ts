import type { TransactionWithDetails } from "@/data/db/types";
import {
  buildMonthBucket,
  matchesAccountFilter,
} from "@/features/analytics/summaryService";
import { normalizeAccountLabel } from "@/features/onboarding/accountsCatalog";
import { formatMinorCurrency } from "@/utils/formatters";

export type DirectionFilter = "all" | "debit" | "credit" | "transfer";

export type CategoryFilter =
  | { kind: "id"; categoryId: number }
  | { kind: "uncategorized" };

export interface TransactionFilterCriteria {
  account: string | null;
  category: CategoryFilter | null;
  month: string | null;
  date: string | null;
  direction: DirectionFilter;
  query: string;
}

export interface FilteredTransactionsSummary {
  count: number;
  totalDebitMinor: number;
  totalCreditMinor: number;
  totalTransferMinor: number;
  netMinor: number;
}

export interface FilteredSummaryHeadline {
  countLabel: string;
  valueLabel: string;
  tone: "success" | "danger" | "accent" | "neutral";
}

const POSITIVE_INT_REGEX = /^[1-9]\d*$/;
const MONTH_KEY_REGEX = /^(\d{4})-(\d{2})$/;
const DATE_KEY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

export function firstRouteParam(
  param: string | string[] | undefined
): string | null {
  const raw = Array.isArray(param) ? param[0] : param;
  if (typeof raw !== "string") {
    return null;
  }
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function parseAccountParam(
  param: string | string[] | undefined
): string | null {
  const raw = firstRouteParam(param);
  if (!raw) {
    return null;
  }
  const normalized = normalizeAccountLabel(raw);
  return normalized || null;
}

export function parseDirectionParam(
  param: string | string[] | undefined
): DirectionFilter {
  const raw = firstRouteParam(param);
  if (raw === "debit" || raw === "credit" || raw === "transfer") {
    return raw;
  }
  return "all";
}

export function parseCategoryParam(
  param: string | string[] | undefined
): CategoryFilter | null {
  const raw = firstRouteParam(param);
  if (!raw) {
    return null;
  }
  if (raw === "uncategorized") {
    return { kind: "uncategorized" };
  }
  if (POSITIVE_INT_REGEX.test(raw)) {
    const parsed = Number(raw);
    if (Number.isSafeInteger(parsed) && parsed > 0) {
      return { kind: "id", categoryId: parsed };
    }
  }
  return null;
}

export function parseMonthParam(
  param: string | string[] | undefined
): string | null {
  const raw = firstRouteParam(param);
  if (!raw) {
    return null;
  }
  const match = MONTH_KEY_REGEX.exec(raw);
  if (!match) {
    return null;
  }
  const month = Number(match[2]);
  if (month < 1 || month > 12) {
    return null;
  }
  return raw;
}

export function parseDateParam(
  param: string | string[] | undefined
): string | null {
  const raw = firstRouteParam(param);
  if (!raw) {
    return null;
  }
  const match = DATE_KEY_REGEX.exec(raw);
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const probe = new Date(year, month - 1, day);
  if (
    probe.getFullYear() !== year ||
    probe.getMonth() !== month - 1 ||
    probe.getDate() !== day
  ) {
    return null;
  }
  return raw;
}

export function formatMonthKeyLabel(monthKey: string): string {
  const match = MONTH_KEY_REGEX.exec(monthKey);
  if (!match) {
    return monthKey;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) {
    return monthKey;
  }
  return buildMonthBucket(year, month - 1).label;
}

function getMonthBounds(
  monthKey: string | null
): { startMs: number; endMs: number } | null {
  if (!monthKey) {
    return null;
  }
  const match = MONTH_KEY_REGEX.exec(monthKey);
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) {
    return null;
  }
  return {
    startMs: new Date(year, month - 1, 1).getTime(),
    endMs: new Date(year, month, 1).getTime(),
  };
}

function getDateBounds(
  dateKey: string | null
): { startMs: number; endMs: number } | null {
  if (!dateKey) {
    return null;
  }
  const valid = parseDateParam(dateKey);
  if (!valid) {
    return null;
  }
  const match = DATE_KEY_REGEX.exec(valid);
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return {
    startMs: new Date(year, month - 1, day).getTime(),
    endMs: new Date(year, month - 1, day + 1).getTime(),
  };
}

export function filterTransactions(
  transactions: readonly TransactionWithDetails[],
  criteria: TransactionFilterCriteria
): TransactionWithDetails[] {
  const monthBounds = getMonthBounds(criteria.month);
  const dateBounds = getDateBounds(criteria.date);
  const query = criteria.query.trim().toLowerCase();

  return transactions.filter((tx) => {
    if (
      criteria.account &&
      !matchesAccountFilter(tx.account, criteria.account, tx.toAccount)
    ) {
      return false;
    }

    if (criteria.direction !== "all" && tx.direction !== criteria.direction) {
      return false;
    }

    if (criteria.category !== null) {
      if (criteria.category.kind === "uncategorized") {
        if (tx.categoryId !== null || tx.direction === "transfer") {
          return false;
        }
      } else if (tx.categoryId !== criteria.category.categoryId) {
        return false;
      }
    }

    if (monthBounds !== null) {
      if (
        !Number.isFinite(tx.occurredAt) ||
        tx.occurredAt < monthBounds.startMs ||
        tx.occurredAt >= monthBounds.endMs
      ) {
        return false;
      }
    }

    if (dateBounds !== null) {
      if (
        !Number.isFinite(tx.occurredAt) ||
        tx.occurredAt < dateBounds.startMs ||
        tx.occurredAt >= dateBounds.endMs
      ) {
        return false;
      }
    }

    if (!query) {
      return true;
    }

    const cat = (
      tx.direction === "transfer"
        ? "Self Transfer"
        : (tx.categoryName ?? "Uncategorized")
    ).toLowerCase();
    const recipient = tx.recipientDisplayName.toLowerCase();
    const account = tx.account.toLowerCase();
    const toAccount = (tx.toAccount ?? "").toLowerCase();
    const desc = (tx.description ?? "").toLowerCase();
    const hasMatchingProduct = tx.products.some((p) =>
      p.name.toLowerCase().includes(query)
    );

    return (
      recipient.includes(query) ||
      cat.includes(query) ||
      account.includes(query) ||
      toAccount.includes(query) ||
      desc.includes(query) ||
      hasMatchingProduct
    );
  });
}

export function computeFilteredTransactionsSummary(
  transactions: readonly TransactionWithDetails[]
): FilteredTransactionsSummary {
  let totalDebitMinor = 0;
  let totalCreditMinor = 0;
  let totalTransferMinor = 0;

  for (const tx of transactions) {
    if (tx.direction === "transfer") {
      totalTransferMinor += tx.amountMinor;
    } else if (tx.direction === "credit") {
      totalCreditMinor += tx.amountMinor;
    } else {
      totalDebitMinor += tx.amountMinor;
    }
  }

  return {
    count: transactions.length,
    totalDebitMinor,
    totalCreditMinor,
    totalTransferMinor,
    netMinor: totalCreditMinor - totalDebitMinor,
  };
}

export function formatFilteredSummaryHeadline(
  summary: FilteredTransactionsSummary,
  directionFilter: DirectionFilter
): FilteredSummaryHeadline {
  const onlyTransfers =
    summary.count > 0 &&
    summary.totalTransferMinor > 0 &&
    summary.totalDebitMinor === 0 &&
    summary.totalCreditMinor === 0;
  const onlyDebits =
    summary.count > 0 &&
    summary.totalDebitMinor > 0 &&
    summary.totalCreditMinor === 0 &&
    summary.totalTransferMinor === 0;
  const onlyCredits =
    summary.count > 0 &&
    summary.totalCreditMinor > 0 &&
    summary.totalDebitMinor === 0 &&
    summary.totalTransferMinor === 0;

  const isTransferLabel =
    directionFilter === "transfer" ||
    (directionFilter === "all" && onlyTransfers);
  const noun = isTransferLabel
    ? summary.count === 1
      ? "transfer"
      : "transfers"
    : summary.count === 1
      ? "entry"
      : "entries";
  const countLabel = `${summary.count} ${noun}`;

  if (
    directionFilter === "debit" ||
    (directionFilter === "all" && onlyDebits)
  ) {
    return {
      countLabel,
      valueLabel: `-${formatMinorCurrency(summary.totalDebitMinor)}`,
      tone: summary.totalDebitMinor > 0 ? "danger" : "neutral",
    };
  }

  if (
    directionFilter === "credit" ||
    (directionFilter === "all" && onlyCredits)
  ) {
    return {
      countLabel,
      valueLabel: `+${formatMinorCurrency(summary.totalCreditMinor)}`,
      tone: summary.totalCreditMinor > 0 ? "success" : "neutral",
    };
  }

  if (
    directionFilter === "transfer" ||
    (directionFilter === "all" && onlyTransfers)
  ) {
    return {
      countLabel,
      valueLabel: formatMinorCurrency(summary.totalTransferMinor),
      tone: summary.totalTransferMinor > 0 ? "accent" : "neutral",
    };
  }

  const netPrefix = summary.netMinor > 0 ? "+" : "";
  return {
    countLabel,
    valueLabel: `Net ${netPrefix}${formatMinorCurrency(summary.netMinor)}`,
    tone:
      summary.netMinor > 0
        ? "success"
        : summary.netMinor < 0
          ? "danger"
          : "neutral",
  };
}
