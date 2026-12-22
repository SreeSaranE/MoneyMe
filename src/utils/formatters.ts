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
  const negative = whole.startsWith("-");
  const digits = negative ? whole.slice(1) : whole;
  if (digits.length <= 3) {
    return whole;
  }
  const lastThree = digits.slice(-3);
  const leading = digits.slice(0, -3);
  const groupedLeading = leading.replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return `${negative ? "-" : ""}${groupedLeading},${lastThree}`;
}

/**
 * Formats integer minor units (e.g. 125050 paise) into a currency string
 * using deterministic Indian grouping for INR (e.g. "₹1,250.50").
 */
export function formatMinorCurrency(
  amountMinor: number,
  currency: string = "INR"
): string {
  const safeMinor = Number.isFinite(amountMinor) ? Math.trunc(amountMinor) : 0;
  const absMinor = Math.abs(safeMinor);
  const whole = Math.floor(absMinor / 100).toString();
  const fraction = (absMinor % 100).toString().padStart(2, "0");

  const symbol = currency === "INR" ? "₹" : `${currency} `;
  const grouped =
    currency === "INR"
      ? formatIndianInteger(whole)
      : whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");

  const sign = safeMinor < 0 ? "-" : "";
  return `${sign}${symbol}${grouped}.${fraction}`;
}

/**
 * Formats integer minor units with Indian grouping and trims trailing ".00"
 * for clean hero/row balances (e.g. 1845000 -> "₹18,450", 22542 -> "₹225.42").
 */
export function formatTrimmedCurrency(
  amountMinor: number,
  currency: string = "INR",
  options?: { signed?: boolean }
): string {
  const rawMinor = Number.isFinite(amountMinor) ? Math.trunc(amountMinor) : 0;
  const safeMinor = rawMinor === 0 ? 0 : rawMinor;
  const prefix = options?.signed && safeMinor > 0 ? "+" : "";
  const formatted = formatMinorCurrency(safeMinor, currency);
  const trimmed = formatted.endsWith(".00") ? formatted.slice(0, -3) : formatted;
  return `${prefix}${trimmed}`;
}

/**
 * Formats integer minor units for editing in a numeric TextInput ("10.00").
 */
export function minorUnitsToEditableString(amountMinor: number): string {
  const safeMinor = Number.isFinite(amountMinor) ? Math.trunc(amountMinor) : 0;
  const absMinor = Math.abs(safeMinor);
  const whole = Math.floor(absMinor / 100);
  const fraction = (absMinor % 100).toString().padStart(2, "0");
  return `${whole}.${fraction}`;
}

/**
 * Formats a Unix millisecond timestamp as "4 Dec 2026, 1:01 PM" in local time.
 */
export function formatTransactionDate(epochMs: number): string {
  if (!Number.isFinite(epochMs)) {
    return "—";
  }
  const date = new Date(epochMs);
  if (Number.isNaN(date.getTime())) {
    return "—";
  }
  const day = date.getDate();
  const month = MONTHS[date.getMonth()];
  const year = date.getFullYear();

  const rawHours = date.getHours();
  const meridiem = rawHours >= 12 ? "PM" : "AM";
  const hours12 = rawHours % 12 || 12;
  const minutes = date.getMinutes().toString().padStart(2, "0");

  return `${day} ${month} ${year}, ${hours12}:${minutes} ${meridiem}`;
}

export const MASKED_AMOUNT_TEXT = "₹••••";

export function formatMaskedCurrency(
  formatted: string,
  hidden: boolean,
  currency: string = "INR"
): string {
  if (!hidden) {
    return formatted;
  }
  return currency === "INR" ? MASKED_AMOUNT_TEXT : `${currency} ••••`;
}

/**
 * Formats a Unix millisecond timestamp as "4 Dec, 1:01 PM" in local time.
 */
export function formatShortTransactionDate(epochMs: number): string {
  if (!Number.isFinite(epochMs)) {
    return "—";
  }
  const date = new Date(epochMs);
  if (Number.isNaN(date.getTime())) {
    return "—";
  }
  const day = date.getDate();
  const month = MONTHS[date.getMonth()];

  const rawHours = date.getHours();
  const meridiem = rawHours >= 12 ? "PM" : "AM";
  const hours12 = rawHours % 12 || 12;
  const minutes = date.getMinutes().toString().padStart(2, "0");

  return `${day} ${month}, ${hours12}:${minutes} ${meridiem}`;
}

const DATE_KEY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Formats a local calendar date key ("YYYY-MM-DD") as "15 Dec" without UTC parsing.
 */
export function formatDateKeyShort(dateKey: string): string {
  const match = DATE_KEY_REGEX.exec(dateKey);
  if (!match) {
    return dateKey;
  }
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return dateKey;
  }
  return `${day} ${MONTHS[month - 1]}`;
}

function toValidDate(epochMs: number): Date {
  if (!Number.isFinite(epochMs)) {
    return new Date();
  }
  const date = new Date(epochMs);
  return Number.isNaN(date.getTime()) ? new Date() : date;
}

const MS_PER_DAY = 86_400_000;

/**
 * Formats the last local backup timestamp into a calm human-readable label.
 */
export function formatBackupRecency(
  lastBackupAtMs: number | null,
  nowMs: number = Date.now()
): string {
  if (
    lastBackupAtMs === null ||
    !Number.isFinite(lastBackupAtMs) ||
    lastBackupAtMs <= 0
  ) {
    return "Not backed up yet";
  }
  const backup = new Date(lastBackupAtMs);
  if (Number.isNaN(backup.getTime())) {
    return "Not backed up yet";
  }
  const now = toValidDate(nowMs);
  const todayStart = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime();
  const backupDayStart = new Date(
    backup.getFullYear(),
    backup.getMonth(),
    backup.getDate()
  ).getTime();
  const diffDays = Math.round((todayStart - backupDayStart) / MS_PER_DAY);

  if (diffDays <= 0) {
    return "Last backed up today";
  }
  if (diffDays === 1) {
    return "Last backed up yesterday";
  }
  if (diffDays < 30) {
    return `Last backed up ${diffDays} days ago`;
  }
  return `Last backed up ${backup.getDate()} ${MONTHS[backup.getMonth()]} ${backup.getFullYear()}`;
}
