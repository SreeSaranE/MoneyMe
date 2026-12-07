import {
  buildTransactionFingerprint,
  cleanRecipientDisplayName,
  normalizeEpochToMs,
  normalizeRecipientName,
  parseAmountToMinorUnits,
} from "./normalizer";
import type { ParseResult, ParsedTransaction, TransactionDirection } from "./types";

type ParserStrategy = (candidate: string, rawTitle: string) => ParsedTransaction | null;

const GPAY_FILENAME_V1_REGEX =
  /^(\d{10}|\d{13})\s*-\s*(?:(?:₹|rs\.?|inr)\s*)?([\d,]+(?:\.\d{1,2})?)\s+(To|From)\s+(.+?)(?:\s+on\s+Google\s+Pay)?(?:\.(?:png|jpe?g|webp|heic|pdf))?$/i;

function sanitizeTitleCandidate(rawTitle: string): string {
  const trimmed = rawTitle.trim();
  // Strip any leading directory path if a file path was supplied.
  const baseName = trimmed.includes("/")
    ? trimmed.slice(trimmed.lastIndexOf("/") + 1)
    : trimmed;

  try {
    return decodeURIComponent(baseName).trim();
  } catch {
    return baseName.trim();
  }
}

function parseGPayFilenameV1(
  candidate: string,
  rawTitle: string
): ParsedTransaction | null {
  const match = GPAY_FILENAME_V1_REGEX.exec(candidate);
  if (!match) {
    return null;
  }

  const [, rawEpoch, rawAmount, rawDirection, rawRecipient] = match;

  const occurredAt = normalizeEpochToMs(rawEpoch);
  if (occurredAt === null) {
    return null;
  }

  const amountMinor = parseAmountToMinorUnits(rawAmount);
  if (amountMinor === null) {
    return null;
  }

  const recipientDisplayName = cleanRecipientDisplayName(rawRecipient);
  const recipientNormalizedName = normalizeRecipientName(recipientDisplayName);
  if (!recipientNormalizedName) {
    return null;
  }

  const direction: TransactionDirection =
    rawDirection.toLowerCase() === "from" ? "credit" : "debit";

  const fingerprint = buildTransactionFingerprint({
    occurredAtMs: occurredAt,
    amountMinor,
    direction,
    normalizedRecipient: recipientNormalizedName,
  });

  return {
    occurredAt,
    amountMinor,
    currency: "INR",
    direction,
    recipientDisplayName,
    recipientNormalizedName,
    fingerprint,
    rawTitle,
    strategy: "gpay_filename_v1",
  };
}

const PARSER_STRATEGIES: ParserStrategy[] = [parseGPayFilenameV1];

/**
 * Parses a single GPay filename or share title string into a structured
 * transaction payload.
 */
export function parseGPayTitle(rawTitle: string): ParseResult {
  const candidate = sanitizeTitleCandidate(rawTitle);
  if (!candidate) {
    return {
      ok: false,
      reason: "Empty share title",
      rawTitle,
    };
  }

  for (const strategy of PARSER_STRATEGIES) {
    const parsed = strategy(candidate, rawTitle);
    if (parsed) {
      return { ok: true, data: parsed };
    }
  }

  return {
    ok: false,
    reason: "Title did not match any known Google Pay format",
    rawTitle,
  };
}

/**
 * Evaluates multiple candidate strings (e.g. fileName, meta.title, text) in
 * priority order and returns the first successful parse.
 */
export function parseShareCandidates(
  candidates: readonly (string | null | undefined)[]
): ParseResult {
  let firstNonEmpty = "";

  for (const raw of candidates) {
    if (!raw || !raw.trim()) {
      continue;
    }
    if (!firstNonEmpty) {
      firstNonEmpty = raw;
    }
    const result = parseGPayTitle(raw);
    if (result.ok) {
      return result;
    }
  }

  return {
    ok: false,
    reason: firstNonEmpty
      ? "No candidate matched a known Google Pay format"
      : "No share title candidates provided",
    rawTitle: firstNonEmpty,
  };
}
