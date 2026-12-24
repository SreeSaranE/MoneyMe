import type { ShareIntent } from "expo-share-intent";
import { createStore, type StateCreator, type StoreApi } from "zustand/vanilla";

import {
  TRANSACTION_ACCOUNTS,
  type CategoryRecord,
  type RecurringPaymentWithDetails,
  type SqliteExecutor,
  type TransactionProduct,
  type TransactionWithDetails,
} from "@/data/db/types";
import {
  createRecurringPayment,
  deleteRecurringPayment,
  listRecurringPayments,
  setRecurringPaymentPaused as persistRecurringPaused,
  updateRecurringPayment,
  type CreateRecurringPaymentInput,
  type UpdateRecurringPaymentInput,
} from "@/data/repositories/recurringRepository";
import {
  completeOnboarding as persistCompleteOnboarding,
  getHideBalanceOnStartup,
  getLastBackupAt,
  getOnboardingState,
  getThemePreference,
  saveHideBalanceOnStartup,
  saveLastBackupAt,
  saveSelectedAccounts,
  saveThemePreference,
  saveUserName,
  type ThemePreference,
} from "@/data/repositories/settingsRepository";
import {
  createCategory,
  deleteCategory,
  getCategoryById,
  getCategoryByName,
  listCategories,
  updateCategory,
} from "@/data/repositories/categoryRepository";
import {
  getRecipientStatsSnapshot,
  type LearnedRecipientSummary,
  type RecipientSummary,
  type UncategorizedRecipientSummary,
} from "@/data/repositories/recipientRepository";
import {
  deleteTransaction,
  getTransactionById,
  listTransactions,
  recordTransaction,
  recordTransfer,
  updateTransaction,
} from "@/data/repositories/transactionRepository";
import {
  restoreBackupSnapshot,
  type MoneyMeBackupV1,
  type RestoreBackupResult,
  type RestoreMode,
} from "@/features/backup/backupService";
import {
  forgetRecipientCategory,
  learnRecipientCategory,
} from "@/features/categorization/categorizationService";
import {
  DEFAULT_CATEGORY_ICON,
  getCategoryIconColor,
  resolveCategoryIconKey,
} from "@/features/categorization/categoryIcons";
import { sanitizeAccountList } from "@/features/onboarding/accountsCatalog";
import type { CashflowDirection } from "@/features/parser/types";
import {
  logRecurringPaymentAsTransaction,
  processDueAutoLogRecurring,
} from "@/features/recurring/recurringService";
import {
  processIncomingShareIntentBatch,
  type ShareIntakeOutcome,
} from "@/features/share-intake/processShareIntent";
import { formatMinorCurrency } from "@/utils/formatters";

export type { ThemePreference };

export type ToastTone = "success" | "info" | "warning" | "error";

export type ToastActionKind = "open_categories_rules" | "undo_delete";

export interface ToastAction {
  label: string;
  kind: ToastActionKind;
}

export interface ToastMessage {
  id: number;
  tone: ToastTone;
  message: string;
  action?: ToastAction;
}

export interface PendingShareFallback {
  rawTitle: string;
  reason: string;
  imageUri: string | null;
}

export interface HandleIncomingShareOptions {
  suppressUncategorizedReminder?: boolean;
}

export interface IncomingShareBatchResult {
  outcomes: ShareIntakeOutcome[];
  primaryOutcome: ShareIntakeOutcome;
  pendingRecipientCount: number;
  errorMessage: string | null;
}

export interface ManualTransactionInput {
  recipientDisplayName: string;
  amountMinor: number;
  direction: CashflowDirection;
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
  direction?: CashflowDirection;
  occurredAt?: number;
  categoryId?: number | null;
  rememberForRecipient?: boolean;
  account?: string;
  description?: string | null;
  products?: TransactionProduct[];
}

export interface SelfTransferInput {
  amountMinor: number;
  fromAccount: string;
  toAccount: string;
  occurredAt: number;
  description?: string | null;
}

export interface UpdateSelfTransferInput {
  amountMinor?: number;
  fromAccount?: string;
  toAccount?: string;
  occurredAt?: number;
  description?: string | null;
}

export interface TransactionStoreState {
  initialized: boolean;
  initError: string | null;
  onboardingCompleted: boolean | null;
  hasSavedAccounts: boolean;
  accounts: string[];
  userName: string;
  hideAmounts: boolean;
  hideBalanceOnStartup: boolean;
  themePreference: ThemePreference;
  lastBackupAt: number | null;
  lastDeletedTransaction: TransactionWithDetails | null;
  transactions: TransactionWithDetails[];
  recurringPayments: RecurringPaymentWithDetails[];
  categories: CategoryRecord[];
  uncategorizedRecipients: UncategorizedRecipientSummary[];
  learnedRecipients: LearnedRecipientSummary[];
  recipients: RecipientSummary[];
  pendingRecipientCount: number;
  toast: ToastMessage | null;
  pendingFallback: PendingShareFallback | null;
  pendingFallbackQueue: PendingShareFallback[];

