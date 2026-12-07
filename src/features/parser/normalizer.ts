import type { TransactionDirection } from "./types";

const MIN_VALID_EPOCH_MS = Date.UTC(2000, 0, 1);
const MAX_VALID_EPOCH_MS = Date.UTC(2100, 0, 1);

const LEADING_DIRECTION_PREFIX_REGEX =
  /^(?:paid\s+to|received\s+from|to|from)\s+/i;

/**
 * Produces a canonical lookup key for recipient-based auto-categorization.
 */
export function normalizeRecipientName(rawName: string): string {
  const collapsed = rawName.trim().replace(/\s+/g, " ");
  const stripped = collapsed.replace(LEADING_DIRECTION_PREFIX_REGEX, "").trim();
  return stripped.toLowerCase();
}

/**
 * Cleans a recipient name for display while preserving user-readable casing.
 */
export function cleanRecipientDisplayName(rawName: string): string {
  return rawName.trim().replace(/\s+/g, " ");
}

/**
 * Converts a decimal currency string (e.g. "1,250.50", "10", "₹99.5") into
 * exact integer minor units (paise/cents) without floating-point arithmetic.
 */
export function parseAmountToMinorUnits(rawAmount: string): number | null {
  const cleaned = rawAmount
    .trim()
    .replace(/^(?:₹|rs\.?|inr)\s*/i, "")
    .replace(/,/g, "");

  if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned)) {
    return null;
  }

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
