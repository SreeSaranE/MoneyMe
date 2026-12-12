import type {
  AppSettings,
  SqliteExecutor,
  ThemePreference,
} from "@/data/db/types";

const THEME_MODE_KEY = "theme_mode";
const DISPLAY_NAME_KEY = "display_name";

function isThemePreference(value: string | null): value is ThemePreference {
  return value === "system" || value === "light" || value === "dark";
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

export function getAppSettings(db: SqliteExecutor): AppSettings {
  const rows = db.getAllSync<{ key: string; value: string }>(
    "SELECT key, value FROM app_settings WHERE key IN (?, ?)",
    [THEME_MODE_KEY, DISPLAY_NAME_KEY]
  );
  const byKey = new Map<string, string>();
  for (const row of rows) {
    byKey.set(row.key, row.value);
  }

  const rawTheme = byKey.get(THEME_MODE_KEY) ?? null;
  const rawName = byKey.get(DISPLAY_NAME_KEY) ?? null;

  return {
    themeMode: isThemePreference(rawTheme) ? rawTheme : "system",
    displayName: rawName ?? "",
  };
}

export function setThemeMode(
  db: SqliteExecutor,
  mode: ThemePreference
): ThemePreference {
  setSetting(db, THEME_MODE_KEY, mode);
  return mode;
}

export function setDisplayName(db: SqliteExecutor, name: string): string {
  const trimmed = name.trim();
  setSetting(db, DISPLAY_NAME_KEY, trimmed);
  return trimmed;
}
