export type AccountGroup = "method" | "bank";

export type AccountIconKey =
  | "gpay"
  | "phonepe"
  | "paytm"
  | "upi-lite"
  | "cash"
  | "credit-card"
  | "debit-card"
  | "hdfc"
  | "sbi"
  | "icici"
  | "axis"
  | "kotak"
  | "federal"
  | "canara";

export interface AccountPreset {
  label: string;
  badge: string;
  iconKey: AccountIconKey;
  group: AccountGroup;
  isGpayTone?: boolean;
}

export const MAX_CUSTOM_ACCOUNT_LENGTH = 32;
export const DEFAULT_ONBOARDING_ACCOUNTS: readonly string[] = ["GPay"];

export const PAYMENT_METHOD_PRESETS: readonly AccountPreset[] = [
  { label: "GPay", badge: "G", iconKey: "gpay", group: "method", isGpayTone: true },
  { label: "PhonePe", badge: "P", iconKey: "phonepe", group: "method" },
  { label: "Paytm", badge: "P", iconKey: "paytm", group: "method" },
  { label: "UPI Lite", badge: "U", iconKey: "upi-lite", group: "method", isGpayTone: true },
  { label: "Cash", badge: "₹", iconKey: "cash", group: "method" },
  { label: "Credit Card", badge: "C", iconKey: "credit-card", group: "method" },
  { label: "Debit Card", badge: "D", iconKey: "debit-card", group: "method" },
];

export const BANK_ACCOUNT_PRESETS: readonly AccountPreset[] = [
  { label: "HDFC Bank", badge: "H", iconKey: "hdfc", group: "bank" },
  { label: "SBI", badge: "S", iconKey: "sbi", group: "bank" },
  { label: "ICICI Bank", badge: "I", iconKey: "icici", group: "bank" },
  { label: "Axis Bank", badge: "A", iconKey: "axis", group: "bank" },
  { label: "Kotak Bank", badge: "K", iconKey: "kotak", group: "bank" },
  { label: "Federal Bank", badge: "F", iconKey: "federal", group: "bank" },
  { label: "Canara Bank", badge: "C", iconKey: "canara", group: "bank" },
];

export const ALL_ACCOUNT_PRESETS: readonly AccountPreset[] = [
  ...PAYMENT_METHOD_PRESETS,
  ...BANK_ACCOUNT_PRESETS,
];

const PRESET_BY_LOWER = new Map<string, AccountPreset>(
  ALL_ACCOUNT_PRESETS.map((preset) => [preset.label.toLowerCase(), preset])
);

export function normalizeAccountLabel(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

export function getAccountMeta(label: string): {
  badge: string;
  isGpayTone: boolean;
} {
  const normalized = normalizeAccountLabel(label);
  const preset = PRESET_BY_LOWER.get(normalized.toLowerCase());
  if (preset) {
    return {
      badge: preset.badge,
      isGpayTone: Boolean(preset.isGpayTone),
    };
  }
  if (normalized.toLowerCase() === "card") {
    return { badge: "C", isGpayTone: false };
  }
  const firstSymbol = Array.from(normalized)[0] ?? "A";
  return {
    badge: firstSymbol.toUpperCase(),
    isGpayTone: false,
  };
}

export function getAccountIconKey(label: string): AccountIconKey | null {
  const normalized = normalizeAccountLabel(label);
  if (!normalized) {
    return null;
  }
  const lower = normalized.toLowerCase();
  const preset = PRESET_BY_LOWER.get(lower);
  if (preset) {
    return preset.iconKey;
  }
  if (lower === "card") {
    return "debit-card";
  }
  return null;
}

export function sanitizeAccountList(rawList: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of rawList) {
    if (typeof raw !== "string") {
      continue;
    }
    const normalized = normalizeAccountLabel(raw);
    if (!normalized || normalized.length > MAX_CUSTOM_ACCOUNT_LENGTH) {
      continue;
    }
    const preset = PRESET_BY_LOWER.get(normalized.toLowerCase());
    const canonical = preset ? preset.label : normalized;
    const key = canonical.toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(canonical);
  }

  return result;
}

export function toggleAccountSelection(
  selected: readonly string[],
  label: string
): string[] {
  const normalized = normalizeAccountLabel(label);
  if (!normalized) {
    return [...selected];
  }
  const lower = normalized.toLowerCase();
  const exists = selected.some(
    (item) => normalizeAccountLabel(item).toLowerCase() === lower
  );
  if (exists) {
    return selected.filter(
      (item) => normalizeAccountLabel(item).toLowerCase() !== lower
    );
  }
  const preset = PRESET_BY_LOWER.get(lower);
  return [...selected, preset ? preset.label : normalized];
}

export function addCustomAccount(
  selected: readonly string[],
  rawInput: string
): { selected: string[]; addedLabel: string | null; error: string | null } {
  const normalized = normalizeAccountLabel(rawInput);
  if (!normalized) {
    return {
      selected: [...selected],
      addedLabel: null,
      error: "Enter an account or bank name.",
    };
  }
  if (normalized.length > MAX_CUSTOM_ACCOUNT_LENGTH) {
    return {
      selected: [...selected],
      addedLabel: null,
      error: `Keep account names under ${MAX_CUSTOM_ACCOUNT_LENGTH} characters.`,
    };
  }

  const lower = normalized.toLowerCase();
  const preset = PRESET_BY_LOWER.get(lower);
  const canonical = preset ? preset.label : normalized;

  if (
    selected.some(
      (item) => normalizeAccountLabel(item).toLowerCase() === lower
    )
  ) {
    return {
      selected: [...selected],
      addedLabel: null,
      error: `"${canonical}" is already selected.`,
    };
  }

  return {
    selected: [...selected, canonical],
    addedLabel: canonical,
    error: null,
  };
}

export function parseStoredAccounts(rawJson: string | null): string[] {
  if (!rawJson) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return sanitizeAccountList(
      parsed.filter((item): item is string => typeof item === "string")
    );
  } catch {
    return [];
  }
}

export function serializeStoredAccounts(accounts: readonly string[]): string {
  return JSON.stringify(sanitizeAccountList(accounts));
}
