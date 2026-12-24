export type NumberFlowToken =
  | {
      kind: "digit";
      key: string;
      digit: number;
      char: string;
    }
  | {
      kind: "symbol";
      key: string;
      char: string;
    };

export type NumberFlowTrend = -1 | 0 | 1;

export interface DigitRollTransition {
  fromSlot: number;
  toSlot: number;
  settleSlot: number;
}

const DIGIT_REGEX = /^[0-9]$/;

/**
 * Splits a formatted currency string (e.g. "-₹1,25,000.50") into stable,
 * place-value keyed tokens so adding or removing leading digits never causes
 * unchanged ones/tens/hundreds digits to spin.
 */
export function tokenizeFormattedNumber(formatted: string): NumberFlowToken[] {
  if (!formatted) {
    return [];
  }

  const tokens: NumberFlowToken[] = [];
  let cursor = 0;

  // Leading sign ("-" or "+")
  const first = formatted[0];
  if (first === "-" || first === "+") {
    tokens.push({ kind: "symbol", key: "sign", char: first });
    cursor = 1;
  }

  // Non-digit currency prefix (e.g. "₹" or "USD ")
  let firstDigitIdx = cursor;
  while (
    firstDigitIdx < formatted.length &&
    !DIGIT_REGEX.test(formatted[firstDigitIdx])
  ) {
    firstDigitIdx += 1;
  }

  if (firstDigitIdx > cursor) {
    const prefix = formatted.slice(cursor, firstDigitIdx);
    if (prefix === "₹") {
      tokens.push({ kind: "symbol", key: "currency", char: prefix });
    } else {
      for (let i = 0; i < prefix.length; i += 1) {
        tokens.push({
          kind: "symbol",
          key: `prefix-${i}`,
          char: prefix[i],
        });
      }
    }
    cursor = firstDigitIdx;
  }

  // Split remaining numeric section at the decimal point (if present)
  const remainder = formatted.slice(cursor);
  const dotIdx = remainder.indexOf(".");
  const intPart = dotIdx >= 0 ? remainder.slice(0, dotIdx) : remainder;
  const fracPart = dotIdx >= 0 ? remainder.slice(dotIdx + 1) : "";

  // Integer digits and grouping commas keyed right-to-left from ones place
  const intTokens: NumberFlowToken[] = [];
  let intDigitIndex = 0;
  let commaIndex = 0;
  for (let i = intPart.length - 1; i >= 0; i -= 1) {
    const ch = intPart[i];
    if (DIGIT_REGEX.test(ch)) {
      intTokens.push({
        kind: "digit",
        key: `int-${intDigitIndex}`,
        digit: Number(ch),
        char: ch,
      });
      intDigitIndex += 1;
    } else if (ch === ",") {
      intTokens.push({
        kind: "symbol",
        key: `comma-${commaIndex}`,
        char: ch,
      });
      commaIndex += 1;
    } else {
      intTokens.push({
        kind: "symbol",
        key: `int-sym-${i}`,
        char: ch,
      });
    }
  }
  intTokens.reverse();
  tokens.push(...intTokens);

  // Decimal point and fractional digits keyed left-to-right
  if (dotIdx >= 0) {
    tokens.push({ kind: "symbol", key: "decimal", char: "." });
    for (let i = 0; i < fracPart.length; i += 1) {
      const ch = fracPart[i];
      if (DIGIT_REGEX.test(ch)) {
        tokens.push({
          kind: "digit",
          key: `frac-${i}`,
          digit: Number(ch),
          char: ch,
        });
      } else {
        tokens.push({
          kind: "symbol",
          key: `frac-sym-${i}`,
          char: ch,
        });
      }
    }
  }

  return tokens;
}

function normalizeDigit(digit: number): number {
  if (!Number.isFinite(digit)) {
    return 0;
  }
  return ((Math.trunc(digit) % 10) + 10) % 10;
}

/**
 * Computes start, target, and settle slot indices on a 20-slot [0..9, 0..9]
 * digit reel so wrap-around transitions roll in the direction of `trend`.
 */
export function computeDigitRollTransition(
  prevDigit: number,
  nextDigit: number,
  trend: NumberFlowTrend
): DigitRollTransition {
  const prev = normalizeDigit(prevDigit);
  const next = normalizeDigit(nextDigit);

  if (prev === next) {
    return { fromSlot: next, toSlot: next, settleSlot: next };
  }

  if (trend >= 0) {
    if (next > prev) {
      return { fromSlot: prev, toSlot: next, settleSlot: next };
    }
    return { fromSlot: prev, toSlot: next + 10, settleSlot: next };
  }

  if (next < prev) {
    return { fromSlot: prev, toSlot: next, settleSlot: next };
  }
  return { fromSlot: prev + 10, toSlot: next, settleSlot: next };
}

/**
 * Estimates a single-line font scale so large formatted balances shrink cleanly
 * to fit their container width without wrapping or clipping.
 */
export function computeResponsiveFontScale(
  charCount: number,
  containerWidth: number,
  baseFontSize: number,
  minScale: number = 0.6
): number {
  if (
    !Number.isFinite(charCount) ||
    charCount <= 0 ||
    !Number.isFinite(containerWidth) ||
    containerWidth <= 0 ||
    !Number.isFinite(baseFontSize) ||
    baseFontSize <= 0
  ) {
    return 1;
  }

  const safeMin = Math.max(0.1, Math.min(1, minScale));
  const estimatedWidth = charCount * baseFontSize * 0.58;
  if (estimatedWidth <= containerWidth) {
    return 1;
  }
  return Math.max(safeMin, Math.min(1, containerWidth / estimatedWidth));
}
