import type { RecipientRecord, SqliteExecutor } from "@/data/db/types";
import { getCategoryById } from "@/data/repositories/categoryRepository";
import {
  assignRecipientCategory,
  getRecipientByNormalizedName,
  listLearnedRecipients,
  listUncategorizedRecipients,
  type LearnedRecipientSummary,
  type UncategorizedRecipientSummary,
} from "@/data/repositories/recipientRepository";
import { countUncategorizedTransactions } from "@/data/repositories/transactionRepository";
import { normalizeRecipientName } from "@/features/parser/normalizer";

export interface CategorizationQueueSnapshot {
  uncategorizedRecipients: UncategorizedRecipientSummary[];
  learnedRecipients: LearnedRecipientSummary[];
  pendingRecipientCount: number;
  pendingTransactionCount: number;
}

export interface LearnRecipientCategoryResult {
  recipient: RecipientRecord;
  categoryName: string;
  backfilledCount: number;
}

export function getCategorizationQueue(
  db: SqliteExecutor
): CategorizationQueueSnapshot {
  const uncategorizedRecipients = listUncategorizedRecipients(db);
  const learnedRecipients = listLearnedRecipients(db);
  const pendingTransactionCount = countUncategorizedTransactions(db);

  return {
    uncategorizedRecipients,
    learnedRecipients,
    pendingRecipientCount: uncategorizedRecipients.length,
    pendingTransactionCount,
  };
}

/**
 * Saves a recipient-to-category mapping locally and backfills all existing
 * uncategorized transactions for that recipient.
 */
export function learnRecipientCategory(
  db: SqliteExecutor,
  params: {
    recipientId: number;
    categoryId: number;
  }
): LearnRecipientCategoryResult {
  const category = getCategoryById(db, params.categoryId);
  if (!category) {
    throw new Error(`Category ${params.categoryId} not found`);
  }

  const { recipient, backfilledCount } = assignRecipientCategory(
    db,
    params.recipientId,
    category.id
  );

  if (!recipient) {
    throw new Error(`Recipient ${params.recipientId} not found`);
  }

  return {
    recipient,
    categoryName: category.name,
    backfilledCount,
  };
}

/**
 * Clears the learned default category for a recipient without altering past
 * transactions.
 */
export function forgetRecipientCategory(
  db: SqliteExecutor,
  recipientId: number
): RecipientRecord | null {
  const { recipient } = assignRecipientCategory(db, recipientId, null);
  return recipient;
}

/**
 * Looks up whether a recipient already has a learned default category.
 */
export function resolveLearnedCategoryId(
  db: SqliteExecutor,
  recipientDisplayName: string
): number | null {
  const normalized = normalizeRecipientName(recipientDisplayName);
  if (!normalized) {
    return null;
  }
  const existing = getRecipientByNormalizedName(db, normalized);
  return existing?.categoryId ?? null;
}
