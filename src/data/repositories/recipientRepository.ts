import type { RecipientRecord, SqliteExecutor } from "@/data/db/types";
import {
  cleanRecipientDisplayName,
  normalizeRecipientName,
} from "@/features/parser/normalizer";

interface RecipientRow {
  id: number;
  normalized_name: string;
  display_name: string;
  category_id: number | null;
  last_seen_at: number;
}

export interface UncategorizedRecipientSummary extends RecipientRecord {
  transactionCount: number;
  totalAmountMinor: number;
}

export interface LearnedRecipientSummary extends RecipientRecord {
  categoryName: string;
  categoryColor: string | null;
  categoryIcon: string | null;
  transactionCount: number;
}

export interface RecipientSummary extends RecipientRecord {
  categoryName: string | null;
  categoryColor: string | null;
  transactionCount: number;
}

interface UncategorizedRecipientRow extends RecipientRow {
  transaction_count: number;
  total_amount_minor: number;
}

interface LearnedRecipientRow extends RecipientRow {
  category_name: string;
  category_color: string | null;
  category_icon: string | null;
  transaction_count: number;
}

interface RecipientSummaryRow extends RecipientRow {
  category_name: string | null;
  category_color: string | null;
  transaction_count: number;
}

function mapRecipientRow(row: RecipientRow): RecipientRecord {
  return {
    id: row.id,
    normalizedName: row.normalized_name,
    displayName: row.display_name,
    categoryId: row.category_id,
    lastSeenAt: row.last_seen_at,
  };
}

export function getRecipientById(
  db: SqliteExecutor,
  id: number
): RecipientRecord | null {
  const row = db.getFirstSync<RecipientRow>(
    `SELECT id, normalized_name, display_name, category_id, last_seen_at
     FROM recipients
     WHERE id = ?`,
    [id]
  );
  return row ? mapRecipientRow(row) : null;
}

export function getRecipientByNormalizedName(
  db: SqliteExecutor,
  normalizedName: string
): RecipientRecord | null {
  const row = db.getFirstSync<RecipientRow>(
    `SELECT id, normalized_name, display_name, category_id, last_seen_at
     FROM recipients
     WHERE normalized_name = ?`,
    [normalizedName]
  );
  return row ? mapRecipientRow(row) : null;
}

export function upsertRecipient(
  db: SqliteExecutor,
  input: {
    displayName: string;
    seenAtMs: number;
  }
): RecipientRecord {
  const cleanedDisplay = cleanRecipientDisplayName(input.displayName);
  const normalizedName = normalizeRecipientName(cleanedDisplay);

  if (!normalizedName) {
    throw new Error("Recipient name cannot be empty");
  }

  const existing = getRecipientByNormalizedName(db, normalizedName);
  if (existing) {
    const nextLastSeen = Math.max(existing.lastSeenAt, input.seenAtMs);
    db.runSync(
      `UPDATE recipients
       SET display_name = ?, last_seen_at = ?
       WHERE id = ?`,
      [cleanedDisplay, nextLastSeen, existing.id]
    );
    return {
      ...existing,
      displayName: cleanedDisplay,
      lastSeenAt: nextLastSeen,
    };
  }

  const result = db.runSync(
    `INSERT INTO recipients (normalized_name, display_name, category_id, last_seen_at)
     VALUES (?, ?, NULL, ?)`,
    [normalizedName, cleanedDisplay, input.seenAtMs]
  );

  const created = getRecipientById(db, result.lastInsertRowId);
  if (!created) {
    throw new Error("Failed to read created recipient");
  }
  return created;
}

export function listUncategorizedRecipients(
  db: SqliteExecutor
): UncategorizedRecipientSummary[] {
  const rows = db.getAllSync<UncategorizedRecipientRow>(
    `SELECT
       r.id,
       r.normalized_name,
       r.display_name,
       r.category_id,
       r.last_seen_at,
       COUNT(t.id) AS transaction_count,
       COALESCE(SUM(t.amount_minor), 0) AS total_amount_minor
     FROM recipients r
     INNER JOIN transactions t
       ON t.recipient_id = r.id AND t.category_id IS NULL
     WHERE r.category_id IS NULL
     GROUP BY r.id
     ORDER BY r.last_seen_at DESC`
  );

  return rows.map((row) => ({
    ...mapRecipientRow(row),
    transactionCount: row.transaction_count,
    totalAmountMinor: row.total_amount_minor,
  }));
}

export function listLearnedRecipients(
  db: SqliteExecutor
): LearnedRecipientSummary[] {
  const rows = db.getAllSync<LearnedRecipientRow>(
    `SELECT
       r.id,
       r.normalized_name,
       r.display_name,
       r.category_id,
       r.last_seen_at,
       c.name AS category_name,
       c.color AS category_color,
       c.icon AS category_icon,
       COUNT(t.id) AS transaction_count
     FROM recipients r
     INNER JOIN categories c ON c.id = r.category_id
     LEFT JOIN transactions t ON t.recipient_id = r.id
     WHERE r.category_id IS NOT NULL
     GROUP BY r.id
     ORDER BY r.last_seen_at DESC`
  );

  return rows.map((row) => ({
    ...mapRecipientRow(row),
    categoryName: row.category_name,
    categoryColor: row.category_color,
    categoryIcon: row.category_icon,
    transactionCount: row.transaction_count,
  }));
}

export function listRecipientsWithStats(
  db: SqliteExecutor
): RecipientSummary[] {
  const rows = db.getAllSync<RecipientSummaryRow>(
    `SELECT
       r.id,
       r.normalized_name,
       r.display_name,
       r.category_id,
       r.last_seen_at,
       c.name AS category_name,
       c.color AS category_color,
       COUNT(t.id) AS transaction_count
     FROM recipients r
     LEFT JOIN categories c ON c.id = r.category_id
     LEFT JOIN transactions t ON t.recipient_id = r.id
     GROUP BY r.id
     ORDER BY r.last_seen_at DESC, transaction_count DESC`
  );

  return rows.map((row) => ({
    ...mapRecipientRow(row),
    categoryName: row.category_name,
    categoryColor: row.category_color,
    transactionCount: row.transaction_count,
  }));
}

/**
 * Learns a recipient-to-category mapping locally and backfills all existing
 * uncategorized transactions for that recipient.
 */
export function assignRecipientCategory(
  db: SqliteExecutor,
  recipientId: number,
  categoryId: number | null
): { recipient: RecipientRecord | null; backfilledCount: number } {
  return db.withTransactionSync(() => {
    const existing = getRecipientById(db, recipientId);
    if (!existing) {
      return { recipient: null, backfilledCount: 0 };
    }

    db.runSync(
      `UPDATE recipients
       SET category_id = ?
       WHERE id = ?`,
      [categoryId, recipientId]
    );

    let backfilledCount = 0;
    if (categoryId !== null) {
      const updateResult = db.runSync(
        `UPDATE transactions
         SET category_id = ?
         WHERE recipient_id = ? AND category_id IS NULL`,
        [categoryId, recipientId]
      );
      backfilledCount = updateResult.changes;
    }

    return {
      recipient: getRecipientById(db, recipientId),
      backfilledCount,
    };
  });
}