  bootstrap: () => void;
  refresh: () => void;
  handleIncomingShare: (
    shareIntent: ShareIntent,
    options?: HandleIncomingShareOptions
  ) => ShareIntakeOutcome;
  handleIncomingShareDetailed: (
    shareIntent: ShareIntent,
    options?: HandleIncomingShareOptions
  ) => IncomingShareBatchResult;
  addManualTransaction: (input: ManualTransactionInput) => boolean;
  editTransaction: (id: number, patch: UpdateTransactionInput) => boolean;
  addSelfTransfer: (input: SelfTransferInput) => boolean;
  editSelfTransfer: (id: number, patch: UpdateSelfTransferInput) => boolean;
  removeTransaction: (id: number) => boolean;
  undoLastDelete: () => boolean;
  assignCategoryToRecipient: (
    recipientId: number,
    categoryId: number,
    direction?: CashflowDirection
  ) => boolean;
  clearLearnedRecipientCategory: (
    recipientId: number,
    direction?: CashflowDirection
  ) => boolean;
  addCategory: (input: {
    name: string;
    direction?: CashflowDirection;
    color?: string | null;
    icon?: string | null;
  }) => boolean;
  editCategory: (
    id: number,
    patch: {
      name?: string;
      direction?: CashflowDirection;
      color?: string | null;
      icon?: string | null;
    }
  ) => boolean;
  removeCategory: (id: number) => boolean;
  addRecurringPayment: (input: CreateRecurringPaymentInput) => boolean;
  editRecurringPayment: (
    id: number,
    patch: UpdateRecurringPaymentInput
  ) => boolean;
  removeRecurringPayment: (id: number) => boolean;
  setRecurringPaymentPaused: (id: number, isPaused: boolean) => boolean;
  logRecurringPaymentNow: (id: number) => boolean;
  runDueAutoLogRecurring: () => number;
  exportBackup: () => Promise<boolean>;
  restoreBackup: (
    backup: MoneyMeBackupV1,
    mode: RestoreMode
  ) => RestoreBackupResult | null;
  showToast: (tone: ToastTone, message: string) => void;
  dismissToast: () => void;
  enqueuePendingFallback: (fallback: PendingShareFallback) => void;
  clearPendingFallback: () => void;
  clearAllPendingFallbacks: () => void;
  completeOnboarding: (
    accounts: readonly string[],
    userName?: string
  ) => boolean;
  updateAccounts: (accounts: readonly string[]) => boolean;
  updateUserName: (userName: string) => boolean;
  toggleHideAmounts: () => void;
  setHideBalanceOnStartup: (enabled: boolean) => void;
  applyStartupBalancePrivacy: () => void;
  setThemePreference: (preference: ThemePreference) => void;
}

export interface TransactionStoreDeps {
  getDatabase: () => SqliteExecutor;
  exportBackupToFile: (
    db: SqliteExecutor
  ) => Promise<{ fileName: string; uri: string }>;
  notifyUncategorizedRecipients: (
    pendingCount: number,
    latestRecipientName: string
  ) => Promise<void>;
  clearUncategorizedNotification: () => Promise<void>;
  syncRecurringReminders?: (
    items: readonly RecurringPaymentWithDetails[]
  ) => Promise<void>;
}

function readRecipientSlice(db: SqliteExecutor) {
  const stats = getRecipientStatsSnapshot(db);
  return {
    uncategorizedRecipients: stats.uncategorizedRecipients,
    learnedRecipients: stats.learnedRecipients,
    recipients: stats.recipients,
    pendingRecipientCount: stats.pendingRecipientCount,
  };
}

function readLedgerSnapshot(db: SqliteExecutor) {
  return {
    transactions: listTransactions(db),
    ...readRecipientSlice(db),
  };
}

function readCategoriesAndLedgerSnapshot(db: SqliteExecutor) {
  return {
    categories: listCategories(db),
    transactions: listTransactions(db),
    recurringPayments: listRecurringPayments(db),
    ...readRecipientSlice(db),
  };
}

