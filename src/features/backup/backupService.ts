import type {
  SqliteExecutor,
  TransactionProduct,
  TransactionSource,
} from "@/data/db/types";
import {
  getCategoryByName,
  listCategories,
} from "@/data/repositories/categoryRepository";
import {
  getRecipientByNormalizedName,
  upsertRecipient,
} from "@/data/repositories/recipientRepository";
import {
  findTransactionByFingerprint,
  listTransactions,
  normalizeProducts,
  serializeProducts,
} from "@/data/repositories/transactionRepository";
import { normalizeRecipientName } from "@/features/parser/normalizer";
import type { TransactionDirection } from "@/features/parser/types";

export const BACKUP_SCHEMA_VERSION = 1 as const;

export interface BackupCategoryEntry {
  name: string;
  color: string | null;
  icon: string | null;
  isDefault: boolean;
  createdAt: number;
}

export interface BackupRecipientEntry {
  normalizedName: string;
  displayName: string;
  categoryName: string | null;
  lastSeenAt: number;
}

export interface BackupTransactionEntry {
  amountMinor: number;
  currency: string;
  direction: TransactionDirection;
  recipientNormalizedName: string;
  recipientDisplayName: string;
  categoryName: string | null;
  occurredAt: number;
  fingerprint: string;
  rawShareTitle: string | null;
  source: TransactionSource;
  account?: string;
  description?: string | null;
  products?: TransactionProduct[];
  createdAt: number;
}

export interface MoneyMeBackupV1 {
  app: "MoneyMe";
  schemaVersion: typeof BACKUP_SCHEMA_VERSION;
  exportedAt: string;
  data: {
    categories: BackupCategoryEntry[];
    recipients: BackupRecipientEntry[];
    transactions: BackupTransactionEntry[];
  };
}

export type RestoreMode = "merge" | "replace";

export interface RestoreBackupResult {
  categoriesAdded: number;
  recipientsUpserted: number;
  transactionsImported: number;
  transactionsSkipped: number;
}

interface RawRecipientExportRow {
  normalized_name: string;
  display_name: string;
  category_name: string | null;
  last_seen_at: number;
}

/**
 * Exports all local categories, learned recipient mappings, and transactions
 * using natural keys so backups remain portable and conflict-safe.
 */
export function exportBackupSnapshot(
  db: SqliteExecutor,
  nowMs: number = Date.now()
): MoneyMeBackupV1 {
  const categories = listCategories(db).map((cat) => ({
    name: cat.name,
    color: cat.color,
    icon: cat.icon,
    isDefault: cat.isDefault,
    createdAt: cat.createdAt,
  }));

  const recipientRows = db.getAllSync<RawRecipientExportRow>(
    `SELECT
       r.normalized_name,
       r.display_name,
       c.name AS category_name,
       r.last_seen_at
     FROM recipients r
     LEFT JOIN categories c ON c.id = r.category_id
     ORDER BY r.last_seen_at DESC`
  );

  const recipients: BackupRecipientEntry[] = recipientRows.map((row) => ({
    normalizedName: row.normalized_name,
    displayName: row.display_name,
    categoryName: row.category_name,
    lastSeenAt: row.last_seen_at,
  }));

  const transactions: BackupTransactionEntry[] = listTransactions(db).map(
    (tx) => ({
      amountMinor: tx.amountMinor,
      currency: tx.currency,
      direction: tx.direction,
      recipientNormalizedName: tx.recipientNormalizedName,
      recipientDisplayName: tx.recipientDisplayName,
      categoryName: tx.categoryName,
      occurredAt: tx.occurredAt,
      fingerprint: tx.fingerprint,
      rawShareTitle: tx.rawShareTitle,
      source: tx.source,
      account: tx.account,
      description: tx.description,
      products: tx.products,
      createdAt: tx.createdAt,
    })
  );

  return {
    app: "MoneyMe",
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date(nowMs).toISOString(),
    data: {
      categories,
      recipients,
      transactions,
    },
  };
}

export function serializeBackup(
  db: SqliteExecutor,
  nowMs: number = Date.now()
): string {
  return JSON.stringify(exportBackupSnapshot(db, nowMs), null, 2);
}

