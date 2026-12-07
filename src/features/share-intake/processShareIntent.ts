import type { ShareIntent } from "expo-share-intent";

import type {
  RecipientRecord,
  SqliteExecutor,
  TransactionWithDetails,
} from "@/data/db/types";
import { recordTransaction } from "@/data/repositories/transactionRepository";
import { parseShareCandidates } from "@/features/parser/gpayParser";

export type ShareIntakeOutcome =
  | {
      kind: "created";
      transaction: TransactionWithDetails;
      recipient: RecipientRecord;
      needsCategorization: boolean;
    }
  | {
      kind: "duplicate";
      transaction: TransactionWithDetails;
    }
  | {
      kind: "unmatched";
      rawTitle: string;
      reason: string;
      imageUri: string | null;
    };

/**
 * Extracts share metadata candidates, parses GPay transaction fields, and
 * persists the transaction with duplicate detection and learned categorization.
 */
export function processIncomingShareIntent(
  db: SqliteExecutor,
  shareIntent: ShareIntent,
  nowMs?: number
): ShareIntakeOutcome {
  const firstFile = shareIntent.files?.[0] ?? null;
  const candidates = [
    firstFile?.fileName,
    shareIntent.meta?.title,
    shareIntent.text,
  ];

  const parsed = parseShareCandidates(candidates);
  if (!parsed.ok) {
    return {
      kind: "unmatched",
      rawTitle: parsed.rawTitle,
      reason: parsed.reason,
      imageUri: firstFile?.path ?? null,
    };
  }

  const recordResult = recordTransaction(db, {
    amountMinor: parsed.data.amountMinor,
    currency: parsed.data.currency,
    direction: parsed.data.direction,
    recipientDisplayName: parsed.data.recipientDisplayName,
    occurredAt: parsed.data.occurredAt,
    fingerprint: parsed.data.fingerprint,
    rawShareTitle: parsed.data.rawTitle,
    source: "gpay_share",
    createdAt: nowMs,
  });

  if (recordResult.status === "duplicate") {
    return {
      kind: "duplicate",
      transaction: recordResult.transaction,
    };
  }

  return {
    kind: "created",
    transaction: recordResult.transaction,
    recipient: recordResult.recipient,
    needsCategorization: recordResult.needsCategorization,
  };
}
