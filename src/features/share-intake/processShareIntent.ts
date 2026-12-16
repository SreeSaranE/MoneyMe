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

function processSingleShareCandidates(
  db: SqliteExecutor,
  candidates: readonly (string | null | undefined)[],
  imageUri: string | null,
  nowMs?: number
): ShareIntakeOutcome {
  const parsed = parseShareCandidates(candidates);
  if (!parsed.ok) {
    return {
      kind: "unmatched",
      rawTitle: parsed.rawTitle,
      reason: parsed.reason,
      imageUri,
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
    firstFile?.path,
    shareIntent.meta?.title,
    shareIntent.text,
  ];

  return processSingleShareCandidates(
    db,
    candidates,
    firstFile?.path ?? null,
    nowMs
  );
}

/**
 * Processes every shared file in a multi-file share intent (or falls back to
 * single metadata/text share processing when zero/one files are attached).
 */
export function processIncomingShareIntentBatch(
  db: SqliteExecutor,
  shareIntent: ShareIntent,
  nowMs?: number
): ShareIntakeOutcome[] {
  const files = shareIntent.files ?? [];
  if (files.length <= 1) {
    return [processIncomingShareIntent(db, shareIntent, nowMs)];
  }

  return files.map((file, index) => {
    const candidates =
      index === 0
        ? [
            file?.fileName,
            file?.path,
            shareIntent.meta?.title,
            shareIntent.text,
          ]
        : [file?.fileName, file?.path];
    try {
      return processSingleShareCandidates(
        db,
        candidates,
        file?.path ?? null,
        nowMs
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const firstCandidate = candidates.find(
        (candidate): candidate is string =>
          typeof candidate === "string" && candidate.trim().length > 0
      );
      return {
        kind: "unmatched",
        rawTitle: firstCandidate?.trim() ?? "",
        reason: message,
        imageUri: file?.path ?? null,
      };
    }
  });
}
