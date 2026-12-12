import type { ShareIntent } from "expo-share-intent";
import { create } from "zustand";

import { getDatabase } from "@/data/db/client";
import type {
  CategoryRecord,
  ThemePreference,
  TransactionProduct,
  TransactionWithDetails,
} from "@/data/db/types";
import {
  createCategory,
  deleteCategory,
  getCategoryByName,
  listCategories,
  updateCategory,
} from "@/data/repositories/categoryRepository";
import {
  getAppSettings,
  setDisplayName as persistDisplayName,
  setThemeMode as persistThemeMode,
} from "@/data/repositories/settingsRepository";
import {
  exportBackupToFile,
} from "@/features/backup/backupFiles";
import {
  restoreBackupSnapshot,
  type MoneyMeBackupV1,
  type RestoreBackupResult,
  type RestoreMode,
} from "@/features/backup/backupService";
import {
  listRecipientsWithStats,
  type LearnedRecipientSummary,
  type RecipientSummary,
  type UncategorizedRecipientSummary,
} from "@/data/repositories/recipientRepository";
import {
  deleteTransaction,
  listTransactions,
  recordTransaction,
  updateTransaction,
} from "@/data/repositories/transactionRepository";
import {
  forgetRecipientCategory,
  getCategorizationQueue,
  learnRecipientCategory,
} from "@/features/categorization/categorizationService";
import {
  clearUncategorizedNotification,
  notifyUncategorizedRecipients,
} from "@/features/categorization/notifications";
import type { TransactionDirection } from "@/features/parser/types";
import {
  processIncomingShareIntent,
  type ShareIntakeOutcome,
} from "@/features/share-intake/processShareIntent";
import { formatMinorCurrency } from "@/utils/formatters";

export type ToastTone = "success" | "info" | "warning" | "error";

export interface ToastMessage {
  id: number;
  tone: ToastTone;
  message: string;
}

export interface PendingShareFallback {
  rawTitle: string;
  reason: string;
  imageUri: string | null;
}

export interface ManualTransactionInput {
  recipientDisplayName: string;
  amountMinor: number;
  direction: TransactionDirection;
  occurredAt: number;
  categoryId: number | null;
  rememberForRecipient?: boolean;
  rawShareTitle?: string | null;
  account?: string;
  description?: string | null;
  products?: TransactionProduct[];
}

export interface UpdateTransactionInput {
  amountMinor?: number;
  direction?: TransactionDirection;
  occurredAt?: number;
  categoryId?: number | null;
  rememberForRecipient?: boolean;
  account?: string;
  description?: string | null;
  products?: TransactionProduct[];
}

interface TransactionStoreState {
  initialized: boolean;
  transactions: TransactionWithDetails[];
  categories: CategoryRecord[];
  uncategorizedCount: number;
  uncategorizedRecipients: UncategorizedRecipientSummary[];
  learnedRecipients: LearnedRecipientSummary[];
  recipients: RecipientSummary[];
  pendingRecipientCount: number;
  themeMode: ThemePreference;
  displayName: string;
  toast: ToastMessage | null;
  lastRawSharePayload: ShareIntent | null;
  pendingFallback: PendingShareFallback | null;

  bootstrap: () => void;
  refresh: () => void;
  handleIncomingShare: (shareIntent: ShareIntent) => ShareIntakeOutcome;
  addManualTransaction: (input: ManualTransactionInput) => boolean;
  editTransaction: (id: number, patch: UpdateTransactionInput) => boolean;
  removeTransaction: (id: number) => boolean;
  assignCategoryToRecipient: (recipientId: number, categoryId: number) => boolean;
  clearLearnedRecipientCategory: (recipientId: number) => boolean;
  addCategory: (input: { name: string; color?: string | null }) => boolean;
  editCategory: (
    id: number,
    patch: { name?: string; color?: string | null }
  ) => boolean;
  removeCategory: (id: number) => boolean;
  exportBackup: () => Promise<boolean>;
  restoreBackup: (
    backup: MoneyMeBackupV1,
    mode: RestoreMode
  ) => RestoreBackupResult | null;
  showToast: (tone: ToastTone, message: string) => void;
  dismissToast: () => void;
  clearPendingFallback: () => void;
  setThemeMode: (mode: ThemePreference) => void;
  setDisplayName: (name: string) => void;
}

