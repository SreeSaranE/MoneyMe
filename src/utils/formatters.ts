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

function formatIndianInteger(whole: string): string {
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
