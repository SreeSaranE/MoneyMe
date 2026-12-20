import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ShareIntent } from "expo-share-intent";

import { getCategoryByName } from "@/data/repositories/categoryRepository";
import {
  getHideBalanceOnStartup,
  getOnboardingState,
  getSetting,
  saveHideBalanceOnStartup,
} from "@/data/repositories/settingsRepository";
import { exportBackupSnapshot } from "@/features/backup/backupService";
import { createTransactionStore } from "@/store/transactionStoreCore";
import { createTestDatabase } from "./sqliteTestHelper";

function makeShareFile(fileName: string, path: string | null = null) {
  return {
    fileName,
    mimeType: "image/png",
    path: path ?? `file:///cache/${fileName}`,
    size: 1024,
    width: 1080,
    height: 2400,
    duration: null,
  };
}

function makeShareIntent(
  files: ReturnType<typeof makeShareFile>[],
  overrides?: Partial<ShareIntent>
): ShareIntent {
  return {
    type: "media",
    files,
    text: null,
    webUrl: null,
    meta: null,
    ...overrides,
  };
}

function createTestStore(options?: {
  shouldThrowDb?: boolean;
  exportShouldFail?: boolean;
}) {
  const handle = createTestDatabase();
  let shouldThrowDb = options?.shouldThrowDb ?? false;
  let exportShouldFail = options?.exportShouldFail ?? false;

  const notifyCalls: Array<{ pendingCount: number; latestRecipientName: string }> =
    [];
  let clearNotificationCalls = 0;
  let exportCalls = 0;

  const store = createTransactionStore({
    getDatabase() {
      if (shouldThrowDb) {
        throw new Error("DB open failed");
      }
      return handle.db;
    },
    async exportBackupToFile() {
      exportCalls += 1;
      if (exportShouldFail) {
        throw new Error("Share sheet unavailable");
      }
      return {
        fileName: "moneyme-backup-test.json",
        uri: "file:///cache/moneyme-backup-test.json",
      };
    },
    async notifyUncategorizedRecipients(pendingCount, latestRecipientName) {
      notifyCalls.push({ pendingCount, latestRecipientName });
    },
    async clearUncategorizedNotification() {
      clearNotificationCalls += 1;
    },
  });

  return {
    store,
    db: handle.db,
    close: handle.close,
    notifyCalls,
    getClearNotificationCalls: () => clearNotificationCalls,
    getExportCalls: () => exportCalls,
    setShouldThrowDb: (next: boolean) => {
      shouldThrowDb = next;
    },
    setExportShouldFail: (next: boolean) => {
      exportShouldFail = next;
    },
  };
}

