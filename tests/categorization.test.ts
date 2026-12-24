import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ALL_DEFAULT_CATEGORIES } from "@/data/db/seed";
import { getCategoryByName } from "@/data/repositories/categoryRepository";
import {
  getRecipientByNormalizedName,
  getRecipientStatsSnapshot,
  upsertRecipient,
} from "@/data/repositories/recipientRepository";
import {
  listTransactions,
  recordTransaction,
} from "@/data/repositories/transactionRepository";
import {
  forgetRecipientCategory,
  learnRecipientCategory,
} from "@/features/categorization/categorizationService";
import {
  CATEGORY_ICON_GROUPS,
  CATEGORY_ICON_OPTIONS,
  DEFAULT_CATEGORY_COLOR,
  DEFAULT_CATEGORY_ICON,
  getCategoryBadgePalette,
  getCategoryIconColor,
  getCategoryIconOption,
  getContrastingIconColor,
  getGroupedCategoryIcons,
  getSuggestedCategoryIcons,
  parseHexRgb,
  resolveCategoryIconKey,
} from "@/features/categorization/categoryIcons";
import {
  buildCategoryUsageMap,
  filterCategoriesByQuery,
  formatCategoryDeleteMessage,
  formatCategoryUsageSubtitle,
  formatDirectionFlipWarning,
  getSuggestedCategoriesForMerchant,
  rankCategoriesForMerchant,
} from "@/features/categorization/categorySuggestions";
import {
  CHANNEL_ID,
  createNotificationController,
  RECURRING_REMINDER_CHANNEL_ID,
  SHARE_RESULT_CHANNEL_ID,
  type NotificationPlatformAdapter,
} from "@/features/categorization/notificationController";
import { normalizeRecipientName } from "@/features/parser/normalizer";
import type { CashflowDirection } from "@/features/parser/types";
import { processIncomingShareIntent } from "@/features/share-intake/processShareIntent";
import { createTestDatabase } from "./sqliteTestHelper";

function getLearnedCategoryId(
  db: Parameters<typeof getRecipientByNormalizedName>[0],
  name: string,
  direction: CashflowDirection = "debit"
): number | null {
  const rec = getRecipientByNormalizedName(db, normalizeRecipientName(name));
  if (!rec) return null;
  return direction === "credit" ? rec.creditCategoryId : rec.categoryId;
}