function readFullSnapshot(db: SqliteExecutor) {
  const onboarding = getOnboardingState(db);
  return {
    onboardingCompleted: onboarding.onboardingCompleted,
    hasSavedAccounts: onboarding.selectedAccounts.length > 0,
    accounts:
      onboarding.selectedAccounts.length > 0
        ? onboarding.selectedAccounts
        : [...TRANSACTION_ACCOUNTS],
    userName: onboarding.userName,
    hideBalanceOnStartup: getHideBalanceOnStartup(db),
    themePreference: getThemePreference(db),
    lastBackupAt: getLastBackupAt(db),
    categories: listCategories(db),
    transactions: listTransactions(db),
    recurringPayments: listRecurringPayments(db),
    ...readRecipientSlice(db),
  };
}

/**
 * Pure, dependency-injected Zustand state creator for MoneyMe.
 * Safe to import and test under Node without React Native or Expo runtimes.
 */
export function createTransactionStoreState(
  deps: TransactionStoreDeps
): StateCreator<TransactionStoreState> {
  let toastSequence = 1;
  const nextToast = (
    tone: ToastTone,
    message: string,
    action?: ToastAction
  ): ToastMessage => {
    toastSequence += 1;
    return action
      ? { id: toastSequence, tone, message, action }
      : { id: toastSequence, tone, message };
  };

  return (set, get) => ({
    initialized: false,
    initError: null,
    onboardingCompleted: null,
    hasSavedAccounts: false,
    accounts: [...TRANSACTION_ACCOUNTS],
    userName: "",
    hideAmounts: false,
    hideBalanceOnStartup: false,
    themePreference: "system",
    lastBackupAt: null,
    lastDeletedTransaction: null,
    transactions: [],
    recurringPayments: [],
    categories: [],
    uncategorizedRecipients: [],
    learnedRecipients: [],
    recipients: [],
    pendingRecipientCount: 0,
    toast: null,
    pendingFallback: null,
    pendingFallbackQueue: [],

    bootstrap() {
      if (get().initialized) {
        return;
      }
      try {
        const db = deps.getDatabase();
        const autoLogged = processDueAutoLogRecurring(db);
        const snapshot = readFullSnapshot(db);
        set({
          initialized: true,
          initError: null,
          ...snapshot,
          hideAmounts: snapshot.hideBalanceOnStartup,
          ...(autoLogged.loggedCount > 0
            ? {
                toast: nextToast(
                  "info",
                  `Auto-logged ${autoLogged.loggedCount} recurring ${autoLogged.loggedCount === 1 ? "payment" : "payments"}.`
                ),
              }
            : null),
        });
        void deps.syncRecurringReminders?.(snapshot.recurringPayments);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        set({
          initialized: false,
          initError: message,
          toast: nextToast("error", `Database init failed: ${message}`),
        });
      }
    },

    refresh() {
      try {
        const db = deps.getDatabase();
        const snapshot = readFullSnapshot(db);
        set({
          initialized: true,
          initError: null,
          ...snapshot,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        set({
          initError: message,
          toast: nextToast("error", `Failed to refresh: ${message}`),
        });
      }
    },

    handleIncomingShare(shareIntent, options) {
      return get().handleIncomingShareDetailed(shareIntent, options)
        .primaryOutcome;
    },

    handleIncomingShareDetailed(shareIntent, options) {
      let db: SqliteExecutor | null = null;
      try {
        db = deps.getDatabase();
        const outcomes = processIncomingShareIntentBatch(db, shareIntent);

        const created = outcomes.filter(
          (o): o is Extract<ShareIntakeOutcome, { kind: "created" }> =>
            o.kind === "created"
        );
        const duplicates = outcomes.filter(
          (o): o is Extract<ShareIntakeOutcome, { kind: "duplicate" }> =>
            o.kind === "duplicate"
        );
        const unmatched = outcomes.filter(
          (o): o is Extract<ShareIntakeOutcome, { kind: "unmatched" }> =>
            o.kind === "unmatched"
        );

        const newFallbacks: PendingShareFallback[] = unmatched.map((u) => ({
          rawTitle: u.rawTitle,
          reason: u.reason,
          imageUri: u.imageUri,
        }));
        const nextQueue = [...get().pendingFallbackQueue, ...newFallbacks];

        if (created.length > 0) {
          const snapshot = readLedgerSnapshot(db);
          let message: string;
          if (outcomes.length === 1) {
            const single = created[0];
            const amountLabel = formatMinorCurrency(
              single.transaction.amountMinor,
              single.transaction.currency
            );
            const prep =
              single.transaction.direction === "credit" ? "from" : "to";
            const suffix = single.needsCategorization
              ? " · needs category"
              : single.transaction.categoryName
                ? ` · ${single.transaction.categoryName}`
                : "";
            message = `Saved ${amountLabel} ${prep} ${single.transaction.recipientDisplayName}${suffix}`;
          } else {
            const parts = [
              `Saved ${created.length} transaction${created.length === 1 ? "" : "s"}`,
            ];
            if (duplicates.length > 0) {
              parts.push(`${duplicates.length} duplicate`);
            }
            if (unmatched.length > 0) {
              parts.push(`${unmatched.length} need manual entry`);
            }
            message = parts.join(" · ");
          }

          const latestUncat = created.find((o) => o.needsCategorization);
          set({
            ...snapshot,
            pendingFallbackQueue: nextQueue,
            pendingFallback: nextQueue[0] ?? null,
            toast: nextToast(
              unmatched.length > 0 ? "warning" : "success",
              message,
              latestUncat
                ? { label: "Categorize", kind: "open_categories_rules" }
                : undefined
            ),
          });

          if (latestUncat && !options?.suppressUncategorizedReminder) {
            void deps.notifyUncategorizedRecipients(
              snapshot.pendingRecipientCount,
              latestUncat.recipient.displayName
            );
          }

          return {
            outcomes,
            primaryOutcome: unmatched[0] ?? created[0],
            pendingRecipientCount: snapshot.pendingRecipientCount,
            errorMessage: null,
          };
        }

        if (unmatched.length > 0) {
          set({
            pendingFallbackQueue: nextQueue,
            pendingFallback: nextQueue[0] ?? null,
            toast: nextToast(
              "warning",
              unmatched.length === 1
                ? "Could not auto-read shared screenshot. Enter details manually."
                : `Could not auto-read ${unmatched.length} shared items. Enter details manually.`
            ),
          });
          return {
            outcomes,
            primaryOutcome: unmatched[0],
            pendingRecipientCount: get().pendingRecipientCount,
            errorMessage: null,
          };
        }

        if (duplicates.length === 1) {
          const dup = duplicates[0];
          const amountLabel = formatMinorCurrency(
            dup.transaction.amountMinor,
            dup.transaction.currency
          );
          set({
            toast: nextToast(
              "info",
              `Already recorded: ${amountLabel} (${dup.transaction.recipientDisplayName})`
            ),
          });
          return {
            outcomes,
            primaryOutcome: dup,
            pendingRecipientCount: get().pendingRecipientCount,
            errorMessage: null,
          };
        }

        const firstDup = duplicates[0];
        if (firstDup) {
          set({
            toast: nextToast(
              "info",
              `Already recorded ${duplicates.length} transactions.`
            ),
          });
          return {
            outcomes,
            primaryOutcome: firstDup,
            pendingRecipientCount: get().pendingRecipientCount,
            errorMessage: null,
          };
        }

        const emptyFallback: ShareIntakeOutcome = {
          kind: "unmatched",
          rawTitle: "",
          reason: "No shared content found.",
          imageUri: null,
        };
        const fallbackQueue = [
          ...get().pendingFallbackQueue,
          {
            rawTitle: emptyFallback.rawTitle,
            reason: emptyFallback.reason,
            imageUri: emptyFallback.imageUri,
          },
        ];
        set({
          pendingFallbackQueue: fallbackQueue,
          pendingFallback: fallbackQueue[0] ?? null,
          toast: nextToast(
            "warning",
            "Could not auto-read shared screenshot. Enter details manually."
          ),
        });
        return {
          outcomes: [emptyFallback],
          primaryOutcome: emptyFallback,
          pendingRecipientCount: get().pendingRecipientCount,
          errorMessage: null,
        };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        let recoveredSnapshot: Partial<ReturnType<typeof readLedgerSnapshot>> =
          {};
        if (db) {
          try {
            recoveredSnapshot = readLedgerSnapshot(db);
          } catch {
            // Preserve previous snapshot if SQLite cannot be read during error recovery.
          }
        }
        const fallback: ShareIntakeOutcome = {
          kind: "unmatched",
          rawTitle: "",
          reason: message,
          imageUri: shareIntent.files?.[0]?.path ?? null,
        };
        const nextQueue: PendingShareFallback[] = [
          ...get().pendingFallbackQueue,
          {
            rawTitle: "",
            reason: message,
            imageUri: fallback.imageUri,
          },
        ];
        set({
          ...recoveredSnapshot,
          pendingFallbackQueue: nextQueue,
          pendingFallback: nextQueue[0] ?? null,
          toast: nextToast("error", `Share intake error: ${message}`),
        });
        return {
          outcomes: [fallback],
          primaryOutcome: fallback,
          pendingRecipientCount:
            recoveredSnapshot.pendingRecipientCount ??
            get().pendingRecipientCount,
          errorMessage: message,
        };
      }
    },

    addManualTransaction(input) {
      try {
        const db = deps.getDatabase();
        const result = db.withTransactionSync(() => {
          if (input.categoryId !== null) {
            const category = getCategoryById(db, input.categoryId);
            if (!category) {
              throw new Error(`Category ${input.categoryId} not found`);
            }
            if (category.direction !== input.direction) {
              throw new Error(
                `Category "${category.name}" is for ${category.direction} transactions, not ${input.direction}`
              );
            }
          }

          const recorded = recordTransaction(db, {
            amountMinor: input.amountMinor,
            direction: input.direction,
            recipientDisplayName: input.recipientDisplayName,
            occurredAt: input.occurredAt,
            // Explicit null saves as Uncategorized; undefined inherits learned category.
            categoryIdOverride: input.categoryId,
            rawShareTitle: input.rawShareTitle ?? null,
            source: "manual",
            account: input.account,
            description: input.description,
            products: input.products,
          });

          if (
            recorded.status === "created" &&
            input.rememberForRecipient &&
            input.categoryId !== null
          ) {
            learnRecipientCategory(db, {
              recipientId: recorded.recipient.id,
              categoryId: input.categoryId,
              direction: input.direction,
            });
          }

          return recorded;
        });

        if (result.status === "duplicate") {
          set({
            toast: nextToast("info", "Duplicate transaction already exists."),
          });
          return false;
        }

        const snapshot = readLedgerSnapshot(db);
        if (snapshot.pendingRecipientCount === 0) {
          void deps.clearUncategorizedNotification();
        }
        const amountLabel = formatMinorCurrency(
          result.transaction.amountMinor,
          result.transaction.currency
        );
        set({
          ...snapshot,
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
        const db = deps.getDatabase();
        const existingBefore = getTransactionById(db, id);
        if (!existingBefore) {
          set({ toast: nextToast("error", "Transaction not found.") });
          return false;
        }
        if (existingBefore.direction === "transfer") {
          set({
            toast: nextToast(
              "error",
              "Self transfers must be edited from the transfer editor."
            ),
          });
          return false;
        }

        let learnedForRecipient = false;
        const updated = db.withTransactionSync(() => {
          const nextTx = updateTransaction(db, id, {
            amountMinor: patch.amountMinor,
            direction: patch.direction,
            occurredAt: patch.occurredAt,
            categoryId: patch.categoryId,
            account: patch.account,
            description: patch.description,
            products: patch.products,
          });
          if (!nextTx) {
            return null;
          }

          if (
            patch.rememberForRecipient &&
            nextTx.categoryId !== null &&
            nextTx.recipientId !== null &&
            nextTx.direction !== "transfer"
          ) {
            learnRecipientCategory(db, {
              recipientId: nextTx.recipientId,
              categoryId: nextTx.categoryId,
              direction: nextTx.direction,
            });
            learnedForRecipient = true;
          }

          return nextTx;
        });
        if (!updated) {
          set({ toast: nextToast("error", "Transaction not found.") });
          return false;
        }

        const snapshot = readLedgerSnapshot(db);
        if (snapshot.pendingRecipientCount === 0) {
          void deps.clearUncategorizedNotification();
        }

        set({
          ...snapshot,
          toast: nextToast(
            "success",
            learnedForRecipient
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

    addSelfTransfer(input) {
      try {
        const db = deps.getDatabase();
        const recorded = recordTransfer(db, {
          amountMinor: input.amountMinor,
          fromAccount: input.fromAccount,
          toAccount: input.toAccount,
          occurredAt: input.occurredAt,
          description: input.description,
        });

        if (recorded.status === "duplicate") {
          set({
            toast: nextToast("info", "Duplicate self transfer already exists."),
          });
          return false;
        }

        const snapshot = readLedgerSnapshot(db);
        const amountLabel = formatMinorCurrency(
          recorded.transaction.amountMinor,
          recorded.transaction.currency
        );
        set({
          ...snapshot,
          toast: nextToast(
            "success",
            `Transferred ${amountLabel} (${recorded.transaction.account} → ${recorded.transaction.toAccount})`
          ),
        });
        return true;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        set({ toast: nextToast("error", message) });
        return false;
      }
    },

    editSelfTransfer(id, patch) {
      try {
        const db = deps.getDatabase();
        const existing = getTransactionById(db, id);
        if (!existing) {
          set({ toast: nextToast("error", "Transfer not found.") });
          return false;
        }
        if (existing.direction !== "transfer") {
          set({ toast: nextToast("error", "Selected entry is not a self transfer.") });
          return false;
        }

        const updated = updateTransaction(db, id, {
          amountMinor: patch.amountMinor,
          occurredAt: patch.occurredAt,
          account: patch.fromAccount,
          toAccount: patch.toAccount,
          description: patch.description,
        });
        if (!updated) {
          set({ toast: nextToast("error", "Transfer not found.") });
          return false;
        }

        const snapshot = readLedgerSnapshot(db);
        set({
          ...snapshot,
          toast: nextToast("success", "Transfer updated."),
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
        const db = deps.getDatabase();
        const existing = getTransactionById(db, id);
        if (!existing) {
          set({ toast: nextToast("error", "Transaction not found.") });
          return false;
        }
        const deleted = deleteTransaction(db, id);
        if (!deleted) {
          set({ toast: nextToast("error", "Transaction not found.") });
          return false;
        }

        const snapshot = readLedgerSnapshot(db);
        if (snapshot.pendingRecipientCount === 0) {
          void deps.clearUncategorizedNotification();
        }
        set({
          ...snapshot,
          lastDeletedTransaction: existing,
          toast: nextToast("info", "Transaction deleted.", {
            label: "Undo",
            kind: "undo_delete",
          }),
        });
        return true;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        set({ toast: nextToast("error", message) });
        return false;
      }
    },

    undoLastDelete() {
      const target = get().lastDeletedTransaction;
      if (!target) {
        return false;
      }
      try {
        const db = deps.getDatabase();
        const restored =
          target.direction === "transfer"
            ? recordTransfer(db, {
                amountMinor: target.amountMinor,
                currency: target.currency,
                fromAccount: target.account,
                toAccount: target.toAccount ?? "",
                occurredAt: target.occurredAt,
                fingerprint: target.fingerprint,
                description: target.description,
                createdAt: target.createdAt,
              })
            : (() => {
                const cat =
                  target.categoryId !== null
                    ? getCategoryById(db, target.categoryId)
                    : null;
                const safeCategoryId =
                  cat && cat.direction === target.direction ? cat.id : null;
                return recordTransaction(db, {
                  amountMinor: target.amountMinor,
                  currency: target.currency,
                  direction: target.direction,
                  recipientDisplayName: target.recipientDisplayName,
                  occurredAt: target.occurredAt,
                  fingerprint: target.fingerprint,
                  rawShareTitle: target.rawShareTitle,
                  source: target.source,
                  account: target.account,
                  description: target.description,
                  products: target.products,
                  categoryIdOverride: safeCategoryId,
                  createdAt: target.createdAt,
                });
              })();

        if (restored.status === "duplicate") {
          set({
            ...readLedgerSnapshot(db),
            lastDeletedTransaction: null,
            toast: nextToast("info", "Transaction already exists."),
          });
          return false;
        }

        const snapshot = readLedgerSnapshot(db);
        set({
          ...snapshot,
          lastDeletedTransaction: null,
          toast: nextToast("success", "Transaction restored."),
        });
        return true;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        set({
          lastDeletedTransaction: null,
          toast: nextToast("error", `Could not restore: ${message}`),
        });
        return false;
      }
    },

    assignCategoryToRecipient(recipientId, categoryId, direction) {
      try {
        const db = deps.getDatabase();
        const learned = learnRecipientCategory(db, {
          recipientId,
          categoryId,
          direction,
        });
        const snapshot = readLedgerSnapshot(db);

        if (snapshot.pendingRecipientCount === 0) {
          void deps.clearUncategorizedNotification();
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

    clearLearnedRecipientCategory(recipientId, direction = "debit") {
      try {
        const db = deps.getDatabase();
        const cleared = forgetRecipientCategory(db, recipientId, direction);
        if (!cleared) {
          set({ toast: nextToast("error", "Recipient not found.") });
          return false;
        }

        const snapshot = readRecipientSlice(db);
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
        const direction: CashflowDirection = input.direction ?? "debit";
        const db = deps.getDatabase();
        if (getCategoryByName(db, trimmed, direction)) {
          set({
            toast: nextToast(
              "warning",
              `Category "${trimmed}" already exists.`
            ),
          });
          return false;
        }

        const resolvedIcon = input.icon
          ? resolveCategoryIconKey(input.icon)
          : DEFAULT_CATEGORY_ICON;
        const created = createCategory(db, {
          name: trimmed,
          direction,
          color: input.color ?? getCategoryIconColor(resolvedIcon),
          icon: resolvedIcon,
        });
        set({
          categories: listCategories(db),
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
        const db = deps.getDatabase();
        const existing = getCategoryById(db, id);
        if (!existing) {
          set({ toast: nextToast("error", "Category not found.") });
          return false;
        }

        const nextName =
          patch.name !== undefined ? patch.name.trim() : existing.name;
        if (!nextName) {
          set({
            toast: nextToast("error", "Category name cannot be empty."),
          });
          return false;
        }

        const nextDirection = patch.direction ?? existing.direction;
        const existingByName = getCategoryByName(db, nextName, nextDirection);
        if (existingByName && existingByName.id !== id) {
          set({
            toast: nextToast(
              "warning",
              `Category "${nextName}" already exists.`
            ),
          });
          return false;
        }

        const nextPatch =
          patch.icon !== undefined
            ? {
                ...patch,
                icon: patch.icon
                  ? resolveCategoryIconKey(patch.icon)
                  : DEFAULT_CATEGORY_ICON,
              }
            : patch;
        const updated = updateCategory(db, id, nextPatch);
        if (!updated) {
          set({ toast: nextToast("error", "Category not found.") });
          return false;
        }

        const snapshot = readCategoriesAndLedgerSnapshot(db);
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
        const db = deps.getDatabase();
        const deleted = deleteCategory(db, id);
        if (!deleted) {
          set({ toast: nextToast("error", "Category not found.") });
          return false;
        }

        const snapshot = readCategoriesAndLedgerSnapshot(db);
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

    addRecurringPayment(input) {
      try {
        const db = deps.getDatabase();
        const created = createRecurringPayment(db, input);
        const recurringPayments = listRecurringPayments(db);
        set({
          recurringPayments,
          toast: nextToast("success", `Added ${created.name}.`),
        });
        void deps.syncRecurringReminders?.(recurringPayments);
        return true;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        set({ toast: nextToast("error", message) });
        return false;
      }
    },

    editRecurringPayment(id, patch) {
      try {
        const db = deps.getDatabase();
        const updated = updateRecurringPayment(db, id, patch);
        if (!updated) {
          set({ toast: nextToast("error", "Recurring payment not found.") });
          return false;
        }
        const recurringPayments = listRecurringPayments(db);
        set({
          recurringPayments,
          toast: nextToast("success", `Updated ${updated.name}.`),
        });
        void deps.syncRecurringReminders?.(recurringPayments);
        return true;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        set({ toast: nextToast("error", message) });
        return false;
      }
    },

    removeRecurringPayment(id) {
      try {
        const db = deps.getDatabase();
        const deleted = deleteRecurringPayment(db, id);
        if (!deleted) {
          set({ toast: nextToast("error", "Recurring payment not found.") });
          return false;
        }
        const recurringPayments = listRecurringPayments(db);
        set({
          recurringPayments,
          toast: nextToast("info", "Recurring payment deleted."),
        });
        void deps.syncRecurringReminders?.(recurringPayments);
        return true;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        set({ toast: nextToast("error", message) });
        return false;
      }
    },

    setRecurringPaymentPaused(id, isPaused) {
      try {
        const db = deps.getDatabase();
        const updated = persistRecurringPaused(db, id, isPaused);
        if (!updated) {
          set({ toast: nextToast("error", "Recurring payment not found.") });
          return false;
        }
        const recurringPayments = listRecurringPayments(db);
        set({
          recurringPayments,
          toast: nextToast(
            "info",
            isPaused ? `Paused ${updated.name}.` : `Resumed ${updated.name}.`
          ),
        });
        void deps.syncRecurringReminders?.(recurringPayments);
        return true;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        set({ toast: nextToast("error", message) });
        return false;
      }
    },

    logRecurringPaymentNow(id) {
      try {
        const db = deps.getDatabase();
        const result = logRecurringPaymentAsTransaction(db, id);
        const snapshot = readLedgerSnapshot(db);
        const recurringPayments = listRecurringPayments(db);
        if (snapshot.pendingRecipientCount === 0) {
          void deps.clearUncategorizedNotification();
        }
        const amountLabel = formatMinorCurrency(
          result.transaction.amountMinor,
          result.transaction.currency
        );
        set({
          ...snapshot,
          recurringPayments,
          toast: nextToast(
            "success",
            `Logged ${result.recurring.name} (${amountLabel})`
          ),
        });
        void deps.syncRecurringReminders?.(recurringPayments);
        return true;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        set({ toast: nextToast("error", message) });
        return false;
      }
    },

    runDueAutoLogRecurring() {
      try {
        const db = deps.getDatabase();
        const autoLogged = processDueAutoLogRecurring(db);
        if (autoLogged.loggedCount === 0) {
          return 0;
        }
        const snapshot = readLedgerSnapshot(db);
        const recurringPayments = listRecurringPayments(db);
        set({
          ...snapshot,
          recurringPayments,
          toast: nextToast(
            "info",
            `Auto-logged ${autoLogged.loggedCount} recurring ${autoLogged.loggedCount === 1 ? "payment" : "payments"}.`
          ),
        });
        void deps.syncRecurringReminders?.(recurringPayments);
        return autoLogged.loggedCount;
      } catch {
        return 0;
      }
    },

    async exportBackup() {
      try {
        const db = deps.getDatabase();
        const result = await deps.exportBackupToFile(db);
        const backedUpAt = saveLastBackupAt(db);
        set({
          lastBackupAt: backedUpAt,
          toast: nextToast("success", `Exported ${result.fileName}`),
        });
        return true;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        set({
          toast: nextToast("error", `Backup export failed: ${message}`),
        });
        return false;
      }
    },

    restoreBackup(backup, mode) {
      try {
        const db = deps.getDatabase();
        const result = restoreBackupSnapshot(db, backup, { mode });
        const snapshot = readFullSnapshot(db);
        if (snapshot.pendingRecipientCount === 0) {
          void deps.clearUncategorizedNotification();
        }
        set({
          ...snapshot,
          lastDeletedTransaction: null,
          toast: nextToast(
            "success",
            `Restored ${result.transactionsImported} transactions (${result.transactionsSkipped} duplicates skipped).`
          ),
        });
        void deps.syncRecurringReminders?.(snapshot.recurringPayments);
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

    enqueuePendingFallback(fallback) {
      const current = get().pendingFallbackQueue;
      const head = current[0];
      if (
        head &&
        head.rawTitle === fallback.rawTitle &&
        head.reason === fallback.reason &&
        head.imageUri === fallback.imageUri
      ) {
        return;
      }
      const nextQueue = [...current, fallback];
      set({
        pendingFallbackQueue: nextQueue,
        pendingFallback: nextQueue[0] ?? null,
      });
    },

    clearPendingFallback() {
      const [, ...rest] = get().pendingFallbackQueue;
      set({
        pendingFallbackQueue: rest,
        pendingFallback: rest[0] ?? null,
      });
    },

    clearAllPendingFallbacks() {
      set({
        pendingFallbackQueue: [],
        pendingFallback: null,
      });
    },

    completeOnboarding(accounts, userName) {
      try {
        const db = deps.getDatabase();
        const persisted = persistCompleteOnboarding(db, accounts, userName);
        set({
          onboardingCompleted: true,
          hasSavedAccounts: true,
          accounts: persisted.selectedAccounts,
          userName: persisted.userName,
        });
        return true;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        set({
          toast: nextToast("error", `Could not save onboarding: ${message}`),
        });
        return false;
      }
    },

    updateAccounts(accounts) {
      const cleaned = sanitizeAccountList(accounts);
      if (cleaned.length === 0) {
        set({
          toast: nextToast("error", "Select at least one account."),
        });
        return false;
      }

      try {
        const db = deps.getDatabase();
        const persisted = saveSelectedAccounts(db, cleaned);
        set({
          hasSavedAccounts: true,
          accounts: persisted,
          toast: nextToast("success", "Accounts updated."),
        });
        return true;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        set({
          toast: nextToast("error", `Could not update accounts: ${message}`),
        });
        return false;
      }
    },

    updateUserName(userName) {
      try {
        const db = deps.getDatabase();
        const persisted = saveUserName(db, userName);
        set({
          userName: persisted,
          toast: nextToast(
            "success",
            persisted ? "Display name updated." : "Display name cleared."
          ),
        });
        return true;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        set({
          toast: nextToast("error", `Could not update name: ${message}`),
        });
        return false;
      }
    },

    toggleHideAmounts() {
      set({ hideAmounts: !get().hideAmounts });
    },

    setHideBalanceOnStartup(enabled) {
      try {
        const db = deps.getDatabase();
        const persisted = saveHideBalanceOnStartup(db, enabled);
        set({ hideBalanceOnStartup: persisted });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        set({
          toast: nextToast(
            "error",
            `Could not update privacy setting: ${message}`
          ),
        });
      }
    },

    applyStartupBalancePrivacy() {
      if (get().hideBalanceOnStartup && !get().hideAmounts) {
        set({ hideAmounts: true });
      }
    },

    setThemePreference(preference) {
      try {
        const db = deps.getDatabase();
        const persisted = saveThemePreference(db, preference);
        set({ themePreference: persisted });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        set({
          toast: nextToast(
            "error",
            `Could not update theme setting: ${message}`
          ),
        });
      }
    },
  });
}

/**
 * Creates a standalone vanilla Zustand store instance for Node tests.
 */
export function createTransactionStore(
  deps: TransactionStoreDeps
): StoreApi<TransactionStoreState> {
  return createStore<TransactionStoreState>(createTransactionStoreState(deps));
}