export function buildBackupFileName(nowMs: number = Date.now()): string {
  const date = new Date(nowMs);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `moneyme-backup-v${BACKUP_SCHEMA_VERSION}-${y}-${m}-${d}.json`;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Parses and strictly validates a JSON backup payload before touching SQLite.
 */
export function parseAndValidateBackup(rawJson: string): MoneyMeBackupV1 {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error("Backup file is not valid JSON.");
  }

  if (!isObject(parsed)) {
    throw new Error("Backup payload must be a JSON object.");
  }

  if (parsed.app !== "MoneyMe") {
    throw new Error("Selected file is not a MoneyMe backup.");
  }

  if (parsed.schemaVersion !== BACKUP_SCHEMA_VERSION) {
    throw new Error(
      `Unsupported backup schema version: ${String(parsed.schemaVersion)}`
    );
  }

  if (!isObject(parsed.data)) {
    throw new Error("Backup is missing its data section.");
  }

  const { categories, recipients, transactions } = parsed.data;
  if (
    !Array.isArray(categories) ||
    !Array.isArray(recipients) ||
    !Array.isArray(transactions)
  ) {
    throw new Error(
      "Backup data must contain categories, recipients, and transactions arrays."
    );
  }

  const validCategories: BackupCategoryEntry[] = categories.map((item, i) => {
    if (!isObject(item) || typeof item.name !== "string" || !item.name.trim()) {
      throw new Error(`Invalid category entry at index ${i}.`);
    }
    return {
      name: item.name.trim(),
      color: typeof item.color === "string" ? item.color : null,
      icon: typeof item.icon === "string" ? item.icon : null,
      isDefault: Boolean(item.isDefault),
      createdAt:
        typeof item.createdAt === "number" && Number.isFinite(item.createdAt)
          ? item.createdAt
          : Date.now(),
    };
  });

  const validRecipients: BackupRecipientEntry[] = recipients.map((item, i) => {
    if (
      !isObject(item) ||
      typeof item.displayName !== "string" ||
      !item.displayName.trim()
    ) {
      throw new Error(`Invalid recipient entry at index ${i}.`);
    }
    const normalized =
      typeof item.normalizedName === "string" && item.normalizedName.trim()
        ? item.normalizedName.trim().toLowerCase()
        : normalizeRecipientName(item.displayName);
    if (!normalized) {
      throw new Error(`Invalid recipient normalizedName at index ${i}.`);
    }
    return {
      normalizedName: normalized,
      displayName: item.displayName.trim(),
      categoryName:
        typeof item.categoryName === "string" && item.categoryName.trim()
          ? item.categoryName.trim()
          : null,
      lastSeenAt:
        typeof item.lastSeenAt === "number" && Number.isFinite(item.lastSeenAt)
          ? item.lastSeenAt
          : Date.now(),
    };
  });

  const validTransactions: BackupTransactionEntry[] = transactions.map(
    (item, i) => {
      if (!isObject(item)) {
        throw new Error(`Invalid transaction entry at index ${i}.`);
      }
      if (
        typeof item.amountMinor !== "number" ||
        !Number.isSafeInteger(item.amountMinor) ||
        item.amountMinor <= 0
      ) {
        throw new Error(`Invalid transaction amountMinor at index ${i}.`);
      }
      if (item.direction !== "debit" && item.direction !== "credit") {
        throw new Error(`Invalid transaction direction at index ${i}.`);
      }
      if (
        typeof item.recipientDisplayName !== "string" ||
        !item.recipientDisplayName.trim()
      ) {
        throw new Error(`Invalid transaction recipient at index ${i}.`);
      }
      if (typeof item.occurredAt !== "number" || !Number.isFinite(item.occurredAt)) {
        throw new Error(`Invalid transaction occurredAt at index ${i}.`);
      }
      if (typeof item.fingerprint !== "string" || !item.fingerprint.trim()) {
        throw new Error(`Invalid transaction fingerprint at index ${i}.`);
      }

      const source: TransactionSource =
        item.source === "manual" ? "manual" : "gpay_share";

      const rawProducts: TransactionProduct[] = [];
      if (Array.isArray(item.products)) {
        for (const p of item.products) {
          if (isObject(p)) {
            rawProducts.push({
              name: typeof p.name === "string" ? p.name : "",
              amount: typeof p.amount === "string" ? p.amount : "",
            });
          }
        }
      }
      const products = normalizeProducts(rawProducts);

      return {
        amountMinor: item.amountMinor,
        currency:
          typeof item.currency === "string" && item.currency.trim()
            ? item.currency.trim()
            : "INR",
        direction: item.direction,
        recipientNormalizedName:
          typeof item.recipientNormalizedName === "string" &&
          item.recipientNormalizedName.trim()
            ? item.recipientNormalizedName.trim().toLowerCase()
            : normalizeRecipientName(item.recipientDisplayName),
        recipientDisplayName: item.recipientDisplayName.trim(),
        categoryName:
          typeof item.categoryName === "string" && item.categoryName.trim()
            ? item.categoryName.trim()
            : null,
        occurredAt: item.occurredAt,
        fingerprint: item.fingerprint.trim(),
        rawShareTitle:
          typeof item.rawShareTitle === "string" ? item.rawShareTitle : null,
        source,
        account:
          typeof item.account === "string" && item.account.trim()
            ? item.account.trim()
            : "GPay",
        description:
          typeof item.description === "string" && item.description.trim()
            ? item.description.trim()
            : null,
        products,
        createdAt:
          typeof item.createdAt === "number" && Number.isFinite(item.createdAt)
            ? item.createdAt
            : item.occurredAt,
      };
    }
  );

  return {
    app: "MoneyMe",
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt:
      typeof parsed.exportedAt === "string"
        ? parsed.exportedAt
        : new Date().toISOString(),
    data: {
      categories: validCategories,
      recipients: validRecipients,
      transactions: validTransactions,
    },
  };
}

