import type { RecipientRecord, SqliteExecutor } from "@/data/db/types";
import { getCategoryById } from "@/data/repositories/categoryRepository";
import { pruneUnreferencedZeroTxRecipients } from "@/data/repositories/recipientCleanup";
import {
  cleanRecipientDisplayName,
  isValidTimestampMs,
} from "@/features/parser/normalizer";
import type { CashflowDirection } from "@/features/parser/types";

interface RecipientRow {
  id: number;
  normalized_name: string;
  display_name: string;
  category_id: number | null;
  credit_category_id: number | null;
  last_seen_at: number;
}

export interface UncategorizedRecipientSummary extends RecipientRecord {
  direction: CashflowDirection;
  transactionCount: number;
  totalAmountMinor: number;
}

export interface LearnedRecipientSummary extends RecipientRecord {
  direction: CashflowDirection;
  learnedCategoryId: number;
  categoryName: string;
  categoryColor: string | null;
  categoryIcon: string | null;
  transactionCount: number;
}

export interface RecipientSummary extends RecipientRecord {
  categoryName: string | null;
  categoryColor: string | null;
  creditCategoryName: string | null;
  creditCategoryColor: string | null;
  transactionCount: number;
}

export interface RecipientStatsSnapshot {
  recipients: RecipientSummary[];
  uncategorizedRecipients: UncategorizedRecipientSummary[];
  learnedRecipients: LearnedRecipientSummary[];
  pendingRecipientCount: number;
  pendingTransactionCount: number;
}

interface UncategorizedRecipientRow extends RecipientRow {
  direction: CashflowDirection;
  transaction_count: number;
  total_amount_minor: number;
}

interface LearnedRecipientRow extends RecipientRow {
  direction: CashflowDirection;
  learned_category_id: number;
  category_name: string;
  category_color: string | null;
  category_icon: string | null;
  transaction_count: number;
}

interface RecipientSummaryRow extends RecipientRow {
  category_name: string | null;
  category_color: string | null;
  credit_category_name: string | null;
  credit_category_color: string | null;
  transaction_count: number;
}

interface RecipientStatsSnapshotRow extends RecipientRow {
  category_name: string | null;
  category_color: string | null;
  category_icon: string | null;
  credit_category_name: string | null;
  credit_category_color: string | null;
  credit_category_icon: string | null;
  transaction_count: number;
  debit_tx_count: number;
  credit_tx_count: number;
  debit_uncat_count: number;
  debit_uncat_total_minor: number;
  credit_uncat_count: number;
  credit_uncat_total_minor: number;
}

function mapRecipientRow(row: RecipientRow): RecipientRecord {
  return {
    id: row.id,
    normalizedName: row.normalized_name,
    displayName: row.display_name,
    categoryId: row.category_id,
    creditCategoryId: row.credit_category_id,
    lastSeenAt: row.last_seen_at,
  };
}

function compareByRecencyDirectionAndId(
  a: { lastSeenAt: number; direction: CashflowDirection; id: number },
  b: { lastSeenAt: number; direction: CashflowDirection; id: number }
): number {
  return (
    b.lastSeenAt - a.lastSeenAt ||
    (a.direction === b.direction ? 0 : a.direction === "debit" ? -1 : 1) ||
    a.id - b.id
  );
}

