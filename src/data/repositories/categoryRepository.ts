import type {
  CategoryRecord,
  SqliteBindValue,
  SqliteExecutor,
} from "@/data/db/types";
import { pruneUnreferencedZeroTxRecipients } from "@/data/repositories/recipientCleanup";
import type { CashflowDirection } from "@/features/parser/types";

interface CategoryRow {
  id: number;
  name: string;
  direction: CashflowDirection;
  color: string | null;
  icon: string | null;
  is_default: number;
  created_at: number;
}

function mapCategoryRow(row: CategoryRow): CategoryRecord {
  return {
    id: row.id,
    name: row.name,
    direction: row.direction,
    color: row.color,
    icon: row.icon,
    isDefault: row.is_default === 1,
    createdAt: row.created_at,
  };
}

export function listCategories(
  db: SqliteExecutor,
  options?: { direction?: CashflowDirection }
): CategoryRecord[] {
  const params: SqliteBindValue[] = [];
  const whereClause = options?.direction ? "WHERE direction = ?" : "";
  if (options?.direction) {
    params.push(options.direction);
  }

  const rows = db.getAllSync<CategoryRow>(
    `SELECT id, name, direction, color, icon, is_default, created_at
     FROM categories
     ${whereClause}
     ORDER BY name COLLATE NOCASE ASC`,
    params
  );
  return rows.map(mapCategoryRow);
}

export function getCategoryById(
  db: SqliteExecutor,
  id: number
): CategoryRecord | null {
  const row = db.getFirstSync<CategoryRow>(
    `SELECT id, name, direction, color, icon, is_default, created_at
     FROM categories
     WHERE id = ?`,
    [id]
  );
  return row ? mapCategoryRow(row) : null;
}

export function getCategoryByName(
  db: SqliteExecutor,
  name: string,
  direction?: CashflowDirection
): CategoryRecord | null {
  const trimmed = name.trim();
  if (!trimmed) {
    return null;
  }

  if (direction) {
    const row = db.getFirstSync<CategoryRow>(
      `SELECT id, name, direction, color, icon, is_default, created_at
       FROM categories
       WHERE direction = ? AND lower(name) = lower(?)
       ORDER BY id ASC`,
      [direction, trimmed]
    );
    if (row) {
      return mapCategoryRow(row);
    }
    const lower = trimmed.toLowerCase();
    return (
      listCategories(db, { direction }).find(
        (cat) => cat.name.trim().toLowerCase() === lower
      ) ?? null
    );
  }

  const row = db.getFirstSync<CategoryRow>(
    `SELECT id, name, direction, color, icon, is_default, created_at
     FROM categories
     WHERE lower(name) = lower(?)
     ORDER BY CASE direction WHEN 'debit' THEN 0 ELSE 1 END, id ASC`,
    [trimmed]
  );
  if (row) {
    return mapCategoryRow(row);
  }
  const lower = trimmed.toLowerCase();
  const matches = listCategories(db).filter(
    (cat) => cat.name.trim().toLowerCase() === lower
  );
  return (
    matches.find((cat) => cat.direction === "debit") ?? matches[0] ?? null
  );
}

export function createCategory(
  db: SqliteExecutor,
  input: {
    name: string;
    direction?: CashflowDirection;
    color?: string | null;
    icon?: string | null;
    createdAt?: number;
  }
): CategoryRecord {
  const trimmedName = input.name.trim();
  if (!trimmedName) {
    throw new Error("Category name cannot be empty");
  }
  const direction: CashflowDirection = input.direction ?? "debit";
  if (getCategoryByName(db, trimmedName, direction)) {
    throw new Error(`Category "${trimmedName}" already exists`);
  }

  const color = input.color?.trim() ? input.color.trim() : null;
  const icon = input.icon?.trim() ? input.icon.trim() : null;
  const createdAt = input.createdAt ?? Date.now();
  const result = db.runSync(
    `INSERT INTO categories (name, direction, color, icon, is_default, created_at)
     VALUES (?, ?, ?, ?, 0, ?)`,
    [trimmedName, direction, color, icon, createdAt]
  );

  const created = getCategoryById(db, result.lastInsertRowId);
  if (!created) {
    throw new Error("Failed to read created category");
  }
  return created;
}

export function updateCategory(
  db: SqliteExecutor,
  id: number,
  patch: {
    name?: string;
    direction?: CashflowDirection;
    color?: string | null;
    icon?: string | null;
  }
): CategoryRecord | null {
  const existing = getCategoryById(db, id);
  if (!existing) {
    return null;
  }

  const nextName =
    patch.name !== undefined ? patch.name.trim() : existing.name;
  if (!nextName) {
    throw new Error("Category name cannot be empty");
  }
  const nextDirection = patch.direction ?? existing.direction;
  const duplicate = getCategoryByName(db, nextName, nextDirection);
  if (duplicate && duplicate.id !== id) {
    throw new Error(`Category "${nextName}" already exists`);
  }

  const nextColor =
    patch.color !== undefined
      ? patch.color?.trim()
        ? patch.color.trim()
        : null
      : existing.color;
  const nextIcon =
    patch.icon !== undefined
      ? patch.icon?.trim()
        ? patch.icon.trim()
        : null
      : existing.icon;

  return db.withTransactionSync(() => {
    db.runSync(
      `UPDATE categories
       SET name = ?, direction = ?, color = ?, icon = ?
       WHERE id = ?`,
      [nextName, nextDirection, nextColor, nextIcon, id]
    );

    if (nextDirection !== existing.direction) {
      db.runSync(
        "UPDATE recipients SET category_id = NULL WHERE category_id = ?",
        [id]
      );
      db.runSync(
        "UPDATE recipients SET credit_category_id = NULL WHERE credit_category_id = ?",
        [id]
      );
      db.runSync(
        "UPDATE transactions SET category_id = NULL WHERE category_id = ? AND direction != ?",
        [id, nextDirection]
      );
      pruneUnreferencedZeroTxRecipients(db);
    }

    return getCategoryById(db, id);
  });
}

export function deleteCategory(db: SqliteExecutor, id: number): boolean {
  return db.withTransactionSync(() => {
    const result = db.runSync("DELETE FROM categories WHERE id = ?", [id]);
    if (result.changes === 0) {
      return false;
    }
    pruneUnreferencedZeroTxRecipients(db);
    return true;
  });
}
