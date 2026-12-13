import type { RecipientRecord, SqliteExecutor } from "@/data/db/types";
import { getCategoryById } from "@/data/repositories/categoryRepository";
import {
  assignRecipientCategory,
  getRecipientByNormalizedName,
  getRecipientStatsSnapshot,
  type LearnedRecipientSummary,
  type UncategorizedRecipientSummary,
} from "@/data/repositories/recipientRepository";
import { normalizeRecipientName } from "@/features/parser/normalizer";
import type { TransactionDirection } from "@/features/parser/types";

export interface CategorizationQueueSnapshot {
  uncategorizedRecipients: UncategorizedRecipientSummary[];
  learnedRecipients: LearnedRecipientSummary[];
  pendingRecipientCount: number;
  pendingTransactionCount: number;
}

export interface LearnRecipientCategoryResult {
  recipient: RecipientRecord;
  categoryName: string;
  direction: TransactionDirection;
  backfilledCount: number;
}

export function getCategorizationQueue(
  db: SqliteExecutor
): CategorizationQueueSnapshot {
  const stats = getRecipientStatsSnapshot(db);

  return {
    uncategorizedRecipients: stats.uncategorizedRecipients,
    learnedRecipients: stats.learnedRecipients,
    pendingRecipientCount: stats.pendingRecipientCount,
    pendingTransactionCount: stats.pendingTransactionCount,
  };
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
    direction?: TransactionDirection;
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
  direction: TransactionDirection = "debit"
): RecipientRecord | null {
  const { recipient } = assignRecipientCategory(db, recipientId, null, direction);
  return recipient;
}

/**
 * Looks up whether a recipient already has a learned default category for the
 * given transaction direction.
 */
export function resolveLearnedCategoryId(
  db: SqliteExecutor,
  recipientDisplayName: string,
  direction: TransactionDirection = "debit"
): number | null {
  const normalized = normalizeRecipientName(recipientDisplayName);
  if (!normalized) {
    return null;
  }
  const existing = getRecipientByNormalizedName(db, normalized);
  if (!existing) {
    return null;
  }
  return direction === "credit"
    ? existing.creditCategoryId
    : existing.categoryId;
}
