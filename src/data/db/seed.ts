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

/**
 * Seeds default categories idempotently. Existing categories are preserved.
 */
export function seedDefaultCategories(
  db: SqliteExecutor,
  nowMs: number = Date.now()
): void {
  const existing = db.getFirstSync<{ count: number }>(
    "SELECT COUNT(*) AS count FROM categories"
  );
  if ((existing?.count ?? 0) > 0) {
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
  });
}
