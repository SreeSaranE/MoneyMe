import { parseAmountToMinorUnits } from "@/features/parser/normalizer";
import {
  formatIndianInteger,
  minorUnitsToEditableString,
} from "@/utils/formatters";

export const NUMPAD_KEYS = [
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  ".",
  "0",
  "⌫",
] as const;

export type CalculatorOperator = "+" | "-" | "*" | "/";

export type CalculatorKey =
  | "0"
  | "1"
  | "2"
  | "3"
  | "4"
  | "5"
  | "6"
  | "7"
  | "8"
  | "9"
  | "."
  | CalculatorOperator
  | "⌫";

export const CALCULATOR_KEY_ROWS: readonly (readonly CalculatorKey[])[] = [
  ["1", "2", "3", "/"],
  ["4", "5", "6", "*"],
  ["7", "8", "9", "-"],
  ["0", ".", "+", "⌫"],
];

export const CALCULATOR_OPERATOR_LABELS: Record<CalculatorOperator, string> = {
  "/": "÷",
  "*": "×",
  "-": "−",
  "+": "+",
};

export type CalculatorEvalResult =
  | { ok: true; amountMinor: number; formattedBuffer: string }
  | {
      ok: false;
      reason:
        | "empty"
        | "divide_by_zero"
        | "non_positive"
        | "overflow"
        | "invalid";
      message: string;
    };

export type CalculatorPreviewResult =
  | { kind: "none" }
  | { kind: "value"; signedMinor: number; isNegative: boolean }
  | {
      kind: "error";
      reason: "divide_by_zero" | "overflow";
      message: string;
    };

export const MAX_NUMPAD_INTEGER_DIGITS = 8;
export const QUICK_AMOUNT_PRESETS = [50, 100, 200, 500] as const;

const MAX_NUMPAD_MINOR = (10 ** MAX_NUMPAD_INTEGER_DIGITS - 1) * 100 + 99;
const MAX_NUMPAD_MINOR_BIG = BigInt(MAX_NUMPAD_MINOR);
const MAX_EXPRESSION_LENGTH = 64;
const MAX_EXPRESSION_OPERANDS = 20;
const OPERATOR_TEST_REGEX = /[+\-*/]/;
const EXPRESSION_TOKEN_REGEX = /(\d+(?:\.\d*)?|[+\-*/])/g;
const OPERAND_REGEX = /^\d+(?:\.\d*)?$/;

interface Rational {
  num: bigint;
  den: bigint;
}

type RawEvalResult =
  | { ok: true; minorBig: bigint }
  | { ok: false; reason: "empty" | "divide_by_zero" | "overflow" | "invalid" };

export function isCalculatorOperator(key: string): key is CalculatorOperator {
  return key === "+" || key === "-" || key === "*" || key === "/";
}

function normalizeCalculatorKey(key: string): string {
  switch (key) {
    case "÷":
      return "/";
    case "×":
      return "*";
    case "−":
      return "-";
    case "<":
      return "⌫";
    default:
      return key;
  }
}

export function hasCalculatorExpression(buf: string): boolean {
  return OPERATOR_TEST_REGEX.test(buf);
}

export function hasAmountInput(buf: string): boolean {
  return (
    hasCalculatorExpression(buf) || (parseNumpadBufferToMinor(buf) ?? 0) > 0
  );
}

function splitAtLastOperator(buf: string): { prefix: string; current: string } {
  let lastOpIdx = -1;
  for (let i = buf.length - 1; i >= 0; i -= 1) {
    if (isCalculatorOperator(buf[i])) {
      lastOpIdx = i;
      break;
    }
  }
  if (lastOpIdx === -1) {
    return { prefix: "", current: buf };
  }
  return {
    prefix: buf.slice(0, lastOpIdx + 1),
    current: buf.slice(lastOpIdx + 1),
  };
}

