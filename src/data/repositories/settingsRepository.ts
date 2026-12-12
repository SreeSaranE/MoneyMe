import type { SqliteExecutor } from "@/data/db/types";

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
