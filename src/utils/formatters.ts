import type { TransactionDirection } from "@/features/parser/types";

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

export function formatIndianInteger(whole: string): string {
  if (whole.length <= 3) {
    return whole;
  }
  const lastThree = whole.slice(-3);
  const leading = whole.slice(0, -3);
  const groupedLeading = leading.replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return `${groupedLeading},${lastThree}`;
}

/**
 * Formats integer minor units (e.g. 125050 paise) into a currency string
 * using deterministic Indian grouping for INR (e.g. "₹1,250.50").
 */
export function formatMinorCurrency(
  amountMinor: number,
  currency: string = "INR"
): string {
  const absMinor = Math.abs(Math.trunc(amountMinor));
  const whole = Math.floor(absMinor / 100).toString();
  const fraction = (absMinor % 100).toString().padStart(2, "0");

  const symbol = currency === "INR" ? "₹" : `${currency} `;
  const grouped =
    currency === "INR"
      ? formatIndianInteger(whole)
      : whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");

  const sign = amountMinor < 0 ? "-" : "";
  return `${sign}${symbol}${grouped}.${fraction}`;
}

export function formatSignedAmount(
  amountMinor: number,
  direction: TransactionDirection,
  currency: string = "INR"
): string {
  const prefix = direction === "credit" ? "+" : "-";
  return `${prefix}${formatMinorCurrency(amountMinor, currency)}`;
}

/**
 * Formats integer minor units for editing in a numeric TextInput ("10.00").
 */
export function minorUnitsToEditableString(amountMinor: number): string {
  const absMinor = Math.abs(Math.trunc(amountMinor));
  const whole = Math.floor(absMinor / 100);
  const fraction = (absMinor % 100).toString().padStart(2, "0");
  return `${whole}.${fraction}`;
}

/**
 * Formats a Unix millisecond timestamp as "4 Dec 2026, 1:01 PM" in local time.
 */
export function formatTransactionDate(epochMs: number): string {
  const date = new Date(epochMs);
  const day = date.getDate();
  const month = MONTHS[date.getMonth()];
  const year = date.getFullYear();

  const rawHours = date.getHours();
  const meridiem = rawHours >= 12 ? "PM" : "AM";
  const hours12 = rawHours % 12 || 12;
  const minutes = date.getMinutes().toString().padStart(2, "0");

  return `${day} ${month} ${year}, ${hours12}:${minutes} ${meridiem}`;
}

/**
 * Formats minor units in compact Indian notation (e.g. "₹4,280", "₹12.5K", "₹1.5L").
 */
export function formatCompactInr(
  amountMinor: number,
  options?: {
    signed?: boolean;
    currency?: string;
    compactThresholdRupees?: number;
  }
): string {
  const signed = options?.signed ?? false;
  const currency = options?.currency ?? "INR";
  const threshold = options?.compactThresholdRupees ?? 10000;

  const sign =
    amountMinor < 0 ? "-" : signed && amountMinor > 0 ? "+" : "";
  const symbol = currency === "INR" ? "₹" : `${currency} `;

  const absMinor = Math.abs(Math.trunc(amountMinor));
  const absRupees = absMinor / 100;

  let body: string;
  if (currency === "INR" && absRupees >= 10_000_000) {
    body = `${(absRupees / 10_000_000).toFixed(1).replace(/\.0$/, "")}Cr`;
  } else if (currency === "INR" && absRupees >= 100_000) {
    body = `${(absRupees / 100_000).toFixed(1).replace(/\.0$/, "")}L`;
  } else if (absRupees >= threshold) {
    body = `${(absRupees / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  } else {
    const whole = Math.floor(absMinor / 100).toString();
    body =
      currency === "INR"
        ? formatIndianInteger(whole)
        : whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  return `${sign}${symbol}${body}`;
}

/**
 * Splits formatted minor currency into whole ("₹4,280") and decimal (".50") parts.
 */
export function splitMinorCurrency(
  amountMinor: number,
  currency: string = "INR"
): { wholePart: string; decimalPart: string } {
  const formatted = formatMinorCurrency(amountMinor, currency);
  const dotIdx = formatted.lastIndexOf(".");
  if (dotIdx === -1) {
    return { wholePart: formatted, decimalPart: "" };
  }
  return {
    wholePart: formatted.slice(0, dotIdx),
    decimalPart: formatted.slice(dotIdx),
  };
}

/**
 * Formats a Unix millisecond timestamp as "4 Dec, 1:01 PM" in local time.
 */
export function formatShortTransactionDate(epochMs: number): string {
  const date = new Date(epochMs);
  const day = date.getDate();
  const month = MONTHS[date.getMonth()];

  const rawHours = date.getHours();
  const meridiem = rawHours >= 12 ? "PM" : "AM";
  const hours12 = rawHours % 12 || 12;
  const minutes = date.getMinutes().toString().padStart(2, "0");

  return `${day} ${month}, ${hours12}:${minutes} ${meridiem}`;
}

export function getTimeOfDayGreeting(nowMs: number = Date.now()): string {
  const hour = new Date(nowMs).getHours();
  if (hour < 12) {
    return "Good morning";
  }
  if (hour < 17) {
    return "Good afternoon";
  }
  return "Good evening";
}
