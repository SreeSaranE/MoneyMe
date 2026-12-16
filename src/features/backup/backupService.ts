import type {
  RecipientRecord,
  SqliteExecutor,
  TransactionProduct,
  TransactionSource,
} from "@/data/db/types";
import { listCategories } from "@/data/repositories/categoryRepository";
import {
  listTransactions,
  normalizeProducts,
  serializeProducts,
} from "@/data/repositories/transactionRepository";
import { normalizeAccountLabel } from "@/features/onboarding/accountsCatalog";
import {
  cleanRecipientDisplayName,
  isValidTimestampMs,
  normalizeRecipientName,
} from "@/features/parser/normalizer";
import type {
  CashflowDirection,
  TransactionDirection,
} from "@/features/parser/types";

export const BACKUP_SCHEMA_VERSION = 1 as const;

const HEX_COLOR_REGEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const ICON_NAME_REGEX = /^[a-z0-9_-]{1,40}$/i;

export interface BackupCategoryEntry {
  name: string;
  direction?: CashflowDirection;
  color: string | null;
  icon: string | null;
  isDefault: boolean;
  createdAt: number;
}

export interface BackupRecipientEntry {
  normalizedName: string;
  displayName: string;
  categoryName: string | null;
  creditCategoryName?: string | null;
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
  toAccount?: string | null;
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
  credit_category_name: string | null;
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
    direction: cat.direction,
    color: cat.color,
    icon: cat.icon,
    isDefault: cat.isDefault,
    createdAt: cat.createdAt,
  }));

  const recipientRows = db.getAllSync<RawRecipientExportRow>(
    `SELECT
       r.normalized_name,
       r.display_name,
       dc.name AS category_name,
       cc.name AS credit_category_name,
       r.last_seen_at
     FROM recipients r
     LEFT JOIN categories dc ON dc.id = r.category_id
     LEFT JOIN categories cc ON cc.id = r.credit_category_id
     ORDER BY r.last_seen_at DESC`
  );

  const recipients: BackupRecipientEntry[] = recipientRows.map((row) => ({
    normalizedName: row.normalized_name,
    displayName: row.display_name,
    categoryName: row.category_name,
    creditCategoryName: row.credit_category_name,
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
      toAccount: tx.toAccount,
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
    let direction: CashflowDirection = "debit";
    if (item.direction !== undefined && item.direction !== null) {
      if (item.direction !== "debit" && item.direction !== "credit") {
        throw new Error(`Invalid category direction at index ${i}.`);
      }
      direction = item.direction;
    }
    let createdAt: number;
    if (item.createdAt === undefined || item.createdAt === null) {
      createdAt = Date.now();
    } else if (isValidTimestampMs(item.createdAt)) {
      createdAt = item.createdAt;
    } else {
      throw new Error(`Invalid category createdAt at index ${i}.`);
    }
    const trimmedColor =
      typeof item.color === "string" ? item.color.trim() : "";
    const trimmedIcon = typeof item.icon === "string" ? item.icon.trim() : "";
    return {
      name: item.name.trim(),
      direction,
      color: HEX_COLOR_REGEX.test(trimmedColor) ? trimmedColor : null,
      icon: ICON_NAME_REGEX.test(trimmedIcon) ? trimmedIcon : null,
      isDefault: Boolean(item.isDefault),
      createdAt,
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
    const displayName = cleanRecipientDisplayName(item.displayName);
    if (!displayName) {
      throw new Error(`Invalid recipient entry at index ${i}.`);
    }
    const normalized =
      typeof item.normalizedName === "string" && item.normalizedName.trim()
        ? normalizeRecipientName(item.normalizedName)
        : displayName.toLowerCase();
    if (!normalized) {
      throw new Error(`Invalid recipient normalizedName at index ${i}.`);
    }
    let lastSeenAt: number;
    if (item.lastSeenAt === undefined || item.lastSeenAt === null) {
      lastSeenAt = Date.now();
    } else if (isValidTimestampMs(item.lastSeenAt)) {
      lastSeenAt = item.lastSeenAt;
    } else {
      throw new Error(`Invalid recipient lastSeenAt at index ${i}.`);
    }
    return {
      normalizedName: normalized,
      displayName,
      categoryName:
        typeof item.categoryName === "string" && item.categoryName.trim()
          ? item.categoryName.trim()
          : null,
      creditCategoryName:
        typeof item.creditCategoryName === "string" &&
        item.creditCategoryName.trim()
          ? item.creditCategoryName.trim()
          : null,
      lastSeenAt,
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
      if (
        item.direction !== "debit" &&
        item.direction !== "credit" &&
        item.direction !== "transfer"
      ) {
        throw new Error(`Invalid transaction direction at index ${i}.`);
      }

      let account: string;
      let toAccount: string | null = null;
      let recipientDisplayName: string;
      let recipientNormalizedName: string;
      let categoryName: string | null;

      if (item.direction === "transfer") {
        const rawFrom =
          typeof item.account === "string"
            ? normalizeAccountLabel(item.account)
            : "";
        if (!rawFrom) {
          throw new Error(`Invalid transfer account at index ${i}.`);
        }
        const rawTo =
          typeof item.toAccount === "string"
            ? normalizeAccountLabel(item.toAccount)
            : "";
        if (!rawTo) {
          throw new Error(`Invalid transfer toAccount at index ${i}.`);
        }
        if (rawTo.toLowerCase() === rawFrom.toLowerCase()) {
          throw new Error(
            `Transfer source and destination accounts must be different at index ${i}.`
          );
        }
        account = rawFrom;
        toAccount = rawTo;
        recipientDisplayName = `${account} → ${toAccount}`;
        recipientNormalizedName = "";
        categoryName = null;
      } else {
        account =
          typeof item.account === "string" && normalizeAccountLabel(item.account)
            ? normalizeAccountLabel(item.account)
            : "GPay";
        if (
          typeof item.recipientDisplayName !== "string" ||
          !item.recipientDisplayName.trim()
        ) {
          throw new Error(`Invalid transaction recipient at index ${i}.`);
        }
        const cleanedDisplay = cleanRecipientDisplayName(
          item.recipientDisplayName
        );
        if (!cleanedDisplay) {
          throw new Error(`Invalid transaction recipient at index ${i}.`);
        }
        const normalized =
          typeof item.recipientNormalizedName === "string" &&
          item.recipientNormalizedName.trim()
            ? normalizeRecipientName(item.recipientNormalizedName)
            : cleanedDisplay.toLowerCase();
        if (!normalized) {
          throw new Error(`Invalid transaction recipient at index ${i}.`);
        }
        recipientDisplayName = cleanedDisplay;
        recipientNormalizedName = normalized;
        categoryName =
          typeof item.categoryName === "string" && item.categoryName.trim()
            ? item.categoryName.trim()
            : null;
      }

      if (!isValidTimestampMs(item.occurredAt)) {
        throw new Error(`Invalid transaction occurredAt at index ${i}.`);
      }
      if (typeof item.fingerprint !== "string" || !item.fingerprint.trim()) {
        throw new Error(`Invalid transaction fingerprint at index ${i}.`);
      }

      let createdAt: number;
      if (item.createdAt === undefined || item.createdAt === null) {
        createdAt = item.occurredAt;
      } else if (isValidTimestampMs(item.createdAt)) {
        createdAt = item.createdAt;
      } else {
        throw new Error(`Invalid transaction createdAt at index ${i}.`);
      }

      const source: TransactionSource =
        item.direction === "transfer"
          ? "manual"
          : item.source === "manual"
            ? "manual"
            : "gpay_share";

      const rawProducts: TransactionProduct[] = [];
      if (item.direction !== "transfer" && Array.isArray(item.products)) {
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
            ? item.currency.trim().toUpperCase()
            : "INR",
        direction: item.direction,
        recipientNormalizedName,
        recipientDisplayName,
        categoryName,
        occurredAt: item.occurredAt,
        fingerprint: item.fingerprint.trim(),
        rawShareTitle:
          item.direction === "transfer"
            ? null
            : typeof item.rawShareTitle === "string"
              ? item.rawShareTitle
              : null,
        source,
        account,
        toAccount,
        description:
          typeof item.description === "string" && item.description.trim()
            ? item.description.trim()
            : null,
        products,
        createdAt,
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

    const categoryIdByKey = new Map<string, number>();
    for (const existingCat of listCategories(db)) {
      categoryIdByKey.set(
        `${existingCat.direction}:${existingCat.name.trim().toLowerCase()}`,
        existingCat.id
      );
    }

    const ensureCategory = (
      name: string,
      direction: CashflowDirection = "debit",
      meta?: {
        color?: string | null;
        icon?: string | null;
        isDefault?: boolean;
        createdAt?: number;
      }
    ): number => {
      const trimmedName = name.trim();
      const key = `${direction}:${trimmedName.toLowerCase()}`;
      const cached = categoryIdByKey.get(key);
      if (cached !== undefined) {
        return cached;
      }

      const color = meta?.color?.trim() ? meta.color.trim() : "#64748B";
      const icon = meta?.icon?.trim() ? meta.icon.trim() : "tag";
      const res = db.runSync(
        `INSERT INTO categories (name, direction, color, icon, is_default, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          trimmedName,
          direction,
          color,
          icon,
          meta?.isDefault ? 1 : 0,
          meta?.createdAt ?? Date.now(),
        ]
      );
      categoriesAdded += 1;
      categoryIdByKey.set(key, res.lastInsertRowId);
      return res.lastInsertRowId;
    };

    for (const cat of backup.data.categories) {
      ensureCategory(cat.name, cat.direction ?? "debit", cat);
    }

    const recipientsByNormalized = new Map<string, RecipientRecord>();
    const recipientRows = db.getAllSync<{
      id: number;
      normalized_name: string;
      display_name: string;
      category_id: number | null;
      credit_category_id: number | null;
      last_seen_at: number;
    }>(
      "SELECT id, normalized_name, display_name, category_id, credit_category_id, last_seen_at FROM recipients"
    );
    for (const row of recipientRows) {
      recipientsByNormalized.set(row.normalized_name, {
        id: row.id,
        normalizedName: row.normalized_name,
        displayName: row.display_name,
        categoryId: row.category_id,
        creditCategoryId: row.credit_category_id,
        lastSeenAt: row.last_seen_at,
      });
    }

    const processedBackupRecipients = new Set<string>();
    for (const rec of backup.data.recipients) {
      const categoryId = rec.categoryName
        ? ensureCategory(rec.categoryName, "debit")
        : null;
      const creditCategoryId = rec.creditCategoryName
        ? ensureCategory(rec.creditCategoryName, "credit")
        : null;

      const existing = recipientsByNormalized.get(rec.normalizedName);
      if (existing) {
        const seenInThisBackup = processedBackupRecipients.has(
          rec.normalizedName
        );
        const nextCategoryId =
          options.mode === "replace" && !seenInThisBackup
            ? categoryId
            : existing.categoryId ?? categoryId;
        const nextCreditCategoryId =
          options.mode === "replace" && !seenInThisBackup
            ? creditCategoryId
            : existing.creditCategoryId ?? creditCategoryId;
        const isNewerOrSame = rec.lastSeenAt >= existing.lastSeenAt;
        const nextDisplay = isNewerOrSame
          ? rec.displayName
          : existing.displayName;
        const nextLastSeen = isNewerOrSame
          ? rec.lastSeenAt
          : existing.lastSeenAt;

        if (
          nextDisplay !== existing.displayName ||
          nextCategoryId !== existing.categoryId ||
          nextCreditCategoryId !== existing.creditCategoryId ||
          nextLastSeen !== existing.lastSeenAt
        ) {
          db.runSync(
            `UPDATE recipients
             SET display_name = ?, category_id = ?, credit_category_id = ?, last_seen_at = ?
             WHERE id = ?`,
            [
              nextDisplay,
              nextCategoryId,
              nextCreditCategoryId,
              nextLastSeen,
              existing.id,
            ]
          );
        }

        if (
          options.mode === "merge" &&
          existing.categoryId === null &&
          nextCategoryId !== null
        ) {
          db.runSync(
            `UPDATE transactions
             SET category_id = ?
             WHERE recipient_id = ? AND direction = 'debit' AND category_id IS NULL`,
            [nextCategoryId, existing.id]
          );
        }

        if (
          options.mode === "merge" &&
          existing.creditCategoryId === null &&
          nextCreditCategoryId !== null
        ) {
          db.runSync(
            `UPDATE transactions
             SET category_id = ?
             WHERE recipient_id = ? AND direction = 'credit' AND category_id IS NULL`,
            [nextCreditCategoryId, existing.id]
          );
        }

        recipientsByNormalized.set(rec.normalizedName, {
          ...existing,
          displayName: nextDisplay,
          categoryId: nextCategoryId,
          creditCategoryId: nextCreditCategoryId,
          lastSeenAt: nextLastSeen,
        });
      } else {
        const insertRecipient = db.runSync(
          `INSERT INTO recipients (normalized_name, display_name, category_id, credit_category_id, last_seen_at)
           VALUES (?, ?, ?, ?, ?)`,
          [
            rec.normalizedName,
            rec.displayName,
            categoryId,
            creditCategoryId,
            rec.lastSeenAt,
          ]
        );
        recipientsByNormalized.set(rec.normalizedName, {
          id: insertRecipient.lastInsertRowId,
          normalizedName: rec.normalizedName,
          displayName: rec.displayName,
          categoryId,
          creditCategoryId,
          lastSeenAt: rec.lastSeenAt,
        });
      }

      if (!processedBackupRecipients.has(rec.normalizedName)) {
        processedBackupRecipients.add(rec.normalizedName);
        recipientsUpserted += 1;
      }
    }

    const existingFingerprints = new Set<string>();
    if (options.mode === "merge") {
      const fpRows = db.getAllSync<{ fingerprint: string }>(
        "SELECT fingerprint FROM transactions"
      );
      for (const row of fpRows) {
        existingFingerprints.add(row.fingerprint);
      }
    }

    for (const tx of backup.data.transactions) {
      if (existingFingerprints.has(tx.fingerprint)) {
        transactionsSkipped += 1;
        continue;
      }

      if (tx.direction === "transfer") {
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
             to_account,
             description,
             products,
             created_at
           ) VALUES (?, ?, 'transfer', NULL, NULL, ?, ?, NULL, 'manual', ?, ?, ?, NULL, ?)`,
          [
            tx.amountMinor,
            tx.currency,
            tx.occurredAt,
            tx.fingerprint,
            tx.account ?? "GPay",
            tx.toAccount ?? null,
            tx.description ?? null,
            tx.createdAt,
          ]
        );
        existingFingerprints.add(tx.fingerprint);
        transactionsImported += 1;
        continue;
      }

      let recipient = recipientsByNormalized.get(tx.recipientNormalizedName);
      if (recipient) {
        if (tx.occurredAt > recipient.lastSeenAt) {
          db.runSync(
            `UPDATE recipients
             SET display_name = ?, last_seen_at = ?
             WHERE id = ?`,
            [tx.recipientDisplayName, tx.occurredAt, recipient.id]
          );
          recipient = {
            ...recipient,
            displayName: tx.recipientDisplayName,
            lastSeenAt: tx.occurredAt,
          };
          recipientsByNormalized.set(tx.recipientNormalizedName, recipient);
        }
      } else {
        const insertRec = db.runSync(
          `INSERT INTO recipients (normalized_name, display_name, category_id, credit_category_id, last_seen_at)
           VALUES (?, ?, NULL, NULL, ?)`,
          [tx.recipientNormalizedName, tx.recipientDisplayName, tx.occurredAt]
        );
        recipient = {
          id: insertRec.lastInsertRowId,
          normalizedName: tx.recipientNormalizedName,
          displayName: tx.recipientDisplayName,
          categoryId: null,
          creditCategoryId: null,
          lastSeenAt: tx.occurredAt,
        };
        recipientsByNormalized.set(tx.recipientNormalizedName, recipient);
      }

      const categoryId = tx.categoryName
        ? ensureCategory(tx.categoryName, tx.direction)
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
           to_account,
           description,
           products,
           created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)`,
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
      existingFingerprints.add(tx.fingerprint);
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
