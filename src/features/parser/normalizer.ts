import type { TransactionDirection } from "./types";

const MIN_VALID_EPOCH_MS = Date.UTC(2000, 0, 1);
const MAX_VALID_EPOCH_MS = Date.UTC(2100, 0, 1);
export const MAX_VALID_TIMESTAMP_MS = Date.UTC(2200, 0, 1);

const LEADING_DIRECTION_PREFIX_REGEX =
  /^(?:paid\s+to|received\s+from|to|from)\s+/i;

/**
 * Checks that a timestamp is a non-negative safe integer within valid calendar bounds.
 */
export function isValidTimestampMs(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= MAX_VALID_TIMESTAMP_MS
  );
}

/**
 * Cleans a recipient name for display while preserving user-readable casing.
 */
export function cleanRecipientDisplayName(rawName: string): string {
  return rawName
    .trim()
    .replace(/\s+/g, " ")
    .replace(LEADING_DIRECTION_PREFIX_REGEX, "")
    .trim();
}

/**
 * Produces a canonical lookup key for recipient-based auto-categorization.
 */
export function normalizeRecipientName(rawName: string): string {
  return cleanRecipientDisplayName(rawName).toLowerCase();
}

const VALID_AMOUNT_FORMAT_REGEX =
  /^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})(?:\.\d{1,2})?$/;

/**
 * Converts a decimal currency string (e.g. "1,250.50", "10", "₹99.5") into
 * exact integer minor units (paise/cents) without floating-point arithmetic.
 */
export function parseAmountToMinorUnits(rawAmount: string): number | null {
  const withoutPrefix = rawAmount
    .trim()
    .replace(/^(?:₹|rs\.?|inr)\s*/i, "");

  if (!VALID_AMOUNT_FORMAT_REGEX.test(withoutPrefix)) {
    return null;
  }

  const cleaned = withoutPrefix.replace(/,/g, "");
  const [wholePart, fractionalPart = ""] = cleaned.split(".");
  const paddedFraction = fractionalPart.padEnd(2, "0");
  const minor = Number(wholePart) * 100 + Number(paddedFraction);

  if (!Number.isSafeInteger(minor) || minor <= 0) {
    return null;
  }

  return minor;
}

/**
 * Normalizes a 10-digit (seconds) or 13-digit (milliseconds) Unix timestamp
 * into Unix milliseconds.
 */
export function normalizeEpochToMs(rawEpoch: string): number | null {
  const trimmed = rawEpoch.trim();
  if (!/^\d{10}$|^\d{13}$/.test(trimmed)) {
    return null;
  }

  const value = Number(trimmed);
  const ms = trimmed.length === 10 ? value * 1000 : value;

  if (!Number.isSafeInteger(ms) || ms < MIN_VALID_EPOCH_MS || ms > MAX_VALID_EPOCH_MS) {
    return null;
  }

  return ms;
}

/**
 * Builds a deterministic deduplication key using second-level timestamp
 * precision, amount in minor units, direction, and normalized recipient.
 */
export function buildTransactionFingerprint(params: {
  occurredAtMs: number;
  amountMinor: number;
  direction: TransactionDirection;
  normalizedRecipient: string;
}): string {
  const epochSec = Math.floor(params.occurredAtMs / 1000);
  return `v1:${epochSec}|${params.amountMinor}|${params.direction}|${params.normalizedRecipient}`;
}

export function buildTransferFingerprint(params: {
  occurredAtMs: number;
  amountMinor: number;
  fromAccount: string;
  toAccount: string;
}): string {
  const fromNormalized = params.fromAccount.trim().replace(/\s+/g, " ").toLowerCase();
  const toNormalized = params.toAccount.trim().replace(/\s+/g, " ").toLowerCase();
  return buildTransactionFingerprint({
    occurredAtMs: params.occurredAtMs,
    amountMinor: params.amountMinor,
    direction: "transfer",
    normalizedRecipient: `${fromNormalized}->${toNormalized}`,
  });
}