function countExpressionOperands(buf: string): number {
  const matches = buf.match(/\d+(?:\.\d*)?/g);
  return matches ? matches.length : 0;
}

function gcdBigInt(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x === 0n ? 1n : x;
}

function reduceRational(num: bigint, den: bigint): Rational {
  if (num === 0n) {
    return { num: 0n, den: 1n };
  }
  const sign = den < 0n ? -1n : 1n;
  const n = num * sign;
  const d = den * sign;
  const g = gcdBigInt(n, d);
  return { num: n / g, den: d / g };
}

function parseOperandToRational(token: string): Rational | null {
  if (!OPERAND_REGEX.test(token)) {
    return null;
  }
  const clean = token.endsWith(".") ? token.slice(0, -1) : token;
  if (!clean) {
    return null;
  }
  const [whole, frac = ""] = clean.split(".");
  const digits = `${whole}${frac}`;
  const den = 10n ** BigInt(frac.length);
  return reduceRational(BigInt(digits), den);
}

function evalExpressionToMinorBig(rawBuf: string): RawEvalResult {
  const trimmed = rawBuf.trim();
  if (!trimmed) {
    return { ok: false, reason: "empty" };
  }

  const lastChar = trimmed[trimmed.length - 1];
  const expr = isCalculatorOperator(lastChar)
    ? trimmed.slice(0, -1).trimEnd()
    : trimmed;
  if (!expr) {
    return { ok: false, reason: "empty" };
  }

  const tokens = expr.match(EXPRESSION_TOKEN_REGEX);
  if (!tokens || tokens.join("") !== expr || tokens.length % 2 === 0) {
    return { ok: false, reason: "invalid" };
  }

  const values: Rational[] = [];
  const ops: CalculatorOperator[] = [];

  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (i % 2 === 0) {
      const r = parseOperandToRational(token);
      if (!r) {
        return { ok: false, reason: "invalid" };
      }
      values.push(r);
    } else {
      if (!isCalculatorOperator(token)) {
        return { ok: false, reason: "invalid" };
      }
      ops.push(token);
    }
  }

  // Pass 1: collapse * and / left-to-right for standard operator precedence.
  const addValues: Rational[] = [values[0]];
  const addOps: ("+" | "-")[] = [];

  for (let i = 0; i < ops.length; i += 1) {
    const op = ops[i];
    const rhs = values[i + 1];
    if (op === "*") {
      const lhs = addValues[addValues.length - 1];
      addValues[addValues.length - 1] = reduceRational(
        lhs.num * rhs.num,
        lhs.den * rhs.den
      );
    } else if (op === "/") {
      if (rhs.num === 0n) {
        return { ok: false, reason: "divide_by_zero" };
      }
      const lhs = addValues[addValues.length - 1];
      addValues[addValues.length - 1] = reduceRational(
        lhs.num * rhs.den,
        lhs.den * rhs.num
      );
    } else {
      addOps.push(op);
      addValues.push(rhs);
    }
  }

  // Pass 2: collapse + and - left-to-right.
  let acc = addValues[0];
  for (let i = 0; i < addOps.length; i += 1) {
    const op = addOps[i];
    const rhs = addValues[i + 1];
    const num =
      op === "+"
        ? acc.num * rhs.den + rhs.num * acc.den
        : acc.num * rhs.den - rhs.num * acc.den;
    acc = reduceRational(num, acc.den * rhs.den);
  }

  let minorBig: bigint;
  if (acc.num === 0n) {
    minorBig = 0n;
  } else if (acc.num > 0n) {
    minorBig = (2n * acc.num * 100n + acc.den) / (2n * acc.den);
  } else {
    minorBig = -((2n * -acc.num * 100n + acc.den) / (2n * acc.den));
  }

  const absMinor = minorBig < 0n ? -minorBig : minorBig;
  if (absMinor > MAX_NUMPAD_MINOR_BIG) {
    return { ok: false, reason: "overflow" };
  }

  return { ok: true, minorBig };
}