describe("smart memory-based auto-categorization", () => {
  it("completes the full 5-step learn and auto-categorize loop across repeat GPay shares", () => {
    const { db, close } = createTestDatabase();
    try {
      const groceries = getCategoryByName(db, "Groceries");
      assert.ok(groceries);

      // Step 1 & 2: First transaction from new recipient -> uncategorized queue.
      const first = processIncomingShareIntent(db, {
        type: "media",
        files: [
          {
            fileName: "1796369482 - 10.00 To K M STORES on Google Pay.png",
            mimeType: "image/png",
            path: "file:///cache/1.png",
            size: 1000,
            width: 1080,
            height: 2400,
            duration: null,
          },
        ],
        text: null,
        webUrl: null,
        meta: null,
      });
      assert.equal(first.kind, "created");
      if (first.kind !== "created") return;
      assert.equal(first.needsCategorization, true);

      const queueBefore = getRecipientStatsSnapshot(db);
      assert.equal(queueBefore.pendingRecipientCount, 1);
      assert.equal(queueBefore.pendingTransactionCount, 1);
      assert.equal(queueBefore.learnedRecipients.length, 0);
      assert.equal(getLearnedCategoryId(db, "K M STORES"), null);

      // Step 3 & 4: User assigns category -> learn locally + backfill.
      const learned = learnRecipientCategory(db, {
        recipientId: first.recipient.id,
        categoryId: groceries.id,
      });
      assert.equal(learned.categoryName, "Groceries");
      assert.equal(learned.backfilledCount, 1);
      assert.equal(getLearnedCategoryId(db, "  k m  stores "), groceries.id);

      const queueAfter = getRecipientStatsSnapshot(db);
      assert.equal(queueAfter.pendingRecipientCount, 0);
      assert.equal(queueAfter.pendingTransactionCount, 0);
      assert.equal(queueAfter.learnedRecipients.length, 1);
      assert.equal(queueAfter.learnedRecipients[0].categoryName, "Groceries");

      // Step 5: Future share from same recipient (different casing) auto-categorizes.
      const repeat = processIncomingShareIntent(db, {
        type: "media",
        files: [
          {
            fileName: "1796373082 - 25.00 To k m stores on Google Pay.png",
            mimeType: "image/png",
            path: "file:///cache/2.png",
            size: 1000,
            width: 1080,
            height: 2400,
            duration: null,
          },
        ],
        text: null,
        webUrl: null,
        meta: null,
      });
      assert.equal(repeat.kind, "created");
      if (repeat.kind !== "created") return;
      assert.equal(repeat.needsCategorization, false);
      assert.equal(repeat.transaction.categoryId, groceries.id);
      assert.equal(repeat.transaction.categoryName, "Groceries");
      assert.equal(getRecipientStatsSnapshot(db).pendingRecipientCount, 0);
    } finally {
      close();
    }
  });

  it("forgets a learned rule without erasing past categorized transactions", () => {
    const { db, close } = createTestDatabase();
    try {
      const food = getCategoryByName(db, "Food & Dining");
      assert.ok(food);

      const tx1 = recordTransaction(db, {
        amountMinor: 20000,
        direction: "debit",
        recipientDisplayName: "Zomato",
        occurredAt: 1796369482000,
      });
      assert.equal(tx1.status, "created");
      if (tx1.status !== "created") return;

      learnRecipientCategory(db, {
        recipientId: tx1.recipient.id,
        categoryId: food.id,
      });

      const forgotten = forgetRecipientCategory(db, tx1.recipient.id);
      assert.equal(forgotten?.categoryId, null);
      assert.equal(getRecipientStatsSnapshot(db).learnedRecipients.length, 0);

      // Historical transaction retains its assigned category.
      const history = listTransactions(db);
      assert.equal(history[0].categoryId, food.id);

      // Next transaction from Zomato needs categorization again.
      const tx2 = recordTransaction(db, {
        amountMinor: 15000,
        direction: "debit",
        recipientDisplayName: "Zomato",
        occurredAt: 1796373082000,
      });
      assert.equal(tx2.status, "created");
      if (tx2.status !== "created") return;
      assert.equal(tx2.needsCategorization, true);
      assert.equal(getRecipientStatsSnapshot(db).pendingRecipientCount, 1);
    } finally {
      close();
    }
  });

  it("inherits learned category on manual entry when no override is passed", () => {
    const { db, close } = createTestDatabase();
    try {
      const transport = getCategoryByName(db, "Transport");
      assert.ok(transport);

      const first = recordTransaction(db, {
        amountMinor: 12000,
        direction: "debit",
        recipientDisplayName: "Uber India",
        occurredAt: 1796369482000,
      });
      assert.equal(first.status, "created");
      if (first.status !== "created") return;

      learnRecipientCategory(db, {
        recipientId: first.recipient.id,
        categoryId: transport.id,
      });

      const manual = recordTransaction(db, {
        amountMinor: 18500,
        direction: "debit",
        recipientDisplayName: "uber india",
        occurredAt: 1796373082000,
        source: "manual",
        categoryIdOverride: undefined,
      });
      assert.equal(manual.status, "created");
      if (manual.status !== "created") return;
      assert.equal(manual.transaction.categoryId, transport.id);
    } finally {
      close();
    }
  });

  it("throws clear errors for missing category or recipient ids", () => {
    const { db, close } = createTestDatabase();
    try {
      const food = getCategoryByName(db, "Food & Dining");
      assert.ok(food);

      assert.throws(
        () => learnRecipientCategory(db, { recipientId: 999, categoryId: food.id }),
        /Recipient 999 not found/
      );
      assert.throws(
        () => learnRecipientCategory(db, { recipientId: 1, categoryId: 999 }),
        /Category 999 not found/
      );
    } finally {
      close();
    }
  });

  it("computes accurate recipient stats, uncategorized queues, and learned rules via getRecipientStatsSnapshot", () => {
    const { db, close } = createTestDatabase();
    try {
      const emptySnap = getRecipientStatsSnapshot(db);
      assert.deepEqual(emptySnap, {
        recipients: [],
        uncategorizedRecipients: [],
        learnedRecipients: [],
        pendingRecipientCount: 0,
        pendingTransactionCount: 0,
      });

      const groceries = getCategoryByName(db, "Groceries");
      const transport = getCategoryByName(db, "Transport");
      assert.ok(groceries && transport);

      // Learned recipient with one categorized and one explicit uncategorized tx.
      const km1 = recordTransaction(db, {
        amountMinor: 1000,
        direction: "debit",
        recipientDisplayName: "K M STORES",
        occurredAt: 1796369000000,
        categoryIdOverride: groceries.id,
      });
      assert.equal(km1.status, "created");
      if (km1.status !== "created") return;
      learnRecipientCategory(db, {
        recipientId: km1.recipient.id,
        categoryId: groceries.id,
      });
      recordTransaction(db, {
        amountMinor: 2500,
        direction: "debit",
        recipientDisplayName: "K M STORES",
        occurredAt: 1796369100000,
        categoryIdOverride: null,
      });

      // Pure uncategorized recipient with multiple transactions.
      recordTransaction(db, {
        amountMinor: 4000,
        direction: "debit",
        recipientDisplayName: "Swiggy",
        occurredAt: 1796369200000,
      });
      recordTransaction(db, {
        amountMinor: 3500,
        direction: "debit",
        recipientDisplayName: "Swiggy",
        occurredAt: 1796369300000,
      });

      // Learned recipient with all transactions categorized.
      const uber = recordTransaction(db, {
        amountMinor: 1800,
        direction: "debit",
        recipientDisplayName: "Uber",
        occurredAt: 1796369400000,
      });
      assert.equal(uber.status, "created");
      if (uber.status !== "created") return;
      learnRecipientCategory(db, {
        recipientId: uber.recipient.id,
        categoryId: transport.id,
      });

      // Zero-transaction recipient.
      upsertRecipient(db, {
        displayName: "Zero Tx Shop",
        seenAtMs: 1796368000000,
      });

      // Mixed debit + credit recipient: uncategorized credit + learned credit.
      const dividend = getCategoryByName(db, "Dividend", "credit");
      const otherDebit = getCategoryByName(db, "Other", "debit");
      assert.ok(dividend && otherDebit);

      const zerodhaDebit = recordTransaction(db, {
        amountMinor: 50000,
        direction: "debit",
        recipientDisplayName: "Zerodha",
        occurredAt: 1796369500000,
      });
      const zerodhaCredit = recordTransaction(db, {
        amountMinor: 12000,
        direction: "credit",
        recipientDisplayName: "Zerodha",
        occurredAt: 1796369600000,
      });
      assert.equal(zerodhaDebit.status, "created");
      assert.equal(zerodhaCredit.status, "created");
      if (
        zerodhaDebit.status !== "created" ||
        zerodhaCredit.status !== "created"
      ) {
        return;
      }
      learnRecipientCategory(db, {
        recipientId: zerodhaDebit.recipient.id,
        categoryId: otherDebit.id,
        direction: "debit",
      });
      learnRecipientCategory(db, {
        recipientId: zerodhaCredit.recipient.id,
        categoryId: dividend.id,
        direction: "credit",
      });
      recordTransaction(db, {
        amountMinor: 8000,
        direction: "credit",
        recipientDisplayName: "Friend Payback",
        occurredAt: 1796369700000,
      });

      const snap = getRecipientStatsSnapshot(db);
      assert.equal(snap.recipients.length, 6);
      assert.deepEqual(
        snap.uncategorizedRecipients.map((r) => [r.displayName, r.direction, r.transactionCount, r.totalAmountMinor]),
        [
          ["Friend Payback", "credit", 1, 8000],
          ["Swiggy", "debit", 2, 7500],
          ["K M STORES", "debit", 1, 2500],
        ]
      );
      assert.deepEqual(
        snap.learnedRecipients.map((r) => [r.displayName, r.direction, r.categoryName, r.transactionCount]),
        [
          ["Zerodha", "debit", "Other", 1],
          ["Zerodha", "credit", "Dividend", 1],
          ["Uber", "debit", "Transport", 1],
          ["K M STORES", "debit", "Groceries", 2],
        ]
      );
      assert.equal(snap.pendingRecipientCount, snap.uncategorizedRecipients.length);
      assert.equal(snap.pendingTransactionCount, 4);
    } finally {
      close();
    }
  });

  it("learns, backfills, auto-categorizes, and forgets debit and credit rules independently per recipient", () => {
    const { db, close } = createTestDatabase();
    try {
      const otherDebit = getCategoryByName(db, "Other", "debit");
      const dividend = getCategoryByName(db, "Dividend", "credit");
      assert.ok(otherDebit && dividend);

      const debit1 = recordTransaction(db, {
        amountMinor: 90000,
        direction: "debit",
        recipientDisplayName: "Zerodha Broking Ltd",
        occurredAt: 1796430745000,
      });
      const credit1 = recordTransaction(db, {
        amountMinor: 25000,
        direction: "credit",
        recipientDisplayName: "Zerodha Broking Ltd",
        occurredAt: 1796430845000,
      });
      assert.equal(debit1.status, "created");
      assert.equal(credit1.status, "created");
      if (debit1.status !== "created" || credit1.status !== "created") return;

      const queueBefore = getRecipientStatsSnapshot(db);
      assert.equal(queueBefore.pendingRecipientCount, 2);
      assert.equal(queueBefore.pendingTransactionCount, 2);

      // Mismatched category direction must throw.
      assert.throws(
        () =>
          learnRecipientCategory(db, {
            recipientId: debit1.recipient.id,
            categoryId: dividend.id,
            direction: "debit",
          }),
        /is for credit transactions, not debit/
      );

      // Learn debit rule -> backfills only debit tx.
      const learnedDebit = learnRecipientCategory(db, {
        recipientId: debit1.recipient.id,
        categoryId: otherDebit.id,
        direction: "debit",
      });
      assert.equal(learnedDebit.backfilledCount, 1);
      assert.equal(learnedDebit.direction, "debit");
      assert.equal(
        getLearnedCategoryId(db, "Zerodha Broking Ltd", "debit"),
        otherDebit.id
      );
      assert.equal(
        getLearnedCategoryId(db, "Zerodha Broking Ltd", "credit"),
        null
      );

      // Learn credit rule -> backfills only credit tx.
      const learnedCredit = learnRecipientCategory(db, {
        recipientId: credit1.recipient.id,
        categoryId: dividend.id,
        direction: "credit",
      });
      assert.equal(learnedCredit.backfilledCount, 1);
      assert.equal(learnedCredit.direction, "credit");
      assert.equal(
        getLearnedCategoryId(db, "Zerodha Broking Ltd", "credit"),
        dividend.id
      );

      // Future transactions inherit per direction.
      const debit2 = recordTransaction(db, {
        amountMinor: 15000,
        direction: "debit",
        recipientDisplayName: "Zerodha Broking Ltd",
        occurredAt: 1796430945000,
      });
      const credit2 = recordTransaction(db, {
        amountMinor: 30000,
        direction: "credit",
        recipientDisplayName: "Zerodha Broking Ltd",
        occurredAt: 1796431045000,
      });
      assert.equal(debit2.status, "created");
      assert.equal(credit2.status, "created");
      if (debit2.status !== "created" || credit2.status !== "created") return;
      assert.equal(debit2.transaction.categoryId, otherDebit.id);
      assert.equal(credit2.transaction.categoryId, dividend.id);

      // Forgetting credit rule leaves debit rule intact.
      const afterForgetCredit = forgetRecipientCategory(
        db,
        debit1.recipient.id,
        "credit"
      );
      assert.equal(afterForgetCredit?.categoryId, otherDebit.id);
      assert.equal(afterForgetCredit?.creditCategoryId, null);
      assert.equal(getRecipientStatsSnapshot(db).learnedRecipients.length, 1);
    } finally {
      close();
    }
  });
});