let toastSequence = 1;

function nextToast(tone: ToastTone, message: string): ToastMessage {
  toastSequence += 1;
  return { id: toastSequence, tone, message };
}

function readSnapshot() {
  const db = getDatabase();
  const queue = getCategorizationQueue(db);
  const settings = getAppSettings(db);

  return {
    transactions: listTransactions(db),
    categories: listCategories(db),
    uncategorizedCount: queue.pendingTransactionCount,
    uncategorizedRecipients: queue.uncategorizedRecipients,
    learnedRecipients: queue.learnedRecipients,
    recipients: listRecipientsWithStats(db),
    pendingRecipientCount: queue.pendingRecipientCount,
    themeMode: settings.themeMode,
    displayName: settings.displayName,
  };
}

export const useTransactionStore = create<TransactionStoreState>((set, get) => ({
  initialized: false,
  transactions: [],
  categories: [],
  uncategorizedCount: 0,
  uncategorizedRecipients: [],
  learnedRecipients: [],
  recipients: [],
  pendingRecipientCount: 0,
  themeMode: "system",
  displayName: "",
  toast: null,
  lastRawSharePayload: null,
  pendingFallback: null,

  bootstrap() {
    if (get().initialized) {
      return;
    }
    try {
      const snapshot = readSnapshot();
      set({
        initialized: true,
        ...snapshot,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      set({
        initialized: true,
        toast: nextToast("error", `Database init failed: ${message}`),
      });
    }
  },

  refresh() {
    try {
      const snapshot = readSnapshot();
      set(snapshot);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      set({ toast: nextToast("error", `Failed to refresh: ${message}`) });
    }
  },

  handleIncomingShare(shareIntent) {
    set({ lastRawSharePayload: shareIntent });

    try {
      const db = getDatabase();
      const outcome = processIncomingShareIntent(db, shareIntent);

      if (outcome.kind === "created") {
        const snapshot = readSnapshot();
        const amountLabel = formatMinorCurrency(
          outcome.transaction.amountMinor,
          outcome.transaction.currency
        );
        const prep = outcome.transaction.direction === "credit" ? "from" : "to";
        const suffix = outcome.needsCategorization
          ? " · needs category"
          : outcome.transaction.categoryName
            ? ` · ${outcome.transaction.categoryName}`
            : "";

        set({
          ...snapshot,
          pendingFallback: null,
          toast: nextToast(
            "success",
            `Saved ${amountLabel} ${prep} ${outcome.transaction.recipientDisplayName}${suffix}`
          ),
        });

        if (outcome.needsCategorization) {
          void notifyUncategorizedRecipients(
            snapshot.pendingRecipientCount,
            outcome.recipient.displayName
          );
        }

        return outcome;
      }

      if (outcome.kind === "duplicate") {
        const amountLabel = formatMinorCurrency(
          outcome.transaction.amountMinor,
          outcome.transaction.currency
        );
        set({
          toast: nextToast(
            "info",
            `Already recorded: ${amountLabel} (${outcome.transaction.recipientDisplayName})`
          ),
        });
        return outcome;
      }

      set({
        pendingFallback: {
          rawTitle: outcome.rawTitle,
          reason: outcome.reason,
          imageUri: outcome.imageUri,
        },
        toast: nextToast(
          "warning",
          "Could not auto-read shared screenshot. Enter details manually."
        ),
      });
      return outcome;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const fallback: ShareIntakeOutcome = {
        kind: "unmatched",
        rawTitle: "",
        reason: message,
        imageUri: shareIntent.files?.[0]?.path ?? null,
      };
      set({
        pendingFallback: {
          rawTitle: "",
          reason: message,
          imageUri: fallback.imageUri,
        },
        toast: nextToast("error", `Share intake error: ${message}`),
      });
      return fallback;
    }
  },

  addManualTransaction(input) {
    try {
      const db = getDatabase();
      const result = recordTransaction(db, {
        amountMinor: input.amountMinor,
        direction: input.direction,
        recipientDisplayName: input.recipientDisplayName,
        occurredAt: input.occurredAt,
        // Passing undefined when null lets known recipients inherit their learned category.
        categoryIdOverride: input.categoryId ?? undefined,
        rawShareTitle: input.rawShareTitle ?? null,
        source: "manual",
        account: input.account,
        description: input.description,
        products: input.products,
      });

      if (result.status === "duplicate") {
        set({
          toast: nextToast("info", "Duplicate transaction already exists."),
        });
        return false;
      }

      if (input.rememberForRecipient && input.categoryId !== null) {
        learnRecipientCategory(db, {
          recipientId: result.recipient.id,
          categoryId: input.categoryId,
        });
      }

      const snapshot = readSnapshot();
      const amountLabel = formatMinorCurrency(
        result.transaction.amountMinor,
        result.transaction.currency
      );
      set({
        ...snapshot,
        pendingFallback: null,
        toast: nextToast(
          "success",
          `Added ${amountLabel} (${result.transaction.recipientDisplayName})`
        ),
      });
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      set({ toast: nextToast("error", message) });
      return false;
    }
  },

  editTransaction(id, patch) {
    try {
      const db = getDatabase();
      const updated = updateTransaction(db, id, {
        amountMinor: patch.amountMinor,
        direction: patch.direction,
        occurredAt: patch.occurredAt,
        categoryId: patch.categoryId,
        account: patch.account,
        description: patch.description,
        products: patch.products,
      });
      if (!updated) {
        set({ toast: nextToast("error", "Transaction not found.") });
        return false;
      }

      if (
        patch.rememberForRecipient &&
        patch.categoryId !== undefined &&
        patch.categoryId !== null
      ) {
        learnRecipientCategory(db, {
          recipientId: updated.recipientId,
          categoryId: patch.categoryId,
        });
      }

      const snapshot = readSnapshot();
      if (snapshot.pendingRecipientCount === 0) {
        void clearUncategorizedNotification();
      }

      set({
        ...snapshot,
        toast: nextToast(
          "success",
          patch.rememberForRecipient && patch.categoryId
            ? `Updated & learned category for ${updated.recipientDisplayName}.`
            : "Transaction updated."
        ),
      });
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      set({ toast: nextToast("error", message) });
      return false;
    }
  },

  removeTransaction(id) {
    try {
      const db = getDatabase();
      const deleted = deleteTransaction(db, id);
      if (!deleted) {
        set({ toast: nextToast("error", "Transaction not found.") });
        return false;
      }

      const snapshot = readSnapshot();
      if (snapshot.pendingRecipientCount === 0) {
        void clearUncategorizedNotification();
      }
      set({
        ...snapshot,
        toast: nextToast("info", "Transaction deleted."),
      });
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      set({ toast: nextToast("error", message) });
      return false;
    }
  },

  assignCategoryToRecipient(recipientId, categoryId) {
    try {
      const db = getDatabase();
      const learned = learnRecipientCategory(db, { recipientId, categoryId });
      const snapshot = readSnapshot();

      if (snapshot.pendingRecipientCount === 0) {
        void clearUncategorizedNotification();
      }

      const updatedSuffix =
        learned.backfilledCount > 0
          ? ` (${learned.backfilledCount} updated)`
          : "";

      set({
        ...snapshot,
        toast: nextToast(
          "success",
          `Learned ${learned.recipient.displayName} → ${learned.categoryName}${updatedSuffix}`
        ),
      });
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      set({ toast: nextToast("error", message) });
      return false;
    }
  },

  clearLearnedRecipientCategory(recipientId) {
    try {
      const db = getDatabase();
      const cleared = forgetRecipientCategory(db, recipientId);
      if (!cleared) {
        set({ toast: nextToast("error", "Recipient not found.") });
        return false;
      }

      const snapshot = readSnapshot();
      set({
        ...snapshot,
        toast: nextToast(
          "info",
          `Cleared learned rule for ${cleared.displayName}.`
        ),
      });
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      set({ toast: nextToast("error", message) });
      return false;
    }
  },

  addCategory(input) {
    try {
      const trimmed = input.name.trim();
      if (!trimmed) {
        set({ toast: nextToast("error", "Category name cannot be empty.") });
        return false;
      }
      const db = getDatabase();
      if (getCategoryByName(db, trimmed)) {
        set({
          toast: nextToast("warning", `Category "${trimmed}" already exists.`),
        });
        return false;
      }

      const created = createCategory(db, {
        name: trimmed,
        color: input.color ?? "#64748B",
      });
      const snapshot = readSnapshot();
      set({
        ...snapshot,
        toast: nextToast("success", `Added category "${created.name}".`),
      });
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      set({ toast: nextToast("error", message) });
      return false;
    }
  },

  editCategory(id, patch) {
    try {
      const db = getDatabase();
      if (patch.name !== undefined) {
        const trimmed = patch.name.trim();
        if (!trimmed) {
          set({ toast: nextToast("error", "Category name cannot be empty.") });
          return false;
        }
        const existingByName = getCategoryByName(db, trimmed);
        if (existingByName && existingByName.id !== id) {
          set({
            toast: nextToast("warning", `Category "${trimmed}" already exists.`),
          });
          return false;
        }
      }

      const updated = updateCategory(db, id, patch);
      if (!updated) {
        set({ toast: nextToast("error", "Category not found.") });
        return false;
      }

      const snapshot = readSnapshot();
      set({
        ...snapshot,
        toast: nextToast("success", `Updated category "${updated.name}".`),
      });
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      set({ toast: nextToast("error", message) });
      return false;
    }
  },

  removeCategory(id) {
    try {
      const db = getDatabase();
      const deleted = deleteCategory(db, id);
      if (!deleted) {
        set({ toast: nextToast("error", "Category not found.") });
        return false;
      }

      const snapshot = readSnapshot();
      set({
        ...snapshot,
        toast: nextToast("info", "Category deleted."),
      });
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      set({ toast: nextToast("error", message) });
      return false;
    }
  },

  async exportBackup() {
    try {
      const db = getDatabase();
      const result = await exportBackupToFile(db);
      set({
        toast: nextToast("success", `Exported ${result.fileName}`),
      });
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      set({ toast: nextToast("error", `Backup export failed: ${message}`) });
      return false;
    }
  },

  restoreBackup(backup, mode) {
    try {
      const db = getDatabase();
      const result = restoreBackupSnapshot(db, backup, { mode });
      const snapshot = readSnapshot();
      if (snapshot.pendingRecipientCount === 0) {
        void clearUncategorizedNotification();
      }
      set({
        ...snapshot,
        toast: nextToast(
          "success",
          `Restored ${result.transactionsImported} transactions (${result.transactionsSkipped} duplicates skipped).`
        ),
      });
      return result;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      set({ toast: nextToast("error", `Restore failed: ${message}`) });
      return null;
    }
  },

  showToast(tone, message) {
    set({ toast: nextToast(tone, message) });
  },

  dismissToast() {
    set({ toast: null });
  },

  clearPendingFallback() {
    set({ pendingFallback: null });
  },

  setThemeMode(mode) {
    try {
      const db = getDatabase();
      const saved = persistThemeMode(db, mode);
      set({ themeMode: saved });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      set({ toast: nextToast("error", `Failed to save theme: ${message}`) });
    }
  },

  setDisplayName(name) {
    try {
      const db = getDatabase();
      const saved = persistDisplayName(db, name);
      set({ displayName: saved });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      set({ toast: nextToast("error", `Failed to save name: ${message}`) });
    }
  },
}));
