import type {
  RecipientRecord,
  SqliteBindValue,
  SqliteExecutor,
  TransactionProduct,
  TransactionRecord,
  TransactionSource,
  TransactionWithDetails,
} from "@/data/db/types";
import { getCategoryById } from "@/data/repositories/categoryRepository";
import { upsertRecipient } from "@/data/repositories/recipientRepository";
import { normalizeAccountLabel } from "@/features/onboarding/accountsCatalog";
import {
  buildTransactionFingerprint,
  buildTransferFingerprint,
  isValidTimestampMs,
  normalizeRecipientName,
} from "@/features/parser/normalizer";
import type {
  CashflowDirection,
  TransactionDirection,
} from "@/features/parser/types";

interface TransactionRow {
  id: number;
  amount_minor: number;
  currency: string;
  direction: TransactionDirection;
  recipient_id: number | null;
  category_id: number | null;
  occurred_at: number;
  fingerprint: string;
  raw_share_title: string | null;
  source: TransactionSource;
  account: string;
  to_account: string | null;
  description: string | null;
  products: string | null;
  created_at: number;
}

interface TransactionDetailRow extends TransactionRow {
  recipient_display_name: string | null;
  recipient_normalized_name: string | null;
  category_name: string | null;
  category_color: string | null;
  category_icon: string | null;
}

export interface RecordTransactionInput {
  amountMinor: number;
  currency?: string;
  direction: CashflowDirection;
  recipientDisplayName: string;
  occurredAt: number;
  fingerprint?: string;
  rawShareTitle?: string | null;
  source?: TransactionSource;
  account?: string;
  description?: string | null;
  products?: TransactionProduct[];
  categoryIdOverride?: number | null;
  createdAt?: number;
}

export type RecordTransactionResult =
  | {
      status: "created";
      transaction: TransactionWithDetails;
      recipient: RecipientRecord;
      needsCategorization: boolean;
    }
  | {
      status: "duplicate";
      transaction: TransactionWithDetails;
    };

export interface RecordTransferInput {
  amountMinor: number;
  currency?: string;
  fromAccount: string;
  toAccount: string;
  occurredAt: number;
  fingerprint?: string;
  description?: string | null;
  createdAt?: number;
}

export type RecordTransferResult =
  | {
      status: "created";
      transaction: TransactionWithDetails;
    }
  | {
      status: "duplicate";
      transaction: TransactionWithDetails;
    };

export function normalizeProducts(
  products?: readonly TransactionProduct[] | null
): TransactionProduct[] {
  if (!products || products.length === 0) {
    return [];
  }
  const normalized: TransactionProduct[] = [];
  for (const item of products) {
    const name = item.name.trim();
    const amount = item.amount.trim();
    if (!name && !amount) {
      continue;
    }
    normalized.push({ name, amount });
  }
  return normalized;
}

export function serializeProducts(
  products?: readonly TransactionProduct[] | null
): string | null {
  const normalized = normalizeProducts(products);
  return normalized.length > 0 ? JSON.stringify(normalized) : null;
}

export function parseProducts(
  raw: string | null | undefined
): TransactionProduct[] {
  if (!raw) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    const items: TransactionProduct[] = [];
    for (const entry of parsed) {
      if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
        continue;
      }
      const record = entry as Record<string, unknown>;
      items.push({
        name: typeof record.name === "string" ? record.name : "",
        amount: typeof record.amount === "string" ? record.amount : "",
      });
    }
    return normalizeProducts(items);
  } catch {
    return [];
  }
}

function mapTransactionRow(row: TransactionRow): TransactionRecord {
  return {
    id: row.id,
    amountMinor: row.amount_minor,
    currency: row.currency,
    direction: row.direction,
    recipientId: row.recipient_id,
    categoryId: row.category_id,
    occurredAt: row.occurred_at,
    fingerprint: row.fingerprint,
    rawShareTitle: row.raw_share_title,
    source: row.source,
    account: row.account,
    toAccount: row.to_account,
    description: row.description,
    products: parseProducts(row.products),
    createdAt: row.created_at,
  };
}