describe("notification controller concurrency", () => {
  function createDeferred<T>() {
    let resolve!: (value: T) => void;
    let reject!: (reason?: unknown) => void;
    const promise = new Promise<T>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  }

  it("shares in-flight channel setup and retries after transient failure", async () => {
    let channelCalls = 0;
    const firstChannel = createDeferred<void>();
    const adapter: NotificationPlatformAdapter = {
      isAndroid: true,
      setNotificationHandler() {},
      async setNotificationChannelAsync() {
        channelCalls += 1;
        if (channelCalls === 1) {
          return firstChannel.promise;
        }
      },
      async getPermissionsAsync() {
        return { granted: true, canAskAgain: true };
      },
      async requestPermissionsAsync() {
        return { granted: true };
      },
      async dismissNotificationAsync() {},
      async scheduleNotificationAsync() {},
    };

    const controller = createNotificationController(adapter);
    const p1 = controller.configureLocalNotifications();
    const p2 = controller.configureLocalNotifications();
    assert.equal(channelCalls, 1);

    firstChannel.reject(new Error("transient channel error"));
    await Promise.all([p1, p2]);

    await controller.configureLocalNotifications();
    assert.equal(channelCalls, 4);
  });

  it("delivers latest notification when overlapping calls arrive during first permission prompt", async () => {
    const promptDeferred = createDeferred<{ granted: boolean }>();
    let granted = false;
    let promptCalls = 0;
    const scheduledBodies: string[] = [];

    const controller = createNotificationController({
      isAndroid: true,
      setNotificationHandler() {},
      async setNotificationChannelAsync() {},
      async getPermissionsAsync() {
        return { granted, canAskAgain: true };
      },
      async requestPermissionsAsync() {
        promptCalls += 1;
        return promptDeferred.promise;
      },
      async dismissNotificationAsync() {},
      async scheduleNotificationAsync(input) {
        scheduledBodies.push(input.body);
      },
    });

    const p1 = controller.notifyUncategorizedRecipients(1, "K M STORES");
    const p2 = controller.notifyUncategorizedRecipients(2, "RAVI");

    // Yield microtasks so both reach the in-flight permission prompt.
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(promptCalls, 1);

    granted = true;
    promptDeferred.resolve({ granted: true });
    await Promise.all([p1, p2]);

    assert.equal(scheduledBodies.length, 1);
    assert.match(scheduledBodies[0], /^2 recipients need categorization/);
  });

  it("dismisses stale notification when clearUncategorizedNotification runs mid-schedule", async () => {
    const scheduleDeferred = createDeferred<void>();
    let activePosted = false;

    const controller = createNotificationController({
      isAndroid: true,
      setNotificationHandler() {},
      async setNotificationChannelAsync() {},
      async getPermissionsAsync() {
        return { granted: true, canAskAgain: true };
      },
      async requestPermissionsAsync() {
        return { granted: true };
      },
      async dismissNotificationAsync() {
        activePosted = false;
      },
      async scheduleNotificationAsync() {
        await scheduleDeferred.promise;
        activePosted = true;
      },
    });

    const notifyPromise = controller.notifyUncategorizedRecipients(1, "K M STORES");
    await new Promise((r) => setTimeout(r, 0));

    // Clear arrives while scheduleNotificationAsync is already in flight.
    await controller.clearUncategorizedNotification();
    assert.equal(activePosted, false);

    scheduleDeferred.resolve(undefined);
    await notifyPromise;
    assert.equal(activePosted, false);
  });

  it("does not let an earlier notify dismiss a newer notify that followed a clear", async () => {
    const firstSchedule = createDeferred<void>();
    let scheduleCount = 0;
    let activePosted = false;

    const controller = createNotificationController({
      isAndroid: true,
      setNotificationHandler() {},
      async setNotificationChannelAsync() {},
      async getPermissionsAsync() {
        return { granted: true, canAskAgain: true };
      },
      async requestPermissionsAsync() {
        return { granted: true };
      },
      async dismissNotificationAsync() {
        activePosted = false;
      },
      async scheduleNotificationAsync() {
        scheduleCount += 1;
        if (scheduleCount === 1) {
          await firstSchedule.promise;
        }
        activePosted = true;
      },
    });

    const notify1 = controller.notifyUncategorizedRecipients(1, "Shop 1");
    await new Promise((r) => setTimeout(r, 0));

    await controller.clearUncategorizedNotification();
    const notify2 = controller.notifyUncategorizedRecipients(1, "Shop 2");
    await notify2;
    assert.equal(activePosted, true);

    firstSchedule.resolve(undefined);
    await notify1;
    assert.equal(activePosted, true);
  });

  it("retries cleanly after synchronous throws in handler, channel setup, and permission prompt", async () => {
    let handlerCalls = 0;
    let channelCalls = 0;
    let requestCalls = 0;
    const scheduled: string[] = [];

    const controller = createNotificationController({
      isAndroid: true,
      setNotificationHandler() {
        handlerCalls += 1;
        if (handlerCalls === 1) {
          throw new Error("sync handler boom");
        }
      },
      setNotificationChannelAsync() {
        channelCalls += 1;
        if (channelCalls === 1) {
          throw new Error("sync channel boom");
        }
        return Promise.resolve();
      },
      async getPermissionsAsync() {
        return { granted: false, canAskAgain: true };
      },
      requestPermissionsAsync() {
        requestCalls += 1;
        if (requestCalls === 1) {
          throw new Error("sync permission boom");
        }
        return Promise.resolve({ granted: true });
      },
      async dismissNotificationAsync() {},
      async scheduleNotificationAsync(input) {
        scheduled.push(input.body);
      },
    });

    // Call 1: setNotificationHandler throws synchronously; must not poison configurePromise.
    await controller.configureLocalNotifications();
    assert.equal(handlerCalls, 1);
    assert.equal(channelCalls, 0);

    // Call 2: setNotificationHandler succeeds, setNotificationChannelAsync throws synchronously.
    await controller.configureLocalNotifications();
    assert.equal(handlerCalls, 2);
    assert.equal(channelCalls, 1);

    // Call 3: configureLocalNotifications succeeds and caches cleanly.
    await controller.configureLocalNotifications();
    assert.equal(handlerCalls, 3);
    assert.equal(channelCalls, 4);

    // Notify 1: requestPermissionsAsync throws synchronously; must not poison permissionRequestPromise.
    await controller.notifyUncategorizedRecipients(1, "Shop A");
    assert.equal(requestCalls, 1);
    assert.equal(scheduled.length, 0);

    // Notify 2: retries requestPermissionsAsync and schedules the notification.
    await controller.notifyUncategorizedRecipients(1, "Shop A");
    assert.equal(requestCalls, 2);
    assert.equal(scheduled.length, 1);
    assert.match(scheduled[0], /Shop A/);
  });

  it("delivers latest notification when overlapping calls race across getPermissionsAsync and mid-flight grant (M2)", async () => {
    // Interleaving A: Call 2 arrives while Call 1 is awaiting requestPermissionsAsync().
    {
      let granted = false;
      let requestCalls = 0;
      const promptDeferred = createDeferred<{ granted: boolean }>();
      const scheduled: string[] = [];

      const controller = createNotificationController({
        isAndroid: true,
        setNotificationHandler() {},
        async setNotificationChannelAsync() {},
        async getPermissionsAsync() {
          return { granted, canAskAgain: true };
        },
        requestPermissionsAsync() {
          requestCalls += 1;
          return promptDeferred.promise;
        },
        async dismissNotificationAsync() {},
        async scheduleNotificationAsync(input) {
          scheduled.push(input.body);
        },
      });

      const p1 = controller.notifyUncategorizedRecipients(1, "First Shop");
      await new Promise((r) => setTimeout(r, 0));
      const p2 = controller.notifyUncategorizedRecipients(2, "Second Shop");
      await new Promise((r) => setTimeout(r, 0));

      assert.equal(requestCalls, 1);
      granted = true;
      promptDeferred.resolve({ granted: true });
      await Promise.all([p1, p2]);

      assert.equal(scheduled.length, 1);
      assert.match(scheduled[0], /^2 recipients need categorization/);
    }

    // Interleaving B: Call 1 and Call 2 both enter getPermissionsAsync() before
    // requestPermissionsAsync() starts; Call 1's grant finishes while Call 2's
    // pre-grant getPermissionsAsync() is still pending.
    {
      let granted = false;
      let getPermCalls = 0;
      let requestCalls = 0;
      const call1GetPermDeferred = createDeferred<{
        granted: boolean;
        canAskAgain: boolean;
      }>();
      const call2GetPermDeferred = createDeferred<{
        granted: boolean;
        canAskAgain: boolean;
      }>();
      const scheduled: string[] = [];

      const controller = createNotificationController({
        isAndroid: true,
        setNotificationHandler() {},
        async setNotificationChannelAsync() {},
        getPermissionsAsync() {
          getPermCalls += 1;
          if (getPermCalls === 1) {
            return call1GetPermDeferred.promise;
          }
          if (getPermCalls === 2) {
            return call2GetPermDeferred.promise;
          }
          return Promise.resolve({ granted, canAskAgain: true });
        },
        async requestPermissionsAsync() {
          requestCalls += 1;
          granted = true;
          return { granted: true };
        },
        async dismissNotificationAsync() {},
        async scheduleNotificationAsync(input) {
          scheduled.push(input.body);
        },
      });

      const p1 = controller.notifyUncategorizedRecipients(1, "First Shop");
      await new Promise((r) => setTimeout(r, 0));
      assert.equal(getPermCalls, 1);

      const p2 = controller.notifyUncategorizedRecipients(2, "Second Shop");
      await new Promise((r) => setTimeout(r, 0));
      assert.equal(getPermCalls, 2);

      // Call 1 finishes permission check and prompt, then exits as stale generation.
      call1GetPermDeferred.resolve({ granted: false, canAskAgain: true });
      await p1;
      assert.equal(requestCalls, 1);
      assert.equal(scheduled.length, 0);

      // Call 2's pre-grant getPermissionsAsync resolves stale { granted: false }.
      call2GetPermDeferred.resolve({ granted: false, canAskAgain: true });
      await p2;

      assert.equal(requestCalls, 1);
      assert.equal(getPermCalls, 3);
      assert.equal(scheduled.length, 1);
      assert.match(scheduled[0], /^2 recipients need categorization/);
    }
  });

  it("registers both notification channels and dispatches headless-safe share result notifications", async () => {
    const channels: string[] = [];
    let requestCalls = 0;
    let granted = false;
    const scheduled: Array<{
      identifier: string;
      title: string;
      body: string;
      route: string;
      channelId: string;
      data?: Record<string, unknown>;
    }> = [];

    const controller = createNotificationController({
      isAndroid: true,
      setNotificationHandler() {},
      async setNotificationChannelAsync(channelId) {
        channels.push(channelId);
      },
      async getPermissionsAsync() {
        return { granted, canAskAgain: true };
      },
      async requestPermissionsAsync() {
        requestCalls += 1;
        granted = true;
        return { granted: true };
      },
      async dismissNotificationAsync() {},
      async scheduleNotificationAsync(input) {
        scheduled.push(input);
      },
    });

    await controller.configureLocalNotifications();
    assert.deepEqual(channels, [
      CHANNEL_ID,
      SHARE_RESULT_CHANNEL_ID,
      RECURRING_REMINDER_CHANNEL_ID,
    ]);

    // Headless share notification must never prompt when permission is not granted.
    const deniedResult = await controller.notifyShareIntakeResult({
      title: "MoneyMe · Transaction saved",
      body: "Paid ₹10.00 to Store",
      route: "/transactions",
    });
    assert.equal(deniedResult, false);
    assert.equal(requestCalls, 0);
    assert.equal(scheduled.length, 0);

    // Foreground permission helper prompts once when allowed.
    assert.equal(await controller.requestNotificationPermission(), true);
    assert.equal(requestCalls, 1);

    const okResult = await controller.notifyShareIntakeResult({
      title: "MoneyMe · Couldn't read receipt",
      body: "Tap to enter manually.",
      route: "/transaction-form?mode=fallback",
      data: {
        fallback: {
          rawTitle: "IMG_1.png",
          reason: "No match",
          imageUri: "file:///cache/1.png",
        },
      },
    });
    assert.equal(okResult, true);
    assert.equal(scheduled.length, 1);
    assert.equal(scheduled[0].channelId, SHARE_RESULT_CHANNEL_ID);
    assert.equal(scheduled[0].route, "/transaction-form?mode=fallback");
    assert.deepEqual(scheduled[0].data?.fallback, {
      rawTitle: "IMG_1.png",
      reason: "No match",
      imageUri: "file:///cache/1.png",
    });
  });
});