export function applyCalculatorKey(prev: string, rawKey: string): string {
  const key = normalizeCalculatorKey(rawKey);
  if (key === "⌫") {
    return prev.slice(0, -1);
  }

  if (isCalculatorOperator(key)) {
    if (!prev) {
      return prev;
    }
    const lastChar = prev[prev.length - 1];
    if (isCalculatorOperator(lastChar)) {
      return prev.slice(0, -1) + key;
    }
    if (
      prev.length >= MAX_EXPRESSION_LENGTH ||
      countExpressionOperands(prev) >= MAX_EXPRESSION_OPERANDS
    ) {
      return prev;
    }
    const cleaned = lastChar === "." ? prev.slice(0, -1) : prev;
    if (!cleaned) {
      return prev;
    }
    return cleaned + key;
  }

  if (key === ".") {
    if (prev.length >= MAX_EXPRESSION_LENGTH) {
      return prev;
    }
    const { prefix, current } = splitAtLastOperator(prev);
    if (current.includes(".")) {
      return prev;
    }
    const nextCurrent = `${current || "0"}.`;
    if (prefix.length + nextCurrent.length > MAX_EXPRESSION_LENGTH) {
      return prev;
    }
    return prefix + nextCurrent;
  }

  if (!/^[0-9]$/.test(key)) {
    return prev;
  }

  if (prev.length >= MAX_EXPRESSION_LENGTH) {
    return prev;
  }
  const { prefix, current } = splitAtLastOperator(prev);
  const nextCurrent = applyNumpadKey(current, key);
  if (prefix.length + nextCurrent.length > MAX_EXPRESSION_LENGTH) {
    return prev;
  }
  return prefix + nextCurrent;
}

export function formatCalculatorExpression(buf: string): string {
  if (!buf) {
    return "0";
  }
  if (!hasCalculatorExpression(buf)) {
    return formatNumpadBuffer(buf);
  }
  const tokens = buf.match(EXPRESSION_TOKEN_REGEX);
  if (!tokens || tokens.length === 0) {
    return formatNumpadBuffer(buf);
  }
  let out = "";
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (isCalculatorOperator(token)) {
      const symbol = CALCULATOR_OPERATOR_LABELS[token];
      out += i === tokens.length - 1 ? ` ${symbol}` : ` ${symbol} `;
    } else {
      out += formatNumpadBuffer(token);
    }
  }
  return out;
}

export function evaluateCalculatorExpression(
  buf: string
): CalculatorEvalResult {
  const result = evalExpressionToMinorBig(buf);
  if (!result.ok) {
    switch (result.reason) {
      case "empty":
        return {
          ok: false,
          reason: "empty",
          message: "Enter a positive amount.",
        };
      case "divide_by_zero":
        return {
          ok: false,
          reason: "divide_by_zero",
          message: "Can't divide by zero.",
        };
      case "overflow":
        return {
          ok: false,
          reason: "overflow",
          message: "Amount is too large.",
        };
      case "invalid":
        return {
          ok: false,
          reason: "invalid",
          message: "Enter a valid expression.",
        };
    }
  }

  if (result.minorBig <= 0n) {
    return {
      ok: false,
      reason: "non_positive",
      message: "Amount must be greater than 0.",
    };
  }

  const amountMinor = Number(result.minorBig);
  return {
    ok: true,
    amountMinor,
    formattedBuffer: minorToNumpadBuffer(amountMinor),
  };
}