function mapTransactionDetailRow(
  row: TransactionDetailRow
): TransactionWithDetails {
  const fallbackName = row.to_account
    ? `${row.account} → ${row.to_account}`
    : row.account;
  return {
    ...mapTransactionRow(row),
    recipientDisplayName: row.recipient_display_name ?? fallbackName,
    recipientNormalizedName: row.recipient_normalized_name ?? "",
    categoryName: row.category_name,
    categoryColor: row.category_color,
    categoryIcon: row.category_icon,
  };
}

const TRANSACTION_DETAILS_SELECT = `
  SELECT
    t.id,
    t.amount_minor,
    t.currency,
    t.direction,
    t.recipient_id,
    t.category_id,
    t.occurred_at,
    t.fingerprint,
    t.raw_share_title,
    t.source,
    t.account,
    t.to_account,
    t.description,
    t.products,
    t.created_at,
    r.display_name AS recipient_display_name,
    r.normalized_name AS recipient_normalized_name,
    c.name AS category_name,
    c.color AS category_color,
    c.icon AS category_icon
  FROM transactions t
  LEFT JOIN recipients r ON r.id = t.recipient_id
  LEFT JOIN categories c ON c.id = t.category_id
`;

export function getTransactionById(
  db: SqliteExecutor,
  id: number
): TransactionWithDetails | null {
  const row = db.getFirstSync<TransactionDetailRow>(
    `${TRANSACTION_DETAILS_SELECT} WHERE t.id = ?`,
    [id]
  );
  return row ? mapTransactionDetailRow(row) : null;
}

export function findTransactionByFingerprint(
  db: SqliteExecutor,
  fingerprint: string
): TransactionWithDetails | null {
  const row = db.getFirstSync<TransactionDetailRow>(
    `${TRANSACTION_DETAILS_SELECT} WHERE t.fingerprint = ?`,
    [fingerprint]
  );
  return row ? mapTransactionDetailRow(row) : null;
}

function assertCategoryMatchesDirection(
  db: SqliteExecutor,
  categoryId: number,
  direction: CashflowDirection
): void {
  const category = getCategoryById(db, categoryId);
  if (!category) {
    throw new Error(`Category ${categoryId} not found`);
  }
  if (category.direction !== direction) {
    throw new Error(
      `Category "${category.name}" is for ${category.direction} transactions, not ${direction}`
    );
  }
}

/**
 * Atomically deduplicates, upserts the recipient, applies any learned category,
 * and persists the transaction.
 */