/**
 * Restores a validated backup inside a single atomic SQLite transaction.
 * Supports conflict-safe "merge" (deduplicates by fingerprint) and full "replace".
 */
export function restoreBackupSnapshot(
  db: SqliteExecutor,
  backup: MoneyMeBackupV1,
  options: { mode: RestoreMode } = { mode: "merge" }
): RestoreBackupResult {
  return db.withTransactionSync(() => {
    if (options.mode === "replace") {
      db.execSync(`
        DELETE FROM transactions;
        DELETE FROM recipients;
        DELETE FROM categories;
      `);
    }

    let categoriesAdded = 0;
    let recipientsUpserted = 0;
    let transactionsImported = 0;
    let transactionsSkipped = 0;

    const categoryIdByLowerName = new Map<string, number>();

    const ensureCategory = (
      name: string,
      meta?: { color: string | null; icon: string | null; isDefault: boolean; createdAt: number }
    ): number => {
      const key = name.trim().toLowerCase();
      const cached = categoryIdByLowerName.get(key);
      if (cached !== undefined) {
        return cached;
      }

      const existing = getCategoryByName(db, name);
      if (existing) {
        categoryIdByLowerName.set(key, existing.id);
        return existing.id;
      }

      const res = db.runSync(
        `INSERT INTO categories (name, color, icon, is_default, created_at)
         VALUES (?, ?, ?, ?, ?)`,
        [
          name.trim(),
          meta?.color ?? "#64748B",
          meta?.icon ?? "tag",
          meta?.isDefault ? 1 : 0,
          meta?.createdAt ?? Date.now(),
        ]
      );
      categoriesAdded += 1;
      categoryIdByLowerName.set(key, res.lastInsertRowId);
      return res.lastInsertRowId;
    };

    for (const cat of backup.data.categories) {
      ensureCategory(cat.name, cat);
    }

    for (const rec of backup.data.recipients) {
      const categoryId = rec.categoryName
        ? ensureCategory(rec.categoryName)
        : null;

      const existing = getRecipientByNormalizedName(db, rec.normalizedName);
      if (existing) {
        const nextCategoryId =
          options.mode === "replace"
            ? categoryId
            : existing.categoryId ?? categoryId;
        const nextLastSeen = Math.max(existing.lastSeenAt, rec.lastSeenAt);
        db.runSync(
          `UPDATE recipients
           SET display_name = ?, category_id = ?, last_seen_at = ?
           WHERE id = ?`,
          [rec.displayName, nextCategoryId, nextLastSeen, existing.id]
        );
      } else {
        db.runSync(
          `INSERT INTO recipients (normalized_name, display_name, category_id, last_seen_at)
           VALUES (?, ?, ?, ?)`,
          [rec.normalizedName, rec.displayName, categoryId, rec.lastSeenAt]
        );
      }
      recipientsUpserted += 1;
    }

    for (const tx of backup.data.transactions) {
      const duplicate = findTransactionByFingerprint(db, tx.fingerprint);
      if (duplicate) {
        transactionsSkipped += 1;
        continue;
      }

      const recipient = upsertRecipient(db, {
        displayName: tx.recipientDisplayName,
        seenAtMs: tx.occurredAt,
      });

      const categoryId = tx.categoryName
        ? ensureCategory(tx.categoryName)
        : null;

      db.runSync(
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
          tx.amountMinor,
          tx.currency,
          tx.direction,
          recipient.id,
          categoryId,
          tx.occurredAt,
          tx.fingerprint,
          tx.rawShareTitle,
          tx.source,
          tx.account ?? "GPay",
          tx.description ?? null,
          serializeProducts(tx.products),
          tx.createdAt,
        ]
      );
      transactionsImported += 1;
    }

    return {
      categoriesAdded,
      recipientsUpserted,
      transactionsImported,
      transactionsSkipped,
    };
  });
}