export function previewCalculatorExpression(
  buf: string
): CalculatorPreviewResult {
  const trimmed = buf.trim();
  if (!trimmed || !hasCalculatorExpression(trimmed)) {
    return { kind: "none" };
  }
  const lastChar = trimmed[trimmed.length - 1];
  if (isCalculatorOperator(lastChar)) {
    return { kind: "none" };
  }

  const result = evalExpressionToMinorBig(trimmed);
  if (!result.ok) {
    if (result.reason === "divide_by_zero") {
      return {
        kind: "error",
        reason: "divide_by_zero",
        message: "Can't divide by zero.",
      };
    }
    if (result.reason === "overflow") {
      return {
        kind: "error",
        reason: "overflow",
        message: "Amount is too large.",
      };
    }
    return { kind: "none" };
  }

  const signedMinor = Number(result.minorBig);
  return {
    kind: "value",
    signedMinor,
    isNegative: result.minorBig < 0n,
  };
}

export function minorToNumpadBuffer(amountMinor: number): string {
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) {
    return "";
  }
  if (amountMinor % 100 === 0) {
    return String(Math.trunc(amountMinor / 100));
  }
  return minorUnitsToEditableString(amountMinor);
}

export function parseNumpadBufferToMinor(buf: string): number | null {
  const trimmed = buf.trim();
  if (!trimmed || /^0+(\.0*)?$/.test(trimmed)) {
    return 0;
  }
  const normalized = trimmed.endsWith(".") ? trimmed.slice(0, -1) : trimmed;
  return parseAmountToMinorUnits(normalized);
}

export function formatNumpadBuffer(buf: string): string {
  if (!buf) {
    return "0";
  }
  const [whole, frac] = buf.split(".");
  const grouped = formatIndianInteger(whole || "0");
  return buf.includes(".") ? `${grouped}.${frac ?? ""}` : grouped;
}

export function applyNumpadKey(prev: string, key: string): string {
  if (key === "⌫") {
    return prev.slice(0, -1);
  }
  if (key === ".") {
    if (prev.includes(".")) {
      return prev;
    }
    return `${prev || "0"}.`;
  }
  if (!/^[0-9]$/.test(key)) {
    return prev;
  }

  const dotIdx = prev.indexOf(".");
  if (dotIdx !== -1) {
    if (prev.slice(dotIdx + 1).length >= 2) {
      return prev;
    }
    return prev + key;
  }

  if (prev === "0") {
    return key;
  }
  if (prev.length >= MAX_NUMPAD_INTEGER_DIGITS) {
    return prev;
  }
  return prev + key;
}

export function sanitizeProductAmountInput(raw: string): string {
  const cleaned = raw.replace(/[^0-9.]/g, "");
  if (!cleaned) {
    return "";
  }
  const dotIdx = cleaned.indexOf(".");
  if (dotIdx === -1) {
    return cleaned.slice(0, MAX_NUMPAD_INTEGER_DIGITS);
  }
  const rawWhole = cleaned.slice(0, dotIdx).slice(0, MAX_NUMPAD_INTEGER_DIGITS);
  const whole = rawWhole.length > 0 ? rawWhole : "0";
  const frac = cleaned
    .slice(dotIdx + 1)
    .replace(/\./g, "")
    .slice(0, 2);
  return `${whole}.${frac}`;
}

export function applyQuickAmountPreset(
  prevBuf: string,
  addRupees: number
): string {
  if (!Number.isSafeInteger(addRupees) || addRupees <= 0) {
    return prevBuf;
  }
  if (hasCalculatorExpression(prevBuf)) {
    const evalResult = evalExpressionToMinorBig(prevBuf);
    if (!evalResult.ok || evalResult.minorBig < 0n) {
      return prevBuf;
    }
    const nextMinorBig = evalResult.minorBig + BigInt(addRupees) * 100n;
    if (nextMinorBig > MAX_NUMPAD_MINOR_BIG) {
      return prevBuf;
    }
    return minorToNumpadBuffer(Number(nextMinorBig));
  }
  const currentMinor = parseNumpadBufferToMinor(prevBuf) ?? 0;
  const nextMinor = currentMinor + addRupees * 100;
  if (!Number.isSafeInteger(nextMinor) || nextMinor > MAX_NUMPAD_MINOR) {
    return prevBuf;
  }
  return minorToNumpadBuffer(nextMinor);
}
