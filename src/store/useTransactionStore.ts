import { create } from "zustand";

import { getDatabase } from "@/data/db/client";
import { exportBackupToFile } from "@/features/backup/backupFiles";
import {
  clearUncategorizedNotification,
  notifyUncategorizedRecipients,
} from "@/features/categorization/notifications";
import { syncRecurringReminders } from "@/features/recurring/recurringNotifications";
import {
  createTransactionStore,
  createTransactionStoreState,
  type HandleIncomingShareOptions,
  type IncomingShareBatchResult,
  type ManualTransactionInput,
  type PendingShareFallback,
  type ThemePreference,
  type ToastAction,
  type ToastActionKind,
  type ToastMessage,
  type ToastTone,
  type TransactionStoreDeps,
  type TransactionStoreState,
  type UpdateTransactionInput,
} from "./transactionStoreCore";

export {
  createTransactionStore,
  type HandleIncomingShareOptions,
  type IncomingShareBatchResult,
  type ManualTransactionInput,
  type PendingShareFallback,
  type ThemePreference,
  type ToastAction,
  type ToastActionKind,
  type ToastMessage,
  type ToastTone,
  type TransactionStoreDeps,
  type TransactionStoreState,
  type UpdateTransactionInput,
};

export const useTransactionStore = create<TransactionStoreState>(
  createTransactionStoreState({
    getDatabase,
    exportBackupToFile,
    notifyUncategorizedRecipients,
    clearUncategorizedNotification,
    syncRecurringReminders,
  })
);