export function getRecipientById(
  db: SqliteExecutor,
  id: number
): RecipientRecord | null {
  const row = db.getFirstSync<RecipientRow>(
    `SELECT id, normalized_name, display_name, category_id, credit_category_id, last_seen_at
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
    `SELECT id, normalized_name, display_name, category_id, credit_category_id, last_seen_at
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
  if (!isValidTimestampMs(input.seenAtMs)) {
    throw new Error("Recipient seenAtMs must be a valid epoch timestamp");
  }

  const cleanedDisplay = cleanRecipientDisplayName(input.displayName);
  const normalizedName = cleanedDisplay.toLowerCase();

  if (!normalizedName) {
    throw new Error("Recipient name cannot be empty");
  }

  const existing = getRecipientByNormalizedName(db, normalizedName);
  if (existing) {
    const isNewerOrSame = input.seenAtMs >= existing.lastSeenAt;
    const nextLastSeen = isNewerOrSame ? input.seenAtMs : existing.lastSeenAt;
    const nextDisplay = isNewerOrSame ? cleanedDisplay : existing.displayName;
    if (
      nextLastSeen !== existing.lastSeenAt ||
      nextDisplay !== existing.displayName
    ) {
      db.runSync(
        `UPDATE recipients
         SET display_name = ?, last_seen_at = ?
         WHERE id = ?`,
        [nextDisplay, nextLastSeen, existing.id]
      );
    }
    return {
      ...existing,
      displayName: nextDisplay,
      lastSeenAt: nextLastSeen,
    };
  }

  const result = db.runSync(
    `INSERT INTO recipients (normalized_name, display_name, category_id, credit_category_id, last_seen_at)
     VALUES (?, ?, NULL, NULL, ?)`,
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
       r.credit_category_id,
       r.last_seen_at,
       t.direction,
       COUNT(t.id) AS transaction_count,
       COALESCE(SUM(t.amount_minor), 0) AS total_amount_minor
     FROM recipients r
     INNER JOIN transactions t
       ON t.recipient_id = r.id AND t.category_id IS NULL
     GROUP BY r.id, t.direction
     ORDER BY r.last_seen_at DESC, CASE t.direction WHEN 'debit' THEN 0 ELSE 1 END, r.id ASC`
  );

  return rows.map((row) => ({
    ...mapRecipientRow(row),
    direction: row.direction,
    transactionCount: row.transaction_count,
    totalAmountMinor: row.total_amount_minor,
  }));
}

export function listLearnedRecipients(
  db: SqliteExecutor
): LearnedRecipientSummary[] {
  const rows = db.getAllSync<LearnedRecipientRow>(
    `SELECT * FROM (
       SELECT
         r.id,
         r.normalized_name,
         r.display_name,
         r.category_id,
         r.credit_category_id,
         r.last_seen_at,
         'debit' AS direction,
         dc.id AS learned_category_id,
         dc.name AS category_name,
         dc.color AS category_color,
         dc.icon AS category_icon,
         COUNT(t.id) AS transaction_count
       FROM recipients r
       INNER JOIN categories dc ON dc.id = r.category_id
       LEFT JOIN transactions t ON t.recipient_id = r.id AND t.direction = 'debit'
       WHERE r.category_id IS NOT NULL
       GROUP BY r.id
       UNION ALL
       SELECT
         r.id,
         r.normalized_name,
         r.display_name,
         r.category_id,
         r.credit_category_id,
         r.last_seen_at,
         'credit' AS direction,
         cc.id AS learned_category_id,
         cc.name AS category_name,
         cc.color AS category_color,
         cc.icon AS category_icon,
         COUNT(t.id) AS transaction_count
       FROM recipients r
       INNER JOIN categories cc ON cc.id = r.credit_category_id
       LEFT JOIN transactions t ON t.recipient_id = r.id AND t.direction = 'credit'
       WHERE r.credit_category_id IS NOT NULL
       GROUP BY r.id
     )
     ORDER BY last_seen_at DESC, CASE direction WHEN 'debit' THEN 0 ELSE 1 END, id ASC`
  );

  return rows.map((row) => ({
    ...mapRecipientRow(row),
    direction: row.direction,
    learnedCategoryId: row.learned_category_id,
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
       r.credit_category_id,
       r.last_seen_at,
       dc.name AS category_name,
       dc.color AS category_color,
       cc.name AS credit_category_name,
       cc.color AS credit_category_color,
       COUNT(t.id) AS transaction_count
     FROM recipients r
     LEFT JOIN categories dc ON dc.id = r.category_id
     LEFT JOIN categories cc ON cc.id = r.credit_category_id
     LEFT JOIN transactions t ON t.recipient_id = r.id
     GROUP BY r.id
     ORDER BY r.last_seen_at DESC, transaction_count DESC, r.id ASC`
  );

  return rows.map((row) => ({
    ...mapRecipientRow(row),
    categoryName: row.category_name,
    categoryColor: row.category_color,
    creditCategoryName: row.credit_category_name,
    creditCategoryColor: row.credit_category_color,
    transactionCount: row.transaction_count,
  }));
}

export function getRecipientStatsSnapshot(
  db: SqliteExecutor
): RecipientStatsSnapshot {
  const rows = db.getAllSync<RecipientStatsSnapshotRow>(
    `SELECT
       r.id,
       r.normalized_name,
       r.display_name,
       r.category_id,
       r.credit_category_id,
       r.last_seen_at,
       dc.name AS category_name,
       dc.color AS category_color,
       dc.icon AS category_icon,
       cc.name AS credit_category_name,
       cc.color AS credit_category_color,
       cc.icon AS credit_category_icon,
       COUNT(t.id) AS transaction_count,
       COALESCE(SUM(CASE WHEN t.id IS NOT NULL AND t.direction = 'debit' THEN 1 ELSE 0 END), 0) AS debit_tx_count,
       COALESCE(SUM(CASE WHEN t.id IS NOT NULL AND t.direction = 'credit' THEN 1 ELSE 0 END), 0) AS credit_tx_count,
       COALESCE(SUM(CASE WHEN t.id IS NOT NULL AND t.direction = 'debit' AND t.category_id IS NULL THEN 1 ELSE 0 END), 0) AS debit_uncat_count,
       COALESCE(SUM(CASE WHEN t.id IS NOT NULL AND t.direction = 'debit' AND t.category_id IS NULL THEN t.amount_minor ELSE 0 END), 0) AS debit_uncat_total_minor,
       COALESCE(SUM(CASE WHEN t.id IS NOT NULL AND t.direction = 'credit' AND t.category_id IS NULL THEN 1 ELSE 0 END), 0) AS credit_uncat_count,
       COALESCE(SUM(CASE WHEN t.id IS NOT NULL AND t.direction = 'credit' AND t.category_id IS NULL THEN t.amount_minor ELSE 0 END), 0) AS credit_uncat_total_minor
     FROM recipients r
     LEFT JOIN categories dc ON dc.id = r.category_id
     LEFT JOIN categories cc ON cc.id = r.credit_category_id
     LEFT JOIN transactions t ON t.recipient_id = r.id
     GROUP BY r.id
     ORDER BY r.last_seen_at DESC, transaction_count DESC, r.id ASC`
  );

  const recipients: RecipientSummary[] = [];
  const uncategorizedRecipients: UncategorizedRecipientSummary[] = [];
  const learnedRecipients: LearnedRecipientSummary[] = [];
  let pendingTransactionCount = 0;

  for (const row of rows) {
    const base = mapRecipientRow(row);
    recipients.push({
      ...base,
      categoryName: row.category_name,
      categoryColor: row.category_color,
      creditCategoryName: row.credit_category_name,
      creditCategoryColor: row.credit_category_color,
      transactionCount: row.transaction_count,
    });

    if (row.debit_uncat_count > 0) {
      pendingTransactionCount += row.debit_uncat_count;
      uncategorizedRecipients.push({
        ...base,
        direction: "debit",
        transactionCount: row.debit_uncat_count,
        totalAmountMinor: row.debit_uncat_total_minor,
      });
    }

    if (row.credit_uncat_count > 0) {
      pendingTransactionCount += row.credit_uncat_count;
      uncategorizedRecipients.push({
        ...base,
        direction: "credit",
        transactionCount: row.credit_uncat_count,
        totalAmountMinor: row.credit_uncat_total_minor,
      });
    }

    if (row.category_id !== null && row.category_name !== null) {
      learnedRecipients.push({
        ...base,
        direction: "debit",
        learnedCategoryId: row.category_id,
        categoryName: row.category_name,
        categoryColor: row.category_color,
        categoryIcon: row.category_icon,
        transactionCount: row.debit_tx_count,
      });
    }

    if (row.credit_category_id !== null && row.credit_category_name !== null) {
      learnedRecipients.push({
        ...base,
        direction: "credit",
        learnedCategoryId: row.credit_category_id,
        categoryName: row.credit_category_name,
        categoryColor: row.credit_category_color,
        categoryIcon: row.credit_category_icon,
        transactionCount: row.credit_tx_count,
      });
    }
  }

  uncategorizedRecipients.sort(compareByRecencyDirectionAndId);
  learnedRecipients.sort(compareByRecencyDirectionAndId);

  return {
    recipients,
    uncategorizedRecipients,
    learnedRecipients,
    pendingRecipientCount: uncategorizedRecipients.length,
    pendingTransactionCount,
  };
}

/**
 * Learns a direction-scoped recipient-to-category mapping locally and
 * backfills existing uncategorized transactions matching that direction.
 */
export function assignRecipientCategory(
  db: SqliteExecutor,
  recipientId: number,
  categoryId: number | null,
  direction?: CashflowDirection
): { recipient: RecipientRecord | null; backfilledCount: number } {
  return db.withTransactionSync(() => {
    let effectiveDirection: CashflowDirection;

    if (categoryId !== null) {
      const category = getCategoryById(db, categoryId);
      if (!category) {
        throw new Error(`Category ${categoryId} not found`);
      }
      if (direction !== undefined && category.direction !== direction) {
        throw new Error(
          `Category "${category.name}" is for ${category.direction} transactions, not ${direction}`
        );
      }
      effectiveDirection = direction ?? category.direction;
    } else {
      effectiveDirection = direction ?? "debit";
    }

    const existing = getRecipientById(db, recipientId);
    if (!existing) {
      return { recipient: null, backfilledCount: 0 };
    }

    const column =
      effectiveDirection === "credit" ? "credit_category_id" : "category_id";
    db.runSync(
      `UPDATE recipients
       SET ${column} = ?
       WHERE id = ?`,
      [categoryId, recipientId]
    );

    let backfilledCount = 0;
    if (categoryId !== null) {
      const updateResult = db.runSync(
        `UPDATE transactions
         SET category_id = ?
         WHERE recipient_id = ? AND direction = ? AND category_id IS NULL`,
        [categoryId, recipientId, effectiveDirection]
      );
      backfilledCount = updateResult.changes;
    }

    const updated = getRecipientById(db, recipientId);
    if (categoryId === null) {
      pruneUnreferencedZeroTxRecipients(db, recipientId);
    }

    return {
      recipient: updated,
      backfilledCount,
    };
  });
}
