import type { TransactionDirection } from "@/features/parser/types";
import type { SqliteExecutor } from "./types";

export interface DefaultCategorySeed {
  name: string;
  direction: TransactionDirection;
  color: string;
  icon: string;
}

export const DEFAULT_CATEGORIES: readonly DefaultCategorySeed[] = [
  { name: "Food & Dining", direction: "debit", color: "#EA580C", icon: "utensils" },
  { name: "Groceries", direction: "debit", color: "#16A34A", icon: "shopping-basket" },
  { name: "Transport", direction: "debit", color: "#2563EB", icon: "car" },
  { name: "Shopping", direction: "debit", color: "#9333EA", icon: "shopping-bag" },
  { name: "Bills & Utilities", direction: "debit", color: "#CA8A04", icon: "zap" },
  { name: "Health", direction: "debit", color: "#DC2626", icon: "heart-pulse" },
  { name: "Entertainment", direction: "debit", color: "#DB2777", icon: "film" },
  { name: "Transfers", direction: "debit", color: "#0891B2", icon: "arrow-left-right" },
  { name: "Other", direction: "debit", color: "#64748B", icon: "tag" },
];

export const DEFAULT_INCOME_CATEGORIES: readonly DefaultCategorySeed[] = [
  { name: "Salary", direction: "credit", color: "#16A34A", icon: "briefcase" },
  { name: "Pocket Money", direction: "credit", color: "#0891B2", icon: "wallet" },
  { name: "Dividend", direction: "credit", color: "#2563EB", icon: "trending-up" },
  { name: "Refunds", direction: "credit", color: "#9333EA", icon: "arrow-left-right" },
  { name: "Freelance", direction: "credit", color: "#EA580C", icon: "laptop" },
  { name: "Other", direction: "credit", color: "#64748B", icon: "tag" },
];

export const ALL_DEFAULT_CATEGORIES: readonly DefaultCategorySeed[] = [
  ...DEFAULT_CATEGORIES,
  ...DEFAULT_INCOME_CATEGORIES,
];

const DEFAULT_CATEGORIES_SEEDED_KEY = "default_categories_seeded";
const DEFAULT_INCOME_CATEGORIES_SEEDED_KEY = "default_income_categories_seeded";

function seedDirectionCategories(
  db: SqliteExecutor,
  direction: TransactionDirection,
  defaults: readonly DefaultCategorySeed[],
  settingKey: string,
  nowMs: number
): void {
  const seededFlag = db.getFirstSync<{ value: string }>(
    "SELECT value FROM app_settings WHERE key = ?",
    [settingKey]
  );
  if (seededFlag?.value === "1") {
    return;
  }

  const existing = db.getFirstSync<{ count: number }>(
    "SELECT COUNT(*) AS count FROM categories WHERE direction = ?",
    [direction]
  );
  if ((existing?.count ?? 0) > 0) {
    db.runSync(
      `INSERT INTO app_settings (key, value)
       VALUES (?, '1')
       ON CONFLICT(key) DO UPDATE SET value = '1'`,
      [settingKey]
    );
    return;
  }

  db.withTransactionSync(() => {
    for (const category of defaults) {
      db.runSync(
        `INSERT OR IGNORE INTO categories (name, direction, color, icon, is_default, created_at)
         VALUES (?, ?, ?, ?, 1, ?)`,
        [category.name, category.direction, category.color, category.icon, nowMs]
      );
    }
    db.runSync(
      `INSERT INTO app_settings (key, value)
       VALUES (?, '1')
       ON CONFLICT(key) DO UPDATE SET value = '1'`,
      [settingKey]
    );
  });
}

/**
 * Seeds default expense and income categories idempotently per direction.
 * Existing categories are preserved, and once seeded, deleting all categories
 * for a direction will not re-seed on next launch.
 */
export function seedDefaultCategories(
  db: SqliteExecutor,
  nowMs: number = Date.now()
): void {
  seedDirectionCategories(
    db,
    "debit",
    DEFAULT_CATEGORIES,
    DEFAULT_CATEGORIES_SEEDED_KEY,
    nowMs
  );
  seedDirectionCategories(
    db,
    "credit",
    DEFAULT_INCOME_CATEGORIES,
    DEFAULT_INCOME_CATEGORIES_SEEDED_KEY,
    nowMs
  );
}
