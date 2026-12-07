import type { CategoryRecord, SqliteExecutor } from "@/data/db/types";

interface CategoryRow {
  id: number;
  name: string;
  color: string | null;
  icon: string | null;
  is_default: number;
  created_at: number;
}

function mapCategoryRow(row: CategoryRow): CategoryRecord {
  return {
    id: row.id,
    name: row.name,
    color: row.color,
    icon: row.icon,
    isDefault: row.is_default === 1,
    createdAt: row.created_at,
  };
}

export function listCategories(db: SqliteExecutor): CategoryRecord[] {
  const rows = db.getAllSync<CategoryRow>(
    `SELECT id, name, color, icon, is_default, created_at
     FROM categories
     ORDER BY name COLLATE NOCASE ASC`
  );
  return rows.map(mapCategoryRow);
}

export function getCategoryById(
  db: SqliteExecutor,
  id: number
): CategoryRecord | null {
  const row = db.getFirstSync<CategoryRow>(
    `SELECT id, name, color, icon, is_default, created_at
     FROM categories
     WHERE id = ?`,
    [id]
  );
  return row ? mapCategoryRow(row) : null;
}

export function getCategoryByName(
  db: SqliteExecutor,
  name: string
): CategoryRecord | null {
  const trimmed = name.trim();
  if (!trimmed) {
    return null;
  }
  const row = db.getFirstSync<CategoryRow>(
    `SELECT id, name, color, icon, is_default, created_at
     FROM categories
     WHERE lower(name) = lower(?)`,
    [trimmed]
  );
  return row ? mapCategoryRow(row) : null;
}

export function createCategory(
  db: SqliteExecutor,
  input: {
    name: string;
    color?: string | null;
    icon?: string | null;
    createdAt?: number;
  }
): CategoryRecord {
  const trimmedName = input.name.trim();
  if (!trimmedName) {
    throw new Error("Category name cannot be empty");
  }

  const createdAt = input.createdAt ?? Date.now();
  const result = db.runSync(
    `INSERT INTO categories (name, color, icon, is_default, created_at)
     VALUES (?, ?, ?, 0, ?)`,
    [trimmedName, input.color ?? null, input.icon ?? null, createdAt]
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

  const nextColor = patch.color !== undefined ? patch.color : existing.color;
  const nextIcon = patch.icon !== undefined ? patch.icon : existing.icon;

  db.runSync(
    `UPDATE categories
     SET name = ?, color = ?, icon = ?
     WHERE id = ?`,
    [nextName, nextColor, nextIcon, id]
  );

  return getCategoryById(db, id);
}

export function deleteCategory(db: SqliteExecutor, id: number): boolean {
  const result = db.runSync("DELETE FROM categories WHERE id = ?", [id]);
  return result.changes > 0;
}