describe("categoryIcons catalog", () => {
  it("covers all default seed icons and resolves fallbacks safely", () => {
    for (const seed of ALL_DEFAULT_CATEGORIES) {
      assert.equal(
        CATEGORY_ICON_OPTIONS.some((o) => o.key === seed.icon),
        true,
        `Missing catalog icon for ${seed.name}: ${seed.icon}`
      );
      assert.equal(resolveCategoryIconKey(seed.icon), seed.icon);
    }

    assert.equal(CATEGORY_ICON_OPTIONS.length, 90);
    assert.equal(CATEGORY_ICON_GROUPS.length, 7);
    const seenKeys = new Set<string>();
    const groupKeys = new Set(CATEGORY_ICON_GROUPS.map((g) => g.key));
    for (const opt of CATEGORY_ICON_OPTIONS) {
      assert.equal(seenKeys.has(opt.key), false, `Duplicate icon key: ${opt.key}`);
      seenKeys.add(opt.key);
      assert.equal(groupKeys.has(opt.group), true);
      assert.ok(opt.keywords.length > 0);
      assert.match(opt.color, /^#[0-9A-F]{6}$/i);
      assert.notEqual(parseHexRgb(opt.color), null);
    }
    assert.equal(getCategoryIconColor("utensils"), "#EA580C");
    assert.equal(getCategoryIconColor("shopping-basket"), "#16A34A");
    assert.equal(getCategoryIconColor("  CAR "), "#2563EB");
    assert.equal(getCategoryIconColor("heart-pulse"), "#DC2626");
    assert.equal(getCategoryIconColor("tag"), "#64748B");
    assert.equal(getCategoryIconColor("unknown-icon"), DEFAULT_CATEGORY_COLOR);
    assert.equal(getCategoryIconColor(""), DEFAULT_CATEGORY_COLOR);
    assert.equal(getCategoryIconColor(null), DEFAULT_CATEGORY_COLOR);
    assert.equal(getCategoryIconColor(undefined), DEFAULT_CATEGORY_COLOR);
    assert.equal(resolveCategoryIconKey("  WIFI "), "wifi");
    assert.equal(resolveCategoryIconKey("unknown-icon"), DEFAULT_CATEGORY_ICON);
    assert.equal(resolveCategoryIconKey(""), DEFAULT_CATEGORY_ICON);
    assert.equal(resolveCategoryIconKey(null), DEFAULT_CATEGORY_ICON);
    assert.equal(resolveCategoryIconKey(undefined), DEFAULT_CATEGORY_ICON);
  });

  it("groups all icons and suggests relevant icons by category name", () => {
    const grouped = getGroupedCategoryIcons();
    assert.equal(grouped.length, CATEGORY_ICON_GROUPS.length);
    const totalGrouped = grouped.reduce((acc, g) => acc + g.icons.length, 0);
    assert.equal(totalGrouped, CATEGORY_ICON_OPTIONS.length);

    const foodMatches = getSuggestedCategoryIcons("food");
    assert.equal(foodMatches[0]?.key, "utensils");
    assert.ok(foodMatches.some((o) => o.key === "pizza"));
    assert.ok(foodMatches.some((o) => o.key === "coffee"));
    assert.ok(foodMatches.some((o) => o.key === "shopping-basket"));

    const gameMatches = getSuggestedCategoryIcons("games");
    assert.equal(gameMatches[0]?.key, "gamepad-2");
    assert.ok(gameMatches.some((o) => o.key === "dice-5"));
    assert.ok(gameMatches.some((o) => o.key === "trophy"));
    assert.ok(gameMatches.some((o) => o.key === "puzzle"));

    assert.equal(getSuggestedCategoryIcons("flights")[0]?.key, "plane");
    assert.equal(getSuggestedCategoryIcons("invest")[0]?.key, "trending-up");
    assert.equal(getSuggestedCategoryIcons("stipend")[0]?.key, "banknote");
    assert.ok(getSuggestedCategoryIcons("salary").some((o) => o.key === "banknote"));
    assert.equal(getSuggestedCategoryIcons("laundry")[0]?.key, "washing-machine");
    assert.equal(getSuggestedCategoryIcons("cashback")[0]?.key, "coins");
    assert.equal(getSuggestedCategoryIcons("charity")[0]?.key, "hand-heart");
    assert.equal(getSuggestedCategoryIcons("fastag")[0]?.key, "parking-circle");
    assert.ok(getSuggestedCategoryIcons("parking").some((o) => o.key === "parking-circle"));
    assert.equal(getSuggestedCategoryIcons("surgery")[0]?.key, "hospital");
    assert.ok(getSuggestedCategoryIcons("hospital").some((o) => o.key === "hospital"));
    assert.deepEqual(getSuggestedCategoryIcons(""), []);
    assert.deepEqual(getSuggestedCategoryIcons("a"), []);
    assert.deepEqual(getSuggestedCategoryIcons("zzzzunknown"), []);
  });

  it("computes high-contrast icon colors and badge palettes for light and dark themes", () => {
    assert.deepEqual(parseHexRgb("#fff"), [255, 255, 255]);
    assert.deepEqual(parseHexRgb("#2563EB"), [37, 99, 235]);
    assert.equal(parseHexRgb("not-a-color"), null);
    assert.equal(parseHexRgb(null), null);

    const lightFg = getContrastingIconColor("#2563EB", false, "#111113");
    const darkFg = getContrastingIconColor("#2563EB", true, "#F4F4F5");
    const lightRgb = parseHexRgb(lightFg);
    const darkRgb = parseHexRgb(darkFg);
    assert.ok(lightRgb && darkRgb);
    // Light mode darkens, dark mode lightens relative to base #2563EB (37, 99, 235).
    assert.ok(lightRgb[0] < 37 && lightRgb[1] < 99 && lightRgb[2] < 235);
    assert.ok(darkRgb[0] > 37 && darkRgb[1] > 99 && darkRgb[2] > 235);

    assert.equal(getContrastingIconColor(undefined, true, "#F4F4F5"), "#F4F4F5");

    const lightBadge = getCategoryBadgePalette(
      "#16A34A",
      false,
      "#111113",
      "#F4F4F5"
    );
    assert.equal(lightBadge.bg, "rgba(22, 163, 74, 0.16)");
    assert.equal(lightBadge.borderColor, "rgba(22, 163, 74, 0.3)");

    const darkBadge = getCategoryBadgePalette(
      "#16A34A",
      true,
      "#F4F4F5",
      "#18181B"
    );
    assert.equal(darkBadge.bg, "rgba(22, 163, 74, 0.24)");
    assert.equal(darkBadge.borderColor, "rgba(22, 163, 74, 0.46)");

    assert.deepEqual(
      getCategoryBadgePalette("invalid", false, "#111113", "#F4F4F5"),
      {
        fg: "#111113",
        bg: "#F4F4F5",
        borderColor: "transparent",
      }
    );

    assert.equal(getCategoryIconOption("utensils")?.label, "Food & Dining");
    assert.equal(getCategoryIconOption("tag")?.group, "shopping");
  });
});

describe("categorySuggestions offline ranking", () => {
  const sampleCategories = [
    { id: 1, name: "Food & Dining", direction: "debit" as const, color: "#EA580C", icon: "utensils", isDefault: true, createdAt: 1 },
    { id: 2, name: "Groceries", direction: "debit" as const, color: "#16A34A", icon: "shopping-basket", isDefault: true, createdAt: 1 },
    { id: 3, name: "Transport", direction: "debit" as const, color: "#2563EB", icon: "car", isDefault: true, createdAt: 1 },
    { id: 4, name: "Shopping", direction: "debit" as const, color: "#9333EA", icon: "shopping-bag", isDefault: true, createdAt: 1 },
    { id: 5, name: "Bills & Utilities", direction: "debit" as const, color: "#CA8A04", icon: "zap", isDefault: true, createdAt: 1 },
    { id: 6, name: "Health", direction: "debit" as const, color: "#DC2626", icon: "heart-pulse", isDefault: true, createdAt: 1 },
    { id: 7, name: "Entertainment", direction: "debit" as const, color: "#DB2777", icon: "film", isDefault: true, createdAt: 1 },
    { id: 8, name: "Other", direction: "debit" as const, color: "#64748B", icon: "tag", isDefault: true, createdAt: 1 },
  ];

  it("counts debit and credit usage separately while ignoring uncategorized and transfers", () => {
    const txs = [
      { categoryId: 1, direction: "debit" as const },
      { categoryId: 1, direction: "debit" as const },
      { categoryId: 2, direction: "debit" as const },
      { categoryId: null, direction: "debit" as const },
      { categoryId: null, direction: "transfer" as const },
      { categoryId: 9, direction: "credit" as const },
      { categoryId: 9, direction: "credit" as const },
      { categoryId: 1, direction: "credit" as const },
    ];

    const debitUsage = buildCategoryUsageMap(txs, "debit");
    assert.equal(debitUsage.get(1), 2);
    assert.equal(debitUsage.get(2), 1);
    assert.equal(debitUsage.get(9), undefined);

    const creditUsage = buildCategoryUsageMap(txs, "credit");
    assert.equal(creditUsage.get(9), 2);
    assert.equal(creditUsage.get(1), 1);
    assert.equal(creditUsage.get(2), undefined);

    const allUsage = buildCategoryUsageMap(txs);
    assert.equal(allUsage.get(1), 3);
    assert.equal(allUsage.get(9), 2);
  });

  it("ranks keyword matches ahead of unrelated categories and skips generic tag icon keywords", () => {
    const swiggy = getSuggestedCategoriesForMerchant({
      categories: sampleCategories,
      merchantName: "SWIGGY INSTAMART",
    });
    assert.ok(swiggy.some((c) => c.name === "Food & Dining"));
    assert.ok(swiggy.some((c) => c.name === "Groceries"));

    const uber = getSuggestedCategoriesForMerchant({
      categories: sampleCategories,
      merchantName: "UBER INDIA",
    });
    assert.equal(uber[0]?.name, "Transport");

    const bms = getSuggestedCategoriesForMerchant({
      categories: sampleCategories,
      merchantName: "BOOKMYSHOW",
    });
    assert.equal(bms[0]?.name, "Entertainment");

    const apollo = getSuggestedCategoriesForMerchant({
      categories: sampleCategories,
      merchantName: "APOLLO HOSPITAL",
    });
    assert.equal(apollo[0]?.name, "Health");

    // "misc" / "general" are keywords on the "tag" icon; "Other" must not falsely match them.
    assert.deepEqual(
      getSuggestedCategoriesForMerchant({
        categories: sampleCategories,
        merchantName: "GENERAL TRADERS",
      }),
      []
    );
    assert.deepEqual(
      getSuggestedCategoriesForMerchant({
        categories: sampleCategories,
        merchantName: "MISC TRADERS",
      }),
      []
    );
    // Explicit "other" still matches the category name itself.
    assert.equal(
      getSuggestedCategoriesForMerchant({
        categories: sampleCategories,
        merchantName: "OTHER PAYMENT",
      })[0]?.name,
      "Other"
    );
  });

  it("falls back deterministically to usage count then name for unmatched merchants", () => {
    const usage = new Map<number, number>([
      [2, 5], // Groceries
      [3, 5], // Transport
      [1, 9], // Food & Dining
    ]);

    const ranked = rankCategoriesForMerchant({
      categories: sampleCategories,
      merchantName: "K M STORES",
      usageByCategoryId: usage,
    });

    assert.equal(ranked[0]?.category.name, "Food & Dining");
    assert.equal(ranked[1]?.category.name, "Groceries");
    assert.equal(ranked[2]?.category.name, "Transport");
    assert.equal(ranked[3]?.category.name, "Bills & Utilities");
    assert.equal(ranked[0]?.matchScore, 0);
  });

  it("respects limit, handles empty/short queries, and filters case-insensitively", () => {
    assert.deepEqual(
      getSuggestedCategoriesForMerchant({ categories: sampleCategories, merchantName: "" }),
      []
    );
    assert.deepEqual(
      getSuggestedCategoriesForMerchant({ categories: sampleCategories, merchantName: "a" }),
      []
    );
    assert.deepEqual(
      getSuggestedCategoriesForMerchant({
        categories: sampleCategories,
        merchantName: "SWIGGY INSTAMART",
        limit: 0,
      }),
      []
    );
    assert.equal(
      getSuggestedCategoriesForMerchant({
        categories: sampleCategories,
        merchantName: "SWIGGY INSTAMART",
        limit: 1,
      }).length,
      1
    );

    const filtered = filterCategoriesByQuery(sampleCategories, "  in ");
    assert.deepEqual(
      filtered.map((c) => c.name),
      ["Food & Dining", "Shopping", "Entertainment"]
    );
    assert.equal(filterCategoriesByQuery(sampleCategories, "").length, sampleCategories.length);
  });

  it("formats usage subtitles, delete messages, and direction-flip warnings accurately", () => {
    assert.equal(formatCategoryUsageSubtitle(0, 0), "Unused");
    assert.equal(formatCategoryUsageSubtitle(1, 0), "1 entry");
    assert.equal(formatCategoryUsageSubtitle(4, 0), "4 entries");
    assert.equal(formatCategoryUsageSubtitle(0, 1), "1 rule");
    assert.equal(formatCategoryUsageSubtitle(0, 3), "3 rules");
    assert.equal(formatCategoryUsageSubtitle(18, 3), "18 entries · 3 rules");

    assert.equal(
      formatCategoryDeleteMessage(0, 0),
      "This category is not used by any transactions or learned rules."
    );
    assert.equal(
      formatCategoryDeleteMessage(1, 0),
      "1 transaction will become Uncategorized."
    );
    assert.equal(
      formatCategoryDeleteMessage(5, 0),
      "5 transactions will become Uncategorized."
    );
    assert.equal(
      formatCategoryDeleteMessage(0, 1),
      "1 learned rule will be cleared."
    );
    assert.equal(
      formatCategoryDeleteMessage(0, 2),
      "2 learned rules will be cleared."
    );
    assert.equal(
      formatCategoryDeleteMessage(18, 3),
      "18 transactions and 3 learned rules will become Uncategorized."
    );

    assert.equal(formatDirectionFlipWarning("credit", 0, 0), null);
    assert.equal(
      formatDirectionFlipWarning("credit", 18, 3),
      "Switching to Income will unassign 3 learned rules and 18 expense entries."
    );
    assert.equal(
      formatDirectionFlipWarning("debit", 1, 1),
      "Switching to Expense will unassign 1 learned rule and 1 income entry."
    );
    assert.equal(
      formatDirectionFlipWarning("credit", 2, 0),
      "Switching to Income will unassign 2 expense entries."
    );
    assert.equal(
      formatDirectionFlipWarning("debit", 0, 2),
      "Switching to Expense will unassign 2 learned rules."
    );
  });
});
