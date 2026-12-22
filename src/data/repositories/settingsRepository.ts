import { TRANSACTION_ACCOUNTS, type SqliteExecutor } from "@/data/db/types";
import {
  parseStoredAccounts,
  sanitizeAccountList,
  serializeStoredAccounts,
} from "@/features/onboarding/accountsCatalog";
import { sanitizeUserName } from "@/features/onboarding/userName";

const ONBOARDING_COMPLETED_KEY = "onboarding_completed";
const SELECTED_ACCOUNTS_KEY = "selected_accounts";
const USER_NAME_KEY = "user_name";
const HIDE_BALANCE_ON_STARTUP_KEY = "hide_amounts";
const LAST_BACKUP_AT_KEY = "last_backup_at";
const THEME_PREFERENCE_KEY = "theme_preference";

export type ThemePreference = "system" | "light" | "dark";

export interface OnboardingPersistenceState {
  onboardingCompleted: boolean;
  selectedAccounts: string[];
  userName: string;
}

export function getSetting(db: SqliteExecutor, key: string): string | null {
  const row = db.getFirstSync<{ value: string }>(
    "SELECT value FROM app_settings WHERE key = ?",
    [key]
  );
  return row ? row.value : null;
}

export function setSetting(
  db: SqliteExecutor,
  key: string,
  value: string
): void {
  db.runSync(
    `INSERT INTO app_settings (key, value)
     VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [key, value]
  );
}

export function getOnboardingState(
  db: SqliteExecutor
): OnboardingPersistenceState {
  const rows = db.getAllSync<{ key: string; value: string }>(
    "SELECT key, value FROM app_settings WHERE key IN (?, ?, ?)",
    [ONBOARDING_COMPLETED_KEY, SELECTED_ACCOUNTS_KEY, USER_NAME_KEY]
  );
  const byKey = new Map<string, string>();
  for (const row of rows) {
    byKey.set(row.key, row.value);
  }

  return {
    onboardingCompleted: byKey.get(ONBOARDING_COMPLETED_KEY) === "1",
    selectedAccounts: parseStoredAccounts(
      byKey.get(SELECTED_ACCOUNTS_KEY) ?? null
    ),
    userName: sanitizeUserName(byKey.get(USER_NAME_KEY)),
  };
}

export function saveSelectedAccounts(
  db: SqliteExecutor,
  accounts: readonly string[]
): string[] {
  const cleaned = sanitizeAccountList(accounts);
  const next = cleaned.length > 0 ? cleaned : [...TRANSACTION_ACCOUNTS];
  setSetting(db, SELECTED_ACCOUNTS_KEY, serializeStoredAccounts(next));
  return next;
}

export function saveUserName(db: SqliteExecutor, userName: string): string {
  const cleaned = sanitizeUserName(userName);
  setSetting(db, USER_NAME_KEY, cleaned);
  return cleaned;
}

export function completeOnboarding(
  db: SqliteExecutor,
  accounts: readonly string[],
  userName?: string
): OnboardingPersistenceState {
  return db.withTransactionSync(() => {
    const selectedAccounts = saveSelectedAccounts(db, accounts);
    const savedUserName =
      userName !== undefined
        ? saveUserName(db, userName)
        : sanitizeUserName(getSetting(db, USER_NAME_KEY));
    setSetting(db, ONBOARDING_COMPLETED_KEY, "1");
    return {
      onboardingCompleted: true,
      selectedAccounts,
      userName: savedUserName,
    };
  });
}

export function getHideBalanceOnStartup(db: SqliteExecutor): boolean {
  return getSetting(db, HIDE_BALANCE_ON_STARTUP_KEY) === "1";
}

export function saveHideBalanceOnStartup(
  db: SqliteExecutor,
  enabled: boolean
): boolean {
  setSetting(db, HIDE_BALANCE_ON_STARTUP_KEY, enabled ? "1" : "0");
  return enabled;
}

export function getLastBackupAt(db: SqliteExecutor): number | null {
  const raw = getSetting(db, LAST_BACKUP_AT_KEY);
  if (!raw) {
    return null;
  }
  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

export function saveLastBackupAt(
  db: SqliteExecutor,
  epochMs: number = Date.now()
): number {
  const safeMs =
    Number.isFinite(epochMs) && epochMs > 0
      ? Math.trunc(epochMs)
      : Math.trunc(Date.now());
  setSetting(db, LAST_BACKUP_AT_KEY, String(safeMs));
  return safeMs;
}

export function parseThemePreference(
  raw: string | null | undefined
): ThemePreference {
  if (raw === "light" || raw === "dark") {
    return raw;
  }
  return "system";
}

export function getThemePreference(db: SqliteExecutor): ThemePreference {
  return parseThemePreference(getSetting(db, THEME_PREFERENCE_KEY));
}

export function saveThemePreference(
  db: SqliteExecutor,
  preference: ThemePreference
): ThemePreference {
  const sanitized = parseThemePreference(preference);
  setSetting(db, THEME_PREFERENCE_KEY, sanitized);
  return sanitized;
}
