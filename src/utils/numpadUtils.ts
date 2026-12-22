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

export const MAX_NUMPAD_INTEGER_DIGITS = 8;
export const QUICK_AMOUNT_PRESETS = [50, 100, 200, 500] as const;

const MAX_NUMPAD_MINOR = (10 ** MAX_NUMPAD_INTEGER_DIGITS - 1) * 100 + 99;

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
  const currentMinor = parseNumpadBufferToMinor(prevBuf) ?? 0;
  const nextMinor = currentMinor + addRupees * 100;
  if (!Number.isSafeInteger(nextMinor) || nextMinor > MAX_NUMPAD_MINOR) {
    return prevBuf;
  }
  return minorToNumpadBuffer(nextMinor);
}
