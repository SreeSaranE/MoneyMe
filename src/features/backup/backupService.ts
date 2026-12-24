import type {
  RecipientRecord,
  RecurringInterval,
  RecurringReminderDays,
  SqliteExecutor,
  TransactionProduct,
  TransactionSource,
} from "@/data/db/types";
import { listCategories } from "@/data/repositories/categoryRepository";
import { listRecurringPayments } from "@/data/repositories/recurringRepository";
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

export interface BackupRecurringEntry {
  name: string;
  normalizedName: string;
  amountMinor: number;
  currency: string;
  direction: CashflowDirection;
  interval: RecurringInterval;
  dayOfMonth: number | null;
  dayOfWeek: number | null;
  monthOfYear: number | null;
  startDate: number;
  account: string;
  categoryName: string | null;
  note: string | null;
  autoLog: boolean;
  reminderDaysBefore: RecurringReminderDays;
  isPaused: boolean;
  lastLoggedCycle: string | null;
  lastLoggedAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface MoneyMeBackupV1 {
  app: "MoneyMe";
  schemaVersion: typeof BACKUP_SCHEMA_VERSION;
  exportedAt: string;
  data: {
    categories: BackupCategoryEntry[];
    recipients: BackupRecipientEntry[];
    transactions: BackupTransactionEntry[];
    recurringPayments?: BackupRecurringEntry[];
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

  const recurringPayments: BackupRecurringEntry[] = listRecurringPayments(
    db
  ).map((rp) => ({
    name: rp.name,
    normalizedName: rp.normalizedName,
    amountMinor: rp.amountMinor,
    currency: rp.currency,
    direction: rp.direction,
    interval: rp.interval,
    dayOfMonth: rp.dayOfMonth,
    dayOfWeek: rp.dayOfWeek,
    monthOfYear: rp.monthOfYear,
    startDate: rp.startDate,
    account: rp.account,
    categoryName: rp.categoryName,
    note: rp.note,
    autoLog: rp.autoLog,
    reminderDaysBefore: rp.reminderDaysBefore,
    isPaused: rp.isPaused,
    lastLoggedCycle: rp.lastLoggedCycle,
    lastLoggedAt: rp.lastLoggedAt,
    createdAt: rp.createdAt,
    updatedAt: rp.updatedAt,
  }));

  return {
    app: "MoneyMe",
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date(nowMs).toISOString(),
    data: {
      categories,
      recipients,
      transactions,
      recurringPayments,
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

  let validRecurring: BackupRecurringEntry[] | undefined;
  if (parsed.data.recurringPayments !== undefined) {
    if (!Array.isArray(parsed.data.recurringPayments)) {
      throw new Error("Backup recurringPayments must be an array.");
    }
    validRecurring = parsed.data.recurringPayments.map((item, i) => {
      if (
        !isObject(item) ||
        typeof item.name !== "string" ||
        !item.name.trim()
      ) {
        throw new Error(`Invalid recurring payment at index ${i}.`);
      }
      if (
        typeof item.amountMinor !== "number" ||
        !Number.isSafeInteger(item.amountMinor) ||
        item.amountMinor <= 0
      ) {
        throw new Error(`Invalid recurring amountMinor at index ${i}.`);
      }
      if (item.direction !== "debit" && item.direction !== "credit") {
        throw new Error(`Invalid recurring direction at index ${i}.`);
      }
      if (
        item.interval !== "daily" &&
        item.interval !== "weekly" &&
        item.interval !== "monthly" &&
        item.interval !== "yearly"
      ) {
        throw new Error(`Invalid recurring interval at index ${i}.`);
      }
      if (!isValidTimestampMs(item.startDate)) {
        throw new Error(`Invalid recurring startDate at index ${i}.`);
      }
      const reminder =
        item.reminderDaysBefore === 0 ||
        item.reminderDaysBefore === 1 ||
        item.reminderDaysBefore === 3
          ? item.reminderDaysBefore
          : null;
      const cleanName = cleanRecipientDisplayName(item.name);
      const normName =
        typeof item.normalizedName === "string" && item.normalizedName.trim()
          ? normalizeRecipientName(item.normalizedName)
          : normalizeRecipientName(cleanName);
      const dayOfMonth =
        typeof item.dayOfMonth === "number" &&
        Number.isInteger(item.dayOfMonth) &&
        item.dayOfMonth >= 1 &&
        item.dayOfMonth <= 31
          ? item.dayOfMonth
          : null;
      const dayOfWeek =
        typeof item.dayOfWeek === "number" &&
        Number.isInteger(item.dayOfWeek) &&
        item.dayOfWeek >= 0 &&
        item.dayOfWeek <= 6
          ? item.dayOfWeek
          : null;
      const monthOfYear =
        typeof item.monthOfYear === "number" &&
        Number.isInteger(item.monthOfYear) &&
        item.monthOfYear >= 0 &&
        item.monthOfYear <= 11
          ? item.monthOfYear
          : null;
      const lastLoggedAt = isValidTimestampMs(item.lastLoggedAt)
        ? item.lastLoggedAt
        : null;
      const createdAt = isValidTimestampMs(item.createdAt)
        ? item.createdAt
        : Date.now();
      const updatedAt = isValidTimestampMs(item.updatedAt)
        ? item.updatedAt
        : createdAt;

      return {
        name: cleanName,
        normalizedName: normName,
        amountMinor: item.amountMinor,
        currency:
          typeof item.currency === "string" && item.currency.trim()
            ? item.currency.trim().toUpperCase()
            : "INR",
        direction: item.direction,
        interval: item.interval,
        dayOfMonth,
        dayOfWeek,
        monthOfYear,
        startDate: item.startDate,
        account:
          typeof item.account === "string" && item.account.trim()
            ? normalizeAccountLabel(item.account) || "GPay"
            : "GPay",
        categoryName:
          typeof item.categoryName === "string" && item.categoryName.trim()
            ? item.categoryName.trim()
            : null,
        note:
          typeof item.note === "string" && item.note.trim()
            ? item.note.trim()
            : null,
        autoLog: Boolean(item.autoLog),
        reminderDaysBefore: reminder,
        isPaused: Boolean(item.isPaused),
        lastLoggedCycle:
          typeof item.lastLoggedCycle === "string" &&
          item.lastLoggedCycle.trim()
            ? item.lastLoggedCycle.trim()
            : null,
        lastLoggedAt,
        createdAt,
        updatedAt,
      };
    });
  }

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
      ...(validRecurring !== undefined ? { recurringPayments: validRecurring } : {}),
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
        DELETE FROM recurring_payments;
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

    if (backup.data.recurringPayments && backup.data.recurringPayments.length > 0) {
      const existingRecurringKeys = new Set<string>();
      const makeRecurringKey = (entry: {
        normalizedName: string;
        direction: CashflowDirection;
        interval: RecurringInterval;
        amountMinor: number;
        dayOfMonth: number | null;
        dayOfWeek: number | null;
        monthOfYear: number | null;
      }) =>
        `${entry.normalizedName}|${entry.direction}|${entry.interval}|${entry.amountMinor}|${entry.dayOfMonth ?? ""}|${entry.dayOfWeek ?? ""}|${entry.monthOfYear ?? ""}`;

      if (options.mode === "merge") {
        for (const existing of listRecurringPayments(db)) {
          existingRecurringKeys.add(makeRecurringKey(existing));
        }
      }

      for (const rp of backup.data.recurringPayments) {
        const key = makeRecurringKey(rp);
        if (existingRecurringKeys.has(key)) {
          continue;
        }
        const catId = rp.categoryName
          ? ensureCategory(rp.categoryName, rp.direction)
          : null;
        db.runSync(
          `INSERT INTO recurring_payments (
             name,
             normalized_name,
             amount_minor,
             currency,
             direction,
             interval,
             day_of_month,
             day_of_week,
             month_of_year,
             start_date,
             account,
             category_id,
             note,
             auto_log,
             reminder_days_before,
             is_paused,
             last_logged_cycle,
             last_logged_at,
             created_at,
             updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            rp.name,
            rp.normalizedName,
            rp.amountMinor,
            rp.currency,
            rp.direction,
            rp.interval,
            rp.dayOfMonth,
            rp.dayOfWeek,
            rp.monthOfYear,
            rp.startDate,
            rp.account,
            catId,
            rp.note,
            rp.autoLog ? 1 : 0,
            rp.reminderDaysBefore,
            rp.isPaused ? 1 : 0,
            rp.lastLoggedCycle,
            rp.lastLoggedAt,
            rp.createdAt,
            rp.updatedAt,
          ]
        );
        existingRecurringKeys.add(key);
      }
    }

    return {
      categoriesAdded,
      recipientsUpserted,
      transactionsImported,
      transactionsSkipped,
    };
  });
}