describe("useTransactionStore core", () => {
  it("bootstrap handles init errors without locking initialized and recovers on retry/refresh", () => {
    const ctx = createTestStore({ shouldThrowDb: true });
    try {
      ctx.store.getState().bootstrap();
      let state = ctx.store.getState();
      assert.equal(state.initialized, false);
      assert.equal(state.initError, "DB open failed");
      assert.equal(state.toast?.tone, "error");

      // Subsequent retry succeeds once DB recovers.
      ctx.setShouldThrowDb(false);
      ctx.store.getState().bootstrap();
      state = ctx.store.getState();
      assert.equal(state.initialized, true);
      assert.equal(state.initError, null);
      assert.ok(state.categories.length > 0);

      // refresh surfaces failure without losing initialized, then recovers cleanly.
      ctx.setShouldThrowDb(true);
      ctx.store.getState().refresh();
      state = ctx.store.getState();
      assert.equal(state.initError, "DB open failed");
      assert.equal(state.toast?.tone, "error");

      ctx.setShouldThrowDb(false);
      ctx.store.getState().refresh();
      state = ctx.store.getState();
      assert.equal(state.initError, null);
    } finally {
      ctx.close();
    }
  });

  it("addManualTransaction preserves explicit null categoryId, atomically learns rules, and blocks duplicates", () => {
    const ctx = createTestStore();
    try {
      ctx.store.getState().bootstrap();
      const groceries = getCategoryByName(ctx.db, "Groceries");
      assert.ok(groceries);

      // First manual tx learns recipient -> Groceries and clears notification queue.
      const firstOk = ctx.store.getState().addManualTransaction({
        recipientDisplayName: "K M STORES",
        amountMinor: 1500,
        direction: "debit",
        occurredAt: 1796369482000,
        categoryId: groceries.id,
        rememberForRecipient: true,
        account: "GPay",
        description: "Milk",
        products: [{ name: "Milk", amount: "15.00" }],
      });
      assert.equal(firstOk, true);
      assert.equal(ctx.getClearNotificationCalls(), 1);
      assert.equal(ctx.store.getState().learnedRecipients.length, 1);
      assert.equal(ctx.store.getState().transactions[0].categoryId, groceries.id);

      // Explicit categoryId: null MUST stay uncategorized even for a learned recipient.
      const uncatOk = ctx.store.getState().addManualTransaction({
        recipientDisplayName: "K M STORES",
        amountMinor: 2500,
        direction: "debit",
        occurredAt: 1796369582000,
        categoryId: null,
        rememberForRecipient: false,
      });
      assert.equal(uncatOk, true);
      const stateAfterUncat = ctx.store.getState();
      assert.equal(stateAfterUncat.transactions[0].categoryId, null);
      assert.equal(stateAfterUncat.uncategorizedCount, 1);

      // Exact duplicate (same epoch second, amount, direction, recipient) is rejected.
      const dupOk = ctx.store.getState().addManualTransaction({
        recipientDisplayName: "K M STORES",
        amountMinor: 2500,
        direction: "debit",
        occurredAt: 1796369582900,
        categoryId: null,
      });
      assert.equal(dupOk, false);
      assert.equal(ctx.store.getState().toast?.tone, "info");
      assert.equal(ctx.store.getState().transactions.length, 2);
    } finally {
      ctx.close();
    }
  });

  it("editTransaction and removeTransaction update ledger, learn categories, and clear notifications", () => {
    const ctx = createTestStore();
    try {
      ctx.store.getState().bootstrap();
      const refunds = getCategoryByName(ctx.db, "Refunds", "credit");
      assert.ok(refunds);

      ctx.store.getState().addManualTransaction({
        recipientDisplayName: "Cafe Corner",
        amountMinor: 5000,
        direction: "debit",
        occurredAt: 1796369482000,
        categoryId: null,
      });
      const tx = ctx.store.getState().transactions[0];
      assert.ok(tx);
      assert.equal(ctx.store.getState().pendingRecipientCount, 1);

      const clearsBeforeEdit = ctx.getClearNotificationCalls();
      const edited = ctx.store.getState().editTransaction(tx.id, {
        amountMinor: 6500,
        direction: "credit",
        categoryId: refunds.id,
        rememberForRecipient: true,
        description: "Refund",
        products: [{ name: "Latte", amount: "65" }],
      });
      assert.equal(edited, true);
      assert.equal(ctx.getClearNotificationCalls(), clearsBeforeEdit + 1);

      let updated = ctx.store.getState().transactions[0];
      assert.equal(updated.amountMinor, 6500);
      assert.equal(updated.direction, "credit");
      assert.equal(updated.categoryId, refunds.id);
      assert.equal(updated.description, "Refund");
      assert.deepEqual(updated.products, [{ name: "Latte", amount: "65" }]);
      assert.equal(ctx.store.getState().learnedRecipients.length, 1);
      assert.equal(ctx.store.getState().learnedRecipients[0].direction, "credit");

      // Missing transaction IDs return false cleanly.
      assert.equal(
        ctx.store.getState().editTransaction(999999, { amountMinor: 100 }),
        false
      );
      assert.equal(ctx.store.getState().toast?.tone, "error");
      assert.equal(ctx.store.getState().removeTransaction(999999), false);

      // Missing categoryId surfaces explicit category validation error rather than raw FK failure (M11).
      assert.equal(
        ctx.store.getState().editTransaction(tx.id, { categoryId: 999999 }),
        false
      );
      assert.equal(ctx.store.getState().toast?.tone, "error");
      assert.match(
        ctx.store.getState().toast?.message ?? "",
        /Category 999999 not found/
      );

      // Omitting patch.categoryId when rememberForRecipient is true learns the existing category (L6).
      const groceries = getCategoryByName(ctx.db, "Groceries", "debit");
      assert.ok(groceries);
      ctx.store.getState().addManualTransaction({
        recipientDisplayName: "Corner Bakery",
        amountMinor: 3000,
        direction: "debit",
        occurredAt: 1796369600000,
        categoryId: groceries.id,
        rememberForRecipient: false,
      });
      ctx.store.getState().addManualTransaction({
        recipientDisplayName: "Corner Bakery",
        amountMinor: 4000,
        direction: "debit",
        occurredAt: 1796369700000,
        categoryId: null,
        rememberForRecipient: false,
      });
      const categorizedBakeryTx = ctx.store
        .getState()
        .transactions.find(
          (item) =>
            item.recipientDisplayName === "Corner Bakery" &&
            item.categoryId === groceries.id
        );
      assert.ok(categorizedBakeryTx);
      assert.equal(ctx.store.getState().learnedRecipients.length, 1);

      assert.equal(
        ctx.store.getState().editTransaction(categorizedBakeryTx.id, {
          amountMinor: 3500,
          rememberForRecipient: true,
        }),
        true
      );
      assert.match(
        ctx.store.getState().toast?.message ?? "",
        /Updated & learned category for Corner Bakery\./
      );
      assert.equal(
        ctx.store
          .getState()
          .learnedRecipients.some(
            (r) =>
              r.displayName === "Corner Bakery" && r.categoryId === groceries.id
          ),
        true
      );
      assert.equal(
        ctx.store
          .getState()
          .transactions.filter(
            (t) =>
              t.recipientDisplayName === "Corner Bakery" &&
              t.categoryId === groceries.id
          ).length,
        2
      );

      // Removing last transaction updates ledger and clears notifications.
      const clearsBeforeDelete = ctx.getClearNotificationCalls();
      assert.equal(ctx.store.getState().removeTransaction(tx.id), true);
      assert.equal(ctx.getClearNotificationCalls(), clearsBeforeDelete + 1);
      assert.equal(
        ctx.store.getState().transactions.some((t) => t.id === tx.id),
        false
      );
    } finally {
      ctx.close();
    }
  });

  it("handleIncomingShare emits a single notification per call, handles duplicates, and drains fallback queue", () => {
    const ctx = createTestStore();
    try {
      ctx.store.getState().bootstrap();

      let notifications = 0;
      const unsubscribe = ctx.store.subscribe(() => {
        notifications += 1;
      });

      const validShare = makeShareIntent([
        makeShareFile("1796369482 - 10.00 To K M STORES on Google Pay.png"),
      ]);
      const outcome1 = ctx.store.getState().handleIncomingShare(validShare);
      assert.equal(outcome1.kind, "created");
      assert.equal(notifications, 1);
      assert.equal(ctx.store.getState().lastRawSharePayload, validShare);
      assert.equal(ctx.notifyCalls.length, 1);
      assert.deepEqual(ctx.notifyCalls[0], {
        pendingCount: 1,
        latestRecipientName: "K M STORES",
      });

      // Duplicate share does not create another transaction.
      const dupOutcome = ctx.store.getState().handleIncomingShare(validShare);
      assert.equal(dupOutcome.kind, "duplicate");
      assert.equal(ctx.store.getState().transactions.length, 1);
      assert.equal(ctx.store.getState().toast?.tone, "info");

      // Multi-file mixed share: 1 matched, 1 duplicate, 2 unmatched.
      const mixedShare = makeShareIntent([
        makeShareFile("1796369482 - 10.00 To K M STORES on Google Pay.png"),
        makeShareFile("1796369500 - 42.50 From RAVI on Google Pay.png"),
        makeShareFile("IMG_2026_1.png", "file:///cache/IMG_2026_1.png"),
        makeShareFile("IMG_2026_2.png", "file:///cache/IMG_2026_2.png"),
      ]);
      const mixedOutcome = ctx.store.getState().handleIncomingShare(mixedShare);
      assert.equal(mixedOutcome.kind, "unmatched");
      assert.equal(ctx.store.getState().transactions.length, 2);
      assert.equal(ctx.store.getState().pendingFallbackQueue.length, 2);
      assert.equal(
        ctx.store.getState().pendingFallback?.imageUri,
        "file:///cache/IMG_2026_1.png"
      );

      // Empty share appends without clobbering existing fallback queue.
      const emptyOutcome = ctx.store
        .getState()
        .handleIncomingShare(makeShareIntent([]));
      assert.equal(emptyOutcome.kind, "unmatched");
      assert.equal(ctx.store.getState().pendingFallbackQueue.length, 3);
      assert.equal(
        ctx.store.getState().pendingFallback?.imageUri,
        "file:///cache/IMG_2026_1.png"
      );

      // Draining queue shifts item-by-item cleanly to null.
      ctx.store.getState().clearPendingFallback();
      assert.equal(
        ctx.store.getState().pendingFallback?.imageUri,
        "file:///cache/IMG_2026_2.png"
      );
      ctx.store.getState().clearPendingFallback();
      assert.equal(ctx.store.getState().pendingFallback?.imageUri, null);
      assert.equal(ctx.store.getState().pendingFallbackQueue.length, 1);
      ctx.store.getState().clearPendingFallback();
      assert.equal(ctx.store.getState().pendingFallback, null);
      assert.equal(ctx.store.getState().pendingFallbackQueue.length, 0);

      // clearAllPendingFallbacks clears a multi-item queue at once.
      ctx.store
        .getState()
        .handleIncomingShare(
          makeShareIntent([
            makeShareFile("IMG_A.png", "file:///cache/IMG_A.png"),
            makeShareFile("IMG_B.png", "file:///cache/IMG_B.png"),
          ])
        );
      assert.equal(ctx.store.getState().pendingFallbackQueue.length, 2);
      ctx.store.getState().clearAllPendingFallbacks();
      assert.equal(ctx.store.getState().pendingFallback, null);
      assert.equal(ctx.store.getState().pendingFallbackQueue.length, 0);

      // Mid-batch DB write failure keeps Zustand in sync with SQLite and uses the failing file's imageUri (L7).
      let insertCount = 0;
      const origRunSync = ctx.db.runSync.bind(ctx.db);
      ctx.db.runSync = (sql, params) => {
        if (sql.includes("INSERT INTO transactions")) {
          insertCount += 1;
          if (insertCount === 2) {
            throw new Error("Simulated batch write failure");
          }
        }
        return origRunSync(sql, params);
      };
      const partialOutcome = ctx.store.getState().handleIncomingShare(
        makeShareIntent([
          makeShareFile(
            "1796369600 - 30.00 To Bakery One on Google Pay.png",
            "file:///cache/bakery1.png"
          ),
          makeShareFile(
            "1796369660 - 40.00 To Bakery Two on Google Pay.png",
            "file:///cache/bakery2.png"
          ),
        ])
      );
      ctx.db.runSync = origRunSync;
      assert.equal(partialOutcome.kind, "unmatched");
      assert.equal(
        ctx.store
          .getState()
          .transactions.some((t) => t.recipientDisplayName === "Bakery One"),
        true
      );
      assert.equal(ctx.store.getState().pendingFallbackQueue.length, 1);
      assert.equal(
        ctx.store.getState().pendingFallback?.imageUri,
        "file:///cache/bakery2.png"
      );

      // suppressUncategorizedReminder skips reminder notification while returning detailed batch result.
      ctx.store.getState().clearAllPendingFallbacks();
      const notifyCountBefore = ctx.notifyCalls.length;
      const detailed = ctx.store.getState().handleIncomingShareDetailed(
        makeShareIntent([
          makeShareFile("1796369999 - 99.00 To New Cafe on Google Pay.png"),
        ]),
        { suppressUncategorizedReminder: true }
      );
      assert.equal(detailed.outcomes.length, 1);
      assert.equal(detailed.primaryOutcome.kind, "created");
      assert.equal(detailed.errorMessage, null);
      assert.equal(ctx.notifyCalls.length, notifyCountBefore);

      // enqueuePendingFallback appends and deduplicates identical head item.
      const fb = {
        rawTitle: "IMG_DUP.png",
        reason: "Unrecognized format",
        imageUri: "file:///cache/dup.png",
      };
      ctx.store.getState().enqueuePendingFallback(fb);
      ctx.store.getState().enqueuePendingFallback(fb);
      assert.equal(ctx.store.getState().pendingFallbackQueue.length, 1);
      assert.deepEqual(ctx.store.getState().pendingFallback, fb);

      unsubscribe();
    } finally {
      ctx.close();
    }
  });

  it("assignCategoryToRecipient and clearLearnedRecipientCategory respect scoped snapshot refreshes", () => {
    const ctx = createTestStore();
    try {
      ctx.store.getState().bootstrap();
      const groceries = getCategoryByName(ctx.db, "Groceries");
      assert.ok(groceries);

      ctx.store.getState().addManualTransaction({
        recipientDisplayName: "Fresh Mart",
        amountMinor: 1200,
        direction: "debit",
        occurredAt: 1796369482000,
        categoryId: null,
      });

      const recipientId = ctx.store.getState().uncategorizedRecipients[0]?.id;
      assert.ok(recipientId);

      const clearsBefore = ctx.getClearNotificationCalls();
      const assigned = ctx.store
        .getState()
        .assignCategoryToRecipient(recipientId, groceries.id);
      assert.equal(assigned, true);
      assert.equal(ctx.getClearNotificationCalls(), clearsBefore + 1);
      assert.equal(ctx.store.getState().pendingRecipientCount, 0);
      assert.equal(ctx.store.getState().transactions[0].categoryId, groceries.id);

      // clearLearnedRecipientCategory only replaces the recipient slice.
      const prevTransactions = ctx.store.getState().transactions;
      const prevCategories = ctx.store.getState().categories;
      const cleared = ctx.store
        .getState()
        .clearLearnedRecipientCategory(recipientId);
      assert.equal(cleared, true);
      assert.equal(ctx.store.getState().learnedRecipients.length, 0);
      assert.equal(ctx.store.getState().transactions, prevTransactions);
      assert.equal(ctx.store.getState().categories, prevCategories);

      // Forgetting the sole rule on a 0-transaction recipient returns true and prunes it from recipients (M8).
      ctx.store.getState().addManualTransaction({
        recipientDisplayName: "Typo Shop",
        amountMinor: 500,
        direction: "debit",
        occurredAt: 1796369999000,
        categoryId: groceries.id,
        rememberForRecipient: true,
      });
      const typoTx = ctx.store
        .getState()
        .transactions.find((t) => t.recipientDisplayName === "Typo Shop");
      assert.ok(typoTx && typoTx.recipientId);
      assert.equal(ctx.store.getState().removeTransaction(typoTx.id), true);
      assert.equal(
        ctx.store.getState().recipients.some((r) => r.id === typoTx.recipientId),
        true
      );
      assert.equal(
        ctx.store.getState().clearLearnedRecipientCategory(typoTx.recipientId),
        true
      );
      assert.match(
        ctx.store.getState().toast?.message ?? "",
        /Cleared learned rule for Typo Shop\./
      );
      assert.equal(
        ctx.store.getState().recipients.some((r) => r.id === typoTx.recipientId),
        false
      );
    } finally {
      ctx.close();
    }
  });

  it("addCategory, editCategory, and removeCategory validate duplicates, preserve scoped references, and cascade", () => {
    const ctx = createTestStore();
    try {
      ctx.store.getState().bootstrap();

      assert.equal(ctx.store.getState().addCategory({ name: "   " }), false);
      assert.equal(ctx.store.getState().toast?.tone, "error");

      assert.equal(
        ctx.store.getState().addCategory({ name: "groceries" }),
        false
      );
      assert.equal(ctx.store.getState().toast?.tone, "warning");

      const prevTransactions = ctx.store.getState().transactions;
      assert.equal(
        ctx.store
          .getState()
          .addCategory({ name: "Subscriptions", color: "#38BDF8", icon: "wifi" }),
        true
      );
      assert.equal(ctx.store.getState().transactions, prevTransactions);

      const subs = getCategoryByName(ctx.db, "Subscriptions");
      assert.ok(subs);
      assert.equal(subs.icon, "wifi");

      ctx.store.getState().addManualTransaction({
        recipientDisplayName: "StreamBox",
        amountMinor: 49900,
        direction: "debit",
        occurredAt: 1796369482000,
        categoryId: subs.id,
        rememberForRecipient: true,
      });

      // Rename updates categories list, joined transaction rows, and learned recipients.
      assert.equal(
        ctx.store
          .getState()
          .editCategory(subs.id, { name: "Media", color: "#A855F7", icon: "film" }),
        true
      );
      assert.equal(ctx.store.getState().transactions[0].categoryName, "Media");
      assert.equal(
        ctx.store.getState().transactions[0].categoryColor,
        "#A855F7"
      );
      assert.equal(ctx.store.getState().transactions[0].categoryIcon, "film");
      assert.equal(
        ctx.store.getState().learnedRecipients[0].categoryIcon,
        "film"
      );

      // Invalid/blank icon falls back to "tag".
      assert.equal(
        ctx.store.getState().editCategory(subs.id, { icon: "unknown-icon" }),
        true
      );
      assert.equal(ctx.store.getState().transactions[0].categoryIcon, "tag");

      // Remove cascades ON DELETE SET NULL across transactions and learned rules.
      assert.equal(ctx.store.getState().removeCategory(subs.id), true);
      assert.equal(ctx.store.getState().transactions[0].categoryId, null);
      assert.equal(ctx.store.getState().learnedRecipients.length, 0);
    } finally {
      ctx.close();
    }
  });

  it("enforces direction-scoped categories, independent recipient rules, and transaction validation", () => {
    const ctx = createTestStore();
    try {
      ctx.store.getState().bootstrap();

      // Same category name allowed across debit and credit, duplicate rejected in same direction.
      assert.equal(
        ctx.store.getState().addCategory({ name: "Bonus", direction: "debit" }),
        true
      );
      assert.equal(
        ctx.store.getState().addCategory({ name: "Bonus", direction: "credit" }),
        true
      );
      assert.equal(
        ctx.store.getState().addCategory({ name: "bonus", direction: "credit" }),
        false
      );
      assert.equal(ctx.store.getState().toast?.tone, "warning");

      const debitBonus = getCategoryByName(ctx.db, "Bonus", "debit");
      const creditBonus = getCategoryByName(ctx.db, "Bonus", "credit");
      const dividend = getCategoryByName(ctx.db, "Dividend", "credit");
      const transfers = getCategoryByName(ctx.db, "Transfers", "debit");
      assert.ok(debitBonus && creditBonus && dividend && transfers);

      // Moving debit "Bonus" to credit fails while credit "Bonus" exists.
      assert.equal(
        ctx.store.getState().editCategory(debitBonus.id, { direction: "credit" }),
        false
      );
      assert.equal(ctx.store.getState().toast?.tone, "warning");

      // Manual transaction rejects mismatched category direction.
      assert.equal(
        ctx.store.getState().addManualTransaction({
          recipientDisplayName: "Zerodha",
          amountMinor: 50000,
          direction: "debit",
          occurredAt: 1796369482000,
          categoryId: dividend.id,
        }),
        false
      );
      assert.equal(ctx.store.getState().toast?.tone, "error");
      assert.equal(ctx.store.getState().transactions.length, 0);

      // Valid debit and credit transactions for the same recipient.
      assert.equal(
        ctx.store.getState().addManualTransaction({
          recipientDisplayName: "Zerodha",
          amountMinor: 50000,
          direction: "debit",
          occurredAt: 1796369482000,
          categoryId: null,
        }),
        true
      );
      assert.equal(
        ctx.store.getState().addManualTransaction({
          recipientDisplayName: "Zerodha",
          amountMinor: 12000,
          direction: "credit",
          occurredAt: 1796369582000,
          categoryId: null,
        }),
        true
      );

      const recipientId = ctx.store.getState().recipients[0]?.id;
      assert.ok(recipientId);

      // Independent learned rules per direction.
      assert.equal(
        ctx.store
          .getState()
          .assignCategoryToRecipient(recipientId, transfers.id, "debit"),
        true
      );
      assert.equal(
        ctx.store
          .getState()
          .assignCategoryToRecipient(recipientId, dividend.id, "credit"),
        true
      );
      assert.equal(ctx.store.getState().learnedRecipients.length, 2);

      // Clearing credit rule leaves debit rule intact.
      assert.equal(
        ctx.store.getState().clearLearnedRecipientCategory(recipientId, "credit"),
        true
      );
      assert.equal(ctx.store.getState().learnedRecipients.length, 1);
      assert.equal(ctx.store.getState().learnedRecipients[0].direction, "debit");

      // Edit rejects mismatched category direction without mutating stored tx.
      const debitTx = ctx.store
        .getState()
        .transactions.find((t) => t.direction === "debit");
      assert.ok(debitTx);
      assert.equal(
        ctx.store
          .getState()
          .editTransaction(debitTx.id, { categoryId: dividend.id }),
        false
      );
      assert.equal(ctx.store.getState().toast?.tone, "error");
      assert.equal(
        ctx.store.getState().transactions.find((t) => t.id === debitTx.id)
          ?.categoryId,
        transfers.id
      );

      // Flipping direction without categoryId clears stale opposite-direction category.
      assert.equal(
        ctx.store
          .getState()
          .editTransaction(debitTx.id, { direction: "credit" }),
        true
      );
      const flipped = ctx.store
        .getState()
        .transactions.find((t) => t.id === debitTx.id);
      assert.equal(flipped?.direction, "credit");
      assert.equal(flipped?.categoryId, null);
    } finally {
      ctx.close();
    }
  });

  it("exportBackup and restoreBackup handle success, errors, and notification clearing", async () => {
    const ctx = createTestStore();
    try {
      ctx.store.getState().bootstrap();
      const groceries = getCategoryByName(ctx.db, "Groceries");
      assert.ok(groceries);

      ctx.store.getState().addManualTransaction({
        recipientDisplayName: "Daily Basket",
        amountMinor: 8800,
        direction: "debit",
        occurredAt: 1796369482000,
        categoryId: groceries.id,
        rememberForRecipient: true,
      });
      const snapshotBackup = exportBackupSnapshot(ctx.db);

      assert.equal(await ctx.store.getState().exportBackup(), true);
      assert.equal(ctx.getExportCalls(), 1);
      assert.equal(ctx.store.getState().toast?.tone, "success");

      ctx.setExportShouldFail(true);
      assert.equal(await ctx.store.getState().exportBackup(), false);
      assert.equal(ctx.store.getState().toast?.tone, "error");

      // Replace restore on a fresh store restores everything and clears notification.
      const targetCtx = createTestStore();
      try {
        targetCtx.store.getState().bootstrap();
        const res = targetCtx
          .store.getState()
          .restoreBackup(snapshotBackup, "replace");
        assert.ok(res);
        assert.equal(res.transactionsImported, 1);
        assert.equal(targetCtx.store.getState().transactions.length, 1);
        assert.equal(targetCtx.store.getState().pendingRecipientCount, 0);
        assert.equal(targetCtx.getClearNotificationCalls(), 1);
      } finally {
        targetCtx.close();
      }
    } finally {
      ctx.close();
    }
  });

  it("showToast and dismissToast issue monotonic IDs and clear toast state", () => {
    const ctx = createTestStore();
    try {
      ctx.store.getState().showToast("info", "First");
      const firstId = ctx.store.getState().toast?.id;
      assert.ok(typeof firstId === "number");

      ctx.store.getState().showToast("success", "Second");
      const secondId = ctx.store.getState().toast?.id;
      assert.ok(typeof secondId === "number");
      assert.ok(secondId > firstId);
      assert.equal(ctx.store.getState().toast?.message, "Second");

      ctx.store.getState().dismissToast();
      assert.equal(ctx.store.getState().toast, null);
    } finally {
      ctx.close();
    }
  });

  it("persists hideBalanceOnStartup and re-applies masking only on startup/resume", () => {
    const createRelaunchedStore = (db: ReturnType<typeof createTestDatabase>["db"]) =>
      createTransactionStore({
        getDatabase: () => db,
        exportBackupToFile: async () => ({
          fileName: "moneyme-test.json",
          uri: "file:///tmp/moneyme-test.json",
        }),
        notifyUncategorizedRecipients: async () => undefined,
        clearUncategorizedNotification: async () => undefined,
      });

    const ctx = createTestStore();
    try {
      // Repository round-trip uses the existing "hide_amounts" key.
      assert.equal(getHideBalanceOnStartup(ctx.db), false);
      assert.equal(saveHideBalanceOnStartup(ctx.db, true), true);
      assert.equal(getHideBalanceOnStartup(ctx.db), true);
      assert.equal(getSetting(ctx.db, "hide_amounts"), "1");
      assert.equal(saveHideBalanceOnStartup(ctx.db, false), false);
      assert.equal(getHideBalanceOnStartup(ctx.db), false);
      assert.equal(getSetting(ctx.db, "hide_amounts"), "0");

      // Disabled: starts visible; in-session eye toggle does not persist.
      ctx.store.getState().bootstrap();
      assert.equal(ctx.store.getState().hideBalanceOnStartup, false);
      assert.equal(ctx.store.getState().hideAmounts, false);

      ctx.store.getState().toggleHideAmounts();
      assert.equal(ctx.store.getState().hideAmounts, true);
      assert.equal(ctx.store.getState().hideBalanceOnStartup, false);
      assert.equal(getHideBalanceOnStartup(ctx.db), false);

      ctx.store.getState().setHideAmounts(false);
      assert.equal(ctx.store.getState().hideAmounts, false);
      ctx.store.getState().applyStartupBalancePrivacy();
      assert.equal(ctx.store.getState().hideAmounts, false);

      const relaunchedDisabled = createRelaunchedStore(ctx.db);
      relaunchedDisabled.getState().bootstrap();
      assert.equal(relaunchedDisabled.getState().hideBalanceOnStartup, false);
      assert.equal(relaunchedDisabled.getState().hideAmounts, false);

      // Enabling the setting persists true without forcibly hiding the current session.
      ctx.store.getState().setHideBalanceOnStartup(true);
      assert.equal(ctx.store.getState().hideBalanceOnStartup, true);
      assert.equal(getHideBalanceOnStartup(ctx.db), true);
      assert.equal(ctx.store.getState().hideAmounts, false);

      // Relaunching starts hidden.
      const relaunchedEnabled = createRelaunchedStore(ctx.db);
      relaunchedEnabled.getState().bootstrap();
      assert.equal(relaunchedEnabled.getState().hideBalanceOnStartup, true);
      assert.equal(relaunchedEnabled.getState().hideAmounts, true);

      // Eye icon reveals amounts for the active session without changing the setting.
      relaunchedEnabled.getState().toggleHideAmounts();
      assert.equal(relaunchedEnabled.getState().hideAmounts, false);
      assert.equal(relaunchedEnabled.getState().hideBalanceOnStartup, true);
      assert.equal(getHideBalanceOnStartup(ctx.db), true);

      // Refresh preserves in-session visibility.
      relaunchedEnabled.getState().refresh();
      assert.equal(relaunchedEnabled.getState().hideAmounts, false);
      assert.equal(relaunchedEnabled.getState().hideBalanceOnStartup, true);

      // Returning from background / re-entering the app hides balances again.
      relaunchedEnabled.getState().applyStartupBalancePrivacy();
      assert.equal(relaunchedEnabled.getState().hideAmounts, true);

      // Revealing again and cold-relaunching starts hidden.
      relaunchedEnabled.getState().toggleHideAmounts();
      assert.equal(relaunchedEnabled.getState().hideAmounts, false);

      const coldRelaunch = createRelaunchedStore(ctx.db);
      coldRelaunch.getState().bootstrap();
      assert.equal(coldRelaunch.getState().hideBalanceOnStartup, true);
      assert.equal(coldRelaunch.getState().hideAmounts, true);

      // Disabling persists false; next cold relaunch starts visible.
      coldRelaunch.getState().setHideBalanceOnStartup(false);
      assert.equal(coldRelaunch.getState().hideBalanceOnStartup, false);
      assert.equal(getHideBalanceOnStartup(ctx.db), false);

      const relaunchedAfterDisable = createRelaunchedStore(ctx.db);
      relaunchedAfterDisable.getState().bootstrap();
      assert.equal(relaunchedAfterDisable.getState().hideBalanceOnStartup, false);
      assert.equal(relaunchedAfterDisable.getState().hideAmounts, false);
    } finally {
      ctx.close();
    }
  });

  it("updates accounts via updateAccounts without altering onboardingCompleted or userName and rejects empty lists", () => {
    const ctx = createTestStore();
    try {
      ctx.store.getState().bootstrap();
      assert.equal(
        ctx.store.getState().completeOnboarding(["GPay", "Cash"], "Saran"),
        true
      );
      assert.equal(ctx.store.getState().onboardingCompleted, true);
      assert.equal(ctx.store.getState().userName, "Saran");

      // Valid update with preset + custom account.
      assert.equal(
        ctx.store
          .getState()
          .updateAccounts(["GPay", "HDFC Bank", "  Slice  ", "gpay"]),
        true
      );
      assert.equal(ctx.store.getState().hasSavedAccounts, true);
      assert.deepEqual(ctx.store.getState().accounts, [
        "GPay",
        "HDFC Bank",
        "Slice",
      ]);
      assert.equal(ctx.store.getState().onboardingCompleted, true);
      assert.equal(ctx.store.getState().userName, "Saran");
      assert.equal(ctx.store.getState().toast?.tone, "success");

      const persisted = getOnboardingState(ctx.db);
      assert.equal(persisted.onboardingCompleted, true);
      assert.equal(persisted.userName, "Saran");
      assert.deepEqual(persisted.selectedAccounts, [
        "GPay",
        "HDFC Bank",
        "Slice",
      ]);

      // Empty / whitespace-only list is rejected without mutating saved accounts.
      assert.equal(ctx.store.getState().updateAccounts(["", "   "]), false);
      assert.equal(ctx.store.getState().toast?.tone, "error");
      assert.deepEqual(ctx.store.getState().accounts, [
        "GPay",
        "HDFC Bank",
        "Slice",
      ]);

      // Persists across store relaunch.
      const relaunched = createTransactionStore({
        getDatabase: () => ctx.db,
        exportBackupToFile: async () => ({
          fileName: "moneyme-test.json",
          uri: "file:///tmp/moneyme-test.json",
        }),
        notifyUncategorizedRecipients: async () => undefined,
        clearUncategorizedNotification: async () => undefined,
      });
      relaunched.getState().bootstrap();
      assert.equal(relaunched.getState().onboardingCompleted, true);
      assert.equal(relaunched.getState().userName, "Saran");
      assert.deepEqual(relaunched.getState().accounts, [
        "GPay",
        "HDFC Bank",
        "Slice",
      ]);
    } finally {
      ctx.close();
    }
  });

  it("records, edits, deduplicates, and deletes self transfers via store actions", () => {
    const ctx = createTestStore();
    try {
      ctx.store.getState().bootstrap();

      // Same-account error.
      assert.equal(
        ctx.store.getState().addSelfTransfer({
          amountMinor: 5000,
          fromAccount: "GPay",
          toAccount: "  gpay ",
          occurredAt: 1796369482000,
        }),
        false
      );
      assert.equal(ctx.store.getState().toast?.tone, "error");

      // Valid transfer creation.
      assert.equal(
        ctx.store.getState().addSelfTransfer({
          amountMinor: 120000,
          fromAccount: "HDFC Bank",
          toAccount: "GPay",
          occurredAt: 1796369482000,
          description: "Wallet refill",
        }),
        true
      );
      assert.equal(ctx.store.getState().transactions.length, 1);
      assert.equal(ctx.store.getState().uncategorizedCount, 0);
      assert.equal(ctx.store.getState().pendingRecipientCount, 0);
      assert.equal(ctx.store.getState().recipients.length, 0);
      assert.equal(ctx.store.getState().toast?.tone, "success");

      const created = ctx.store.getState().transactions[0];
      assert.equal(created.direction, "transfer");
      assert.equal(created.account, "HDFC Bank");
      assert.equal(created.toAccount, "GPay");

      // Duplicate transfer is rejected with info toast.
      assert.equal(
        ctx.store.getState().addSelfTransfer({
          amountMinor: 120000,
          fromAccount: "HDFC Bank",
          toAccount: "GPay",
          occurredAt: 1796369482500,
        }),
        false
      );
      assert.equal(ctx.store.getState().toast?.tone, "info");

      // editTransaction rejects transfer rows cleanly.
      assert.equal(
        ctx.store.getState().editTransaction(created.id, { amountMinor: 5000 }),
        false
      );
      assert.equal(ctx.store.getState().toast?.tone, "error");

      // editSelfTransfer updates amount and destination account.
      assert.equal(
        ctx.store.getState().editSelfTransfer(created.id, {
          amountMinor: 150000,
          fromAccount: "HDFC Bank",
          toAccount: "Cash",
          description: "ATM",
        }),
        true
      );
      const updated = ctx.store.getState().transactions[0];
      assert.equal(updated.amountMinor, 150000);
      assert.equal(updated.toAccount, "Cash");
      assert.equal(updated.description, "ATM");

      // removeTransaction deletes transfer cleanly.
      assert.equal(ctx.store.getState().removeTransaction(created.id), true);
      assert.equal(ctx.store.getState().transactions.length, 0);
    } finally {
      ctx.close();
    }
  });

  it("updates userName via updateUserName, persists across relaunches, and leaves onboarding/accounts unchanged", () => {
    const ctx = createTestStore();
    try {
      ctx.store.getState().bootstrap();
      assert.equal(
        ctx.store.getState().completeOnboarding(["GPay", "Cash"], "Saran"),
        true
      );
      assert.equal(ctx.store.getState().onboardingCompleted, true);
      assert.deepEqual(ctx.store.getState().accounts, ["GPay", "Cash"]);

      // Trims/collapses whitespace and persists.
      assert.equal(
        ctx.store.getState().updateUserName("   Sree   Saran  "),
        true
      );
      assert.equal(ctx.store.getState().userName, "Sree Saran");
      assert.equal(ctx.store.getState().onboardingCompleted, true);
      assert.deepEqual(ctx.store.getState().accounts, ["GPay", "Cash"]);
      assert.equal(ctx.store.getState().toast?.tone, "success");
      assert.equal(
        ctx.store.getState().toast?.message,
        "Display name updated."
      );

      // Persists across relaunched store sharing the same SQLite DB.
      const relaunched = createTransactionStore({
        getDatabase: () => ctx.db,
        exportBackupToFile: async () => ({
          fileName: "moneyme-test.json",
          uri: "file:///tmp/moneyme-test.json",
        }),
        notifyUncategorizedRecipients: async () => undefined,
        clearUncategorizedNotification: async () => undefined,
      });
      relaunched.getState().bootstrap();
      assert.equal(relaunched.getState().userName, "Sree Saran");
      assert.equal(relaunched.getState().onboardingCompleted, true);
      assert.deepEqual(relaunched.getState().accounts, ["GPay", "Cash"]);

      // Clearing resets to empty string without altering onboarding/accounts.
      assert.equal(relaunched.getState().updateUserName("   "), true);
      assert.equal(relaunched.getState().userName, "");
      assert.equal(getOnboardingState(ctx.db).userName, "");
      assert.equal(getOnboardingState(ctx.db).onboardingCompleted, true);
      assert.deepEqual(getOnboardingState(ctx.db).selectedAccounts, [
        "GPay",
        "Cash",
      ]);
      assert.equal(
        relaunched.getState().toast?.message,
        "Display name cleared."
      );
    } finally {
      ctx.close();
    }
  });

  it("supports undo delete, categorize share toast actions, lastBackupAt, and themePreference persistence", async () => {
    const ctx = createTestStore();
    try {
      ctx.store.getState().bootstrap();

      // Actionable Categorize toast for uncategorized GPay share
      const uncatOutcome = ctx.store.getState().handleIncomingShare(
        makeShareIntent([
          makeShareFile("1796369482 - 10.00 To K M STORES on Google Pay.png"),
        ])
      );
      assert.equal(uncatOutcome.kind, "created");
      assert.deepEqual(ctx.store.getState().toast?.action, {
        label: "Categorize",
        kind: "open_categories_rules",
      });

      const food = ctx.store
        .getState()
        .categories.find((c) => c.name === "Food & Dining" && c.direction === "debit");
      assert.ok(food);
      const kmStores = ctx.store.getState().uncategorizedRecipients[0];
      assert.ok(kmStores);
      ctx.store.getState().assignCategoryToRecipient(kmStores.id, food.id, "debit");

      // Already-categorized repeat share should NOT attach Categorize action
      const catOutcome = ctx.store.getState().handleIncomingShare(
        makeShareIntent([
          makeShareFile("1796369999 - 25.00 To K M STORES on Google Pay.png"),
        ])
      );
      assert.equal(catOutcome.kind, "created");
      assert.equal(ctx.store.getState().toast?.action, undefined);

      // Manual transaction with description & products -> delete -> Undo restores all fields
      const occurredAt = new Date(2026, 11, 10, 12, 0, 0).getTime();
      assert.equal(
        ctx.store.getState().addManualTransaction({
          recipientDisplayName: "Bakery",
          amountMinor: 15000,
          direction: "debit",
          occurredAt,
          categoryId: food.id,
          account: "Cash",
          description: "Evening snacks",
          products: [{ name: "Bun", amount: "150" }],
        }),
        true
      );
      const bakeryTx = ctx.store
        .getState()
        .transactions.find((t) => t.recipientDisplayName === "Bakery");
      assert.ok(bakeryTx);
      assert.equal(ctx.store.getState().removeTransaction(bakeryTx.id), true);
      assert.deepEqual(ctx.store.getState().toast?.action, {
        label: "Undo",
        kind: "undo_delete",
      });
      assert.equal(ctx.store.getState().undoLastDelete(), true);
      const restoredBakery = ctx.store
        .getState()
        .transactions.find((t) => t.recipientDisplayName === "Bakery");
      assert.ok(restoredBakery);
      assert.equal(restoredBakery.amountMinor, 15000);
      assert.equal(restoredBakery.categoryId, food.id);
      assert.equal(restoredBakery.account, "Cash");
      assert.equal(restoredBakery.description, "Evening snacks");
      assert.deepEqual(restoredBakery.products, [
        { name: "Bun", amount: "150" },
      ]);
      assert.equal(ctx.store.getState().lastDeletedTransaction, null);
      assert.equal(ctx.store.getState().undoLastDelete(), false);

      // Self-transfer delete -> Undo restores transfer
      assert.equal(
        ctx.store.getState().addSelfTransfer({
          amountMinor: 50000,
          fromAccount: "GPay",
          toAccount: "Cash",
          occurredAt: occurredAt + 1000,
          description: "ATM withdrawal",
        }),
        true
      );
      const transferTx = ctx.store
        .getState()
        .transactions.find((t) => t.direction === "transfer");
      assert.ok(transferTx);
      assert.equal(ctx.store.getState().removeTransaction(transferTx.id), true);
      assert.equal(ctx.store.getState().undoLastDelete(), true);
      const restoredTransfer = ctx.store
        .getState()
        .transactions.find((t) => t.direction === "transfer");
      assert.ok(restoredTransfer);
      assert.equal(restoredTransfer.amountMinor, 50000);
      assert.equal(restoredTransfer.account, "GPay");
      assert.equal(restoredTransfer.toAccount, "Cash");
      assert.equal(restoredTransfer.description, "ATM withdrawal");

      // Safe fallback to Uncategorized if the transaction's category was deleted before undo
      assert.equal(ctx.store.getState().removeTransaction(restoredBakery.id), true);
      assert.equal(ctx.store.getState().removeCategory(food.id), true);
      assert.equal(ctx.store.getState().undoLastDelete(), true);
      const restoredUncat = ctx.store
        .getState()
        .transactions.find((t) => t.recipientDisplayName === "Bakery");
      assert.ok(restoredUncat);
      assert.equal(restoredUncat.categoryId, null);

      // lastBackupAt & themePreference persistence across relaunches
      assert.equal(ctx.store.getState().lastBackupAt, null);
      assert.equal(ctx.store.getState().themePreference, "system");
      assert.equal(await ctx.store.getState().exportBackup(), true);
      const savedBackupAt = ctx.store.getState().lastBackupAt;
      assert.ok(typeof savedBackupAt === "number" && savedBackupAt > 0);

      ctx.store.getState().setThemePreference("dark");
      assert.equal(ctx.store.getState().themePreference, "dark");

      const relaunched = createTransactionStore({
        getDatabase: () => ctx.db,
        exportBackupToFile: async () => ({
          fileName: "moneyme-test.json",
          uri: "file:///tmp/moneyme-test.json",
        }),
        notifyUncategorizedRecipients: async () => undefined,
        clearUncategorizedNotification: async () => undefined,
      });
      relaunched.getState().bootstrap();
      assert.equal(relaunched.getState().lastBackupAt, savedBackupAt);
      assert.equal(relaunched.getState().themePreference, "dark");

      relaunched.getState().setThemePreference("light");
      assert.equal(relaunched.getState().themePreference, "light");
      relaunched.getState().setThemePreference("system");
      assert.equal(relaunched.getState().themePreference, "system");
    } finally {
      ctx.close();
    }
  });
});
