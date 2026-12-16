import type { SqliteExecutor } from "@/data/db/types";

/**
 * Deletes recipients that have zero transactions and no learned category rules
 * for either debit or credit. Optionally scoped to a single recipient ID.
 */
export function pruneUnreferencedZeroTxRecipients(
  db: SqliteExecutor,
  recipientId?: number
): number {
  if (recipientId !== undefined) {
    const result = db.runSync(
      `DELETE FROM recipients
       WHERE id = ?
         AND category_id IS NULL
         AND credit_category_id IS NULL
         AND NOT EXISTS (
           SELECT 1 FROM transactions WHERE recipient_id = recipients.id
         )`,
      [recipientId]
    );
    return result.changes;
  }

  const result = db.runSync(
    `DELETE FROM recipients
     WHERE category_id IS NULL
       AND credit_category_id IS NULL
       AND NOT EXISTS (
         SELECT 1 FROM transactions WHERE recipient_id = recipients.id
       )`
  );
  return result.changes;
}
