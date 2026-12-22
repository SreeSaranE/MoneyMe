import type { RecipientRecord, SqliteExecutor } from "@/data/db/types";
import { getCategoryById } from "@/data/repositories/categoryRepository";
import { assignRecipientCategory } from "@/data/repositories/recipientRepository";
import type { CashflowDirection } from "@/features/parser/types";

export interface LearnRecipientCategoryResult {
  recipient: RecipientRecord;
  categoryName: string;
  direction: CashflowDirection;
  backfilledCount: number;
}

/**
 * Saves a direction-scoped recipient-to-category mapping locally and
 * backfills existing uncategorized transactions for that recipient & direction.
 */
export function learnRecipientCategory(
  db: SqliteExecutor,
  params: {
    recipientId: number;
    categoryId: number;
    direction?: CashflowDirection;
  }
): LearnRecipientCategoryResult {
  const category = getCategoryById(db, params.categoryId);
  if (!category) {
    throw new Error(`Category ${params.categoryId} not found`);
  }
  if (params.direction !== undefined && category.direction !== params.direction) {
    throw new Error(
      `Category "${category.name}" is for ${category.direction} transactions, not ${params.direction}`
    );
  }
  const effectiveDirection = params.direction ?? category.direction;

  const { recipient, backfilledCount } = assignRecipientCategory(
    db,
    params.recipientId,
    category.id,
    effectiveDirection
  );

  if (!recipient) {
    throw new Error(`Recipient ${params.recipientId} not found`);
  }

  return {
    recipient,
    categoryName: category.name,
    direction: effectiveDirection,
    backfilledCount,
  };
}

/**
 * Clears the learned default category for a recipient and direction without
 * altering past transactions.
 */
export function forgetRecipientCategory(
  db: SqliteExecutor,
  recipientId: number,
  direction: CashflowDirection = "debit"
): RecipientRecord | null {
  const { recipient } = assignRecipientCategory(db, recipientId, null, direction);
  return recipient;
}