export function recordTransaction(
  db: SqliteExecutor,
  input: RecordTransactionInput
): RecordTransactionResult {
  if (!Number.isSafeInteger(input.amountMinor) || input.amountMinor <= 0) {
    throw new Error("Transaction amountMinor must be a positive integer");
  }
  if (!isValidTimestampMs(input.occurredAt)) {
    throw new Error("Transaction occurredAt must be a valid epoch timestamp");
  }

  const createdAt = input.createdAt ?? Date.now();
  if (!isValidTimestampMs(createdAt)) {
    throw new Error("Transaction createdAt must be a valid epoch timestamp");
  }

  const normalizedRecipient = normalizeRecipientName(input.recipientDisplayName);
  if (!normalizedRecipient) {
    throw new Error("Recipient name cannot be empty");
  }

  let fingerprint: string;
  if (input.fingerprint !== undefined) {
    const trimmedFp = input.fingerprint.trim();
    if (!trimmedFp) {
      throw new Error("Transaction fingerprint cannot be empty");
    }
    fingerprint = trimmedFp;
  } else {
    fingerprint = buildTransactionFingerprint({
      occurredAtMs: input.occurredAt,
      amountMinor: input.amountMinor,
      direction: input.direction,
      normalizedRecipient,
    });
  }

  return db.withTransactionSync(() => {
    const existing = findTransactionByFingerprint(db, fingerprint);
    if (existing) {
      return {
        status: "duplicate",
        transaction: existing,
      };
    }

    const recipient = upsertRecipient(db, {
      displayName: input.recipientDisplayName,
      seenAtMs: input.occurredAt,
    });

    const effectiveCategoryId =
      input.categoryIdOverride !== undefined
        ? input.categoryIdOverride
        : input.direction === "credit"
          ? recipient.creditCategoryId
          : recipient.categoryId;

    if (effectiveCategoryId !== null) {
      assertCategoryMatchesDirection(db, effectiveCategoryId, input.direction);
    }

    const currency = input.currency?.trim()
      ? input.currency.trim().toUpperCase()
      : "INR";
    const account = input.account?.trim() || "GPay";
    const description = input.description?.trim()
      ? input.description.trim()
      : null;
    const productsJson = serializeProducts(input.products);

    const insertResult = db.runSync(
      `INSERT INTO transactions (
         amount_minor,
         currency,
         direction,
         recipient_id,
         category_id,
         occurred_at,
         fingerprint,
         raw_share_title,
         source,
         account,
         description,
         products,
         created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.amountMinor,
        currency,
        input.direction,
        recipient.id,
        effectiveCategoryId,
        input.occurredAt,
        fingerprint,
        input.rawShareTitle ?? null,
        input.source ?? "gpay_share",
        account,
        description,
        productsJson,
        createdAt,
      ]
    );

    const created = getTransactionById(db, insertResult.lastInsertRowId);
    if (!created) {
      throw new Error("Failed to read inserted transaction");
    }

    return {
      status: "created",
      transaction: created,
      recipient,
      needsCategorization: effectiveCategoryId === null,
    };
  });
}

/**
 * Atomically deduplicates and persists a self-transfer between two accounts.
 */
export function recordTransfer(
  db: SqliteExecutor,
  input: RecordTransferInput
): RecordTransferResult {
  if (!Number.isSafeInteger(input.amountMinor) || input.amountMinor <= 0) {
    throw new Error("Transfer amountMinor must be a positive integer");
  }
  if (!isValidTimestampMs(input.occurredAt)) {
    throw new Error("Transfer occurredAt must be a valid epoch timestamp");
  }

  const createdAt = input.createdAt ?? Date.now();
  if (!isValidTimestampMs(createdAt)) {
    throw new Error("Transfer createdAt must be a valid epoch timestamp");
  }

  const fromAccount = normalizeAccountLabel(input.fromAccount);
  const toAccount = normalizeAccountLabel(input.toAccount);
  if (!fromAccount) {
    throw new Error("Source account cannot be empty");
  }
  if (!toAccount) {
    throw new Error("Destination account cannot be empty");
  }
  if (fromAccount.toLowerCase() === toAccount.toLowerCase()) {
    throw new Error("Source and destination accounts must be different");
  }

  let fingerprint: string;
  if (input.fingerprint !== undefined) {
    const trimmedFp = input.fingerprint.trim();
    if (!trimmedFp) {
      throw new Error("Transfer fingerprint cannot be empty");
    }
    fingerprint = trimmedFp;
  } else {
    fingerprint = buildTransferFingerprint({
      occurredAtMs: input.occurredAt,
      amountMinor: input.amountMinor,
      fromAccount,
      toAccount,
    });
  }

  const currency = input.currency?.trim()
    ? input.currency.trim().toUpperCase()
    : "INR";
  const description = input.description?.trim()
    ? input.description.trim()
    : null;

  return db.withTransactionSync(() => {
    const existing = findTransactionByFingerprint(db, fingerprint);
    if (existing) {
      return {
        status: "duplicate",
        transaction: existing,
      };
    }

    const insertResult = db.runSync(
      `INSERT INTO transactions (
         amount_minor,
         currency,
         direction,
         recipient_id,
         category_id,
         occurred_at,
         fingerprint,
         raw_share_title,
         source,
         account,
         to_account,
         description,
         products,
         created_at
       ) VALUES (?, ?, 'transfer', NULL, NULL, ?, ?, NULL, 'manual', ?, ?, ?, NULL, ?)`,
      [
        input.amountMinor,
        currency,
        input.occurredAt,
        fingerprint,
        fromAccount,
        toAccount,
        description,
        createdAt,
      ]
    );

    const created = getTransactionById(db, insertResult.lastInsertRowId);
    if (!created) {
      throw new Error("Failed to read inserted transfer");
    }

    return {
      status: "created",
      transaction: created,
    };
  });
}

export function listTransactions(
  db: SqliteExecutor,
  options?: {
    limit?: number;
    offset?: number;
    categoryId?: number;
    uncategorizedOnly?: boolean;
  }
): TransactionWithDetails[] {
  const conditions: string[] = [];
  const params: SqliteBindValue[] = [];

  if (options?.uncategorizedOnly) {
    conditions.push("t.category_id IS NULL AND t.direction != 'transfer'");
  } else if (options?.categoryId !== undefined) {
    conditions.push("t.category_id = ?");
    params.push(options.categoryId);
  }

  const whereClause =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  let limitClause = "";
  if (options?.limit !== undefined) {
    limitClause = "LIMIT ?";
    params.push(options.limit);
    if (options.offset !== undefined) {
      limitClause += " OFFSET ?";
      params.push(options.offset);
    }
  } else if (options?.offset !== undefined) {
    limitClause = "LIMIT -1 OFFSET ?";
    params.push(options.offset);
  }

  const rows = db.getAllSync<TransactionDetailRow>(
    `${TRANSACTION_DETAILS_SELECT}
     ${whereClause}
     ORDER BY t.occurred_at DESC, t.id DESC
     ${limitClause}`,
    params
  );

  return rows.map(mapTransactionDetailRow);
}

export function updateTransaction(
  db: SqliteExecutor,
  id: number,
  patch: {
    amountMinor?: number;
    direction?: CashflowDirection;
    occurredAt?: number;
    categoryId?: number | null;
    account?: string;
    toAccount?: string | null;
    description?: string | null;
    products?: TransactionProduct[];
  }
): TransactionWithDetails | null {
  return db.withTransactionSync(() => {
    const existing = getTransactionById(db, id);
    if (!existing) {
      return null;
    }

    const nextAmount =
      patch.amountMinor !== undefined ? patch.amountMinor : existing.amountMinor;
    if (!Number.isSafeInteger(nextAmount) || nextAmount <= 0) {
      throw new Error("Transaction amountMinor must be a positive integer");
    }

    const nextOccurredAt =
      patch.occurredAt !== undefined ? patch.occurredAt : existing.occurredAt;
    if (!isValidTimestampMs(nextOccurredAt)) {
      throw new Error("Transaction occurredAt must be a valid epoch timestamp");
    }

    const nextDescription =
      patch.description !== undefined
        ? patch.description?.trim()
          ? patch.description.trim()
          : null
        : existing.description;

    if (existing.direction === "transfer") {
      if (patch.direction !== undefined) {
        throw new Error(
          "Self transfers cannot be converted to debit or credit transactions."
        );
      }
      const nextFrom =
        patch.account !== undefined
          ? normalizeAccountLabel(patch.account)
          : existing.account;
      const nextTo =
        patch.toAccount !== undefined
          ? normalizeAccountLabel(patch.toAccount ?? "")
          : normalizeAccountLabel(existing.toAccount ?? "");
      if (!nextFrom) {
        throw new Error("Source account cannot be empty");
      }
      if (!nextTo) {
        throw new Error("Destination account cannot be empty");
      }
      if (nextFrom.toLowerCase() === nextTo.toLowerCase()) {
        throw new Error("Source and destination accounts must be different");
      }

      const identityChanged =
        nextAmount !== existing.amountMinor ||
        nextOccurredAt !== existing.occurredAt ||
        nextFrom.toLowerCase() !== existing.account.toLowerCase() ||
        nextTo.toLowerCase() !== (existing.toAccount ?? "").toLowerCase();
      const nextFingerprint = identityChanged
        ? buildTransferFingerprint({
            occurredAtMs: nextOccurredAt,
            amountMinor: nextAmount,
            fromAccount: nextFrom,
            toAccount: nextTo,
          })
        : existing.fingerprint;

      if (nextFingerprint !== existing.fingerprint) {
        const collision = db.getFirstSync<{ id: number }>(
          "SELECT id FROM transactions WHERE fingerprint = ? AND id != ?",
          [nextFingerprint, id]
        );
        if (collision) {
          throw new Error(
            "A transfer with the same date, amount, and accounts already exists."
          );
        }
      }

      db.runSync(
        `UPDATE transactions
         SET amount_minor = ?, occurred_at = ?, fingerprint = ?, category_id = NULL, account = ?, to_account = ?, description = ?, products = NULL
         WHERE id = ?`,
        [
          nextAmount,
          nextOccurredAt,
          nextFingerprint,
          nextFrom,
          nextTo,
          nextDescription,
          id,
        ]
      );

      return getTransactionById(db, id);
    }

    if (patch.toAccount !== undefined && patch.toAccount !== null) {
      throw new Error("Only self transfers can have a destination account.");
    }

    const nextDirection =
      patch.direction !== undefined ? patch.direction : existing.direction;
    let nextCategoryId: number | null;
    if (patch.categoryId !== undefined) {
      nextCategoryId = patch.categoryId;
      if (nextCategoryId !== null) {
        assertCategoryMatchesDirection(db, nextCategoryId, nextDirection);
      }
    } else {
      nextCategoryId = existing.categoryId;
      if (nextCategoryId !== null && nextDirection !== existing.direction) {
        const existingCategory = getCategoryById(db, nextCategoryId);
        if (!existingCategory || existingCategory.direction !== nextDirection) {
          nextCategoryId = null;
        }
      }
    }
    const nextAccount =
      patch.account !== undefined
        ? patch.account.trim() || "GPay"
        : existing.account;
    const nextProductsJson =
      patch.products !== undefined
        ? serializeProducts(patch.products)
        : serializeProducts(existing.products);

    const identityChanged =
      nextAmount !== existing.amountMinor ||
      nextDirection !== existing.direction ||
      nextOccurredAt !== existing.occurredAt;
    const nextFingerprint = identityChanged
      ? buildTransactionFingerprint({
          occurredAtMs: nextOccurredAt,
          amountMinor: nextAmount,
          direction: nextDirection,
          normalizedRecipient: existing.recipientNormalizedName,
        })
      : existing.fingerprint;

    if (nextFingerprint !== existing.fingerprint) {
      const collision = db.getFirstSync<{ id: number }>(
        "SELECT id FROM transactions WHERE fingerprint = ? AND id != ?",
        [nextFingerprint, id]
      );
      if (collision) {
        throw new Error(
          "A transaction with the same date, amount, direction, and recipient already exists."
        );
      }
    }

    db.runSync(
      `UPDATE transactions
       SET amount_minor = ?, direction = ?, occurred_at = ?, fingerprint = ?, category_id = ?, account = ?, description = ?, products = ?
       WHERE id = ?`,
      [
        nextAmount,
        nextDirection,
        nextOccurredAt,
        nextFingerprint,
        nextCategoryId,
        nextAccount,
        nextDescription,
        nextProductsJson,
        id,
      ]
    );

    if (
      nextOccurredAt !== existing.occurredAt &&
      existing.recipientId !== null
    ) {
      db.runSync(
        `UPDATE recipients
         SET last_seen_at = COALESCE(
           (SELECT MAX(occurred_at) FROM transactions WHERE recipient_id = ?),
           last_seen_at
         )
         WHERE id = ?`,
        [existing.recipientId, existing.recipientId]
      );
    }

    return getTransactionById(db, id);
  });
}

export function deleteTransaction(db: SqliteExecutor, id: number): boolean {
  return db.withTransactionSync(() => {
    const existing = db.getFirstSync<{ recipient_id: number | null }>(
      "SELECT recipient_id FROM transactions WHERE id = ?",
      [id]
    );
    if (!existing) {
      return false;
    }

    const result = db.runSync("DELETE FROM transactions WHERE id = ?", [id]);
    if (result.changes === 0) {
      return false;
    }

    if (existing.recipient_id === null) {
      return true;
    }

    const stats = db.getFirstSync<{
      count: number;
      max_occurred_at: number | null;
    }>(
      `SELECT COUNT(*) AS count, MAX(occurred_at) AS max_occurred_at
       FROM transactions
       WHERE recipient_id = ?`,
      [existing.recipient_id]
    );

    if ((stats?.count ?? 0) > 0 && stats?.max_occurred_at != null) {
      db.runSync("UPDATE recipients SET last_seen_at = ? WHERE id = ?", [
        stats.max_occurred_at,
        existing.recipient_id,
      ]);
    } else {
      db.runSync(
        "DELETE FROM recipients WHERE id = ? AND category_id IS NULL AND credit_category_id IS NULL",
        [existing.recipient_id]
      );
    }

    return true;
  });
}

export function countUncategorizedTransactions(db: SqliteExecutor): number {
  const row = db.getFirstSync<{ count: number }>(
    "SELECT COUNT(*) AS count FROM transactions WHERE category_id IS NULL AND direction != 'transfer'"
  );
  return row?.count ?? 0;
}
