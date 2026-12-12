import type { SqliteExecutor } from "./types";

export interface DefaultCategorySeed {
  name: string;
  color: string;
  icon: string;
}

export const DEFAULT_CATEGORIES: readonly DefaultCategorySeed[] = [
  { name: "Food & Dining", color: "#EA580C", icon: "utensils" },
  { name: "Groceries", color: "#16A34A", icon: "shopping-basket" },
  { name: "Transport", color: "#2563EB", icon: "car" },
  { name: "Shopping", color: "#9333EA", icon: "shopping-bag" },
  { name: "Bills & Utilities", color: "#CA8A04", icon: "zap" },
  { name: "Health", color: "#DC2626", icon: "heart-pulse" },
  { name: "Entertainment", color: "#DB2777", icon: "film" },
  { name: "Transfers", color: "#0891B2", icon: "arrow-left-right" },
  { name: "Other", color: "#64748B", icon: "tag" },
];

const DEFAULT_CATEGORIES_SEEDED_KEY = "default_categories_seeded";

/**
 * Seeds default categories idempotently. Existing categories are preserved,
 * and once seeded, deleting all categories will not re-seed on next launch.
 */
export function seedDefaultCategories(
  db: SqliteExecutor,
  nowMs: number = Date.now()
): void {
  const seededFlag = db.getFirstSync<{ value: string }>(
    "SELECT value FROM app_settings WHERE key = ?",
    [DEFAULT_CATEGORIES_SEEDED_KEY]
  );
  if (seededFlag?.value === "1") {
    return;
  }

  const existing = db.getFirstSync<{ count: number }>(
    "SELECT COUNT(*) AS count FROM categories"
  );
  if ((existing?.count ?? 0) > 0) {
    db.runSync(
      `INSERT INTO app_settings (key, value)
       VALUES (?, '1')
       ON CONFLICT(key) DO UPDATE SET value = '1'`,
      [DEFAULT_CATEGORIES_SEEDED_KEY]
    );
    return;
  }

  db.withTransactionSync(() => {
    for (const category of DEFAULT_CATEGORIES) {
      db.runSync(
        `INSERT OR IGNORE INTO categories (name, color, icon, is_default, created_at)
         VALUES (?, ?, ?, 1, ?)`,
        [category.name, category.color, category.icon, nowMs]
      );
    }
    db.runSync(
      `INSERT INTO app_settings (key, value)
       VALUES (?, '1')
       ON CONFLICT(key) DO UPDATE SET value = '1'`,
      [DEFAULT_CATEGORIES_SEEDED_KEY]
    );
  });
}
