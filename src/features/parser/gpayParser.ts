import {
  buildTransactionFingerprint,
  cleanRecipientDisplayName,
  normalizeEpochToMs,
  normalizeRecipientName,
  parseAmountToMinorUnits,
} from "./normalizer";
import type { ParseResult, ParsedTransaction, TransactionDirection } from "./types";

type ParserStrategy = (candidate: string, rawTitle: string) => ParsedTransaction | null;

const LEADING_EPOCH_PREFIX_REGEX = /^(?:\d{10}|\d{13})\s*-/;
const PATH_EPOCH_BOUNDARY_REGEX = /(^|[\\/:])(?=(?:\d{10}|\d{13})\s*-)/g;
const REAL_PATH_OR_URI_REGEX = /^(?:[a-z][a-z0-9+.-]*:\/\/|\/|\\|[a-z]:[\\/])/i;
const GPAY_PREFIX_V1_REGEX =
  /^(\d{10}|\d{13})\s*-\s*(?:(?:₹|rs\.?|inr)\s*)?([\d,]+(?:\.\d{1,2})?)\s+(To|From)\s+([\s\S]+)$/i;
const TRAILING_EXT_REGEX = /\.(?:png|jpe?g|webp|heic|pdf)$/i;
const TRAILING_PARENS_DIGITS_REGEX = /\(\d+\)$/;
const GPAY_SUFFIX_TEXT = "on google pay";

function decodeUtf8TokenRun(encoded: string): string {
  try {
    return decodeURIComponent(encoded);
  } catch {
    const tokens = encoded.match(/%[0-9A-Fa-f]{2}/g);
    if (!tokens) {
      return encoded;
    }
    let out = "";
    let i = 0;
    while (i < tokens.length) {
      let decodedChunk: string | null = null;
      const maxLen = Math.min(4, tokens.length - i);
      for (let len = maxLen; len >= 1; len -= 1) {
        const slice = tokens.slice(i, i + len).join("");
        try {
          decodedChunk = decodeURIComponent(slice);
          out += decodedChunk;
          i += len;
          break;
        } catch {
          // Try a shorter UTF-8 byte sequence.
        }
      }
      if (decodedChunk === null) {
        out += tokens[i];
        i += 1;
      }
    }
    return out;
  }
}

function safeDecodePercentEncoding(input: string): string {
  return input.replace(/(?:%[0-9A-Fa-f]{2})+/g, decodeUtf8TokenRun);
}

function sanitizeTitleCandidate(rawTitle: string): string {
  const decoded = safeDecodePercentEncoding(rawTitle.trim()).trim();
  if (!decoded) {
    return "";
  }
  if (LEADING_EPOCH_PREFIX_REGEX.test(decoded)) {
    return decoded;
  }

  const candidateStarts: number[] = [];
  PATH_EPOCH_BOUNDARY_REGEX.lastIndex = 0;
  let boundaryMatch: RegExpExecArray | null;
  while ((boundaryMatch = PATH_EPOCH_BOUNDARY_REGEX.exec(decoded)) !== null) {
    candidateStarts.push(boundaryMatch.index + boundaryMatch[1].length);
    if (boundaryMatch[0].length === 0) {
      PATH_EPOCH_BOUNDARY_REGEX.lastIndex += 1;
    }
  }

  let rightmostEpochSegment: string | null = null;
  for (let i = candidateStarts.length - 1; i >= 0; i -= 1) {
    const segment = decoded.slice(candidateStarts[i]).trim();
    if (rightmostEpochSegment === null) {
      rightmostEpochSegment = segment;
    }
    if (GPAY_PREFIX_V1_REGEX.test(segment)) {
      return segment;
    }
  }
  if (rightmostEpochSegment !== null) {
    return rightmostEpochSegment;
  }

  if (REAL_PATH_OR_URI_REGEX.test(decoded)) {
    const lastSlash = Math.max(
      decoded.lastIndexOf("/"),
      decoded.lastIndexOf("\\")
    );
    return (lastSlash >= 0 ? decoded.slice(lastSlash + 1) : decoded).trim();
  }

  return decoded;
}

function stripTrailingCopySuffixes(input: string): {
  value: string;
  removed: boolean;
} {
  let current = input.trimEnd();
  let removed = false;
  while (TRAILING_PARENS_DIGITS_REGEX.test(current)) {
    current = current.replace(TRAILING_PARENS_DIGITS_REGEX, "").trimEnd();
    removed = true;
  }
  return { value: current, removed };
}

function endsWithGPaySuffix(input: string): boolean {
  const lower = input.toLowerCase();
  if (lower === GPAY_SUFFIX_TEXT) {
    return true;
  }
  return (
    lower.endsWith(GPAY_SUFFIX_TEXT) &&
    /\s/.test(input[input.length - GPAY_SUFFIX_TEXT.length - 1] ?? "")
  );
}

function stripTrailingGPaySuffix(input: string): string | null {
  if (input.toLowerCase() === GPAY_SUFFIX_TEXT) {
    return null;
  }
  if (!endsWithGPaySuffix(input)) {
    return input;
  }
  const stripped = input.slice(0, -GPAY_SUFFIX_TEXT.length).trimEnd();
  if (!stripped || stripped.toLowerCase() === GPAY_SUFFIX_TEXT) {
    return null;
  }
  return stripped;
}

function extractRecipientFromTail(rawTail: string): string | null {
  let tail = rawTail.trim();
  const withoutExt = tail.replace(TRAILING_EXT_REGEX, "").trim();
  const hadExtension = withoutExt !== tail;
  tail = withoutExt;

  const { value: withoutCopy, removed: hadCopySuffix } =
    stripTrailingCopySuffixes(tail);
  if (
    hadCopySuffix &&
    (hadExtension || endsWithGPaySuffix(withoutCopy))
  ) {
    tail = withoutCopy;
  }

  const withoutGPay = stripTrailingGPaySuffix(tail);
  if (!withoutGPay) {
    return null;
  }

  return withoutGPay;
}

function parseGPayFilenameV1(
  candidate: string,
  rawTitle: string
): ParsedTransaction | null {
  const match = GPAY_PREFIX_V1_REGEX.exec(candidate);
  if (!match) {
    return null;
  }

  const [, rawEpoch, rawAmount, rawDirection, rawTail] = match;

  const rawRecipient = extractRecipientFromTail(rawTail);
  if (!rawRecipient) {
    return null;
  }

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
