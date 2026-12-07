import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { getCategoryByName } from "@/data/repositories/categoryRepository";
import {
  listTransactions,
  recordTransaction,
} from "@/data/repositories/transactionRepository";
import {
  forgetRecipientCategory,
  getCategorizationQueue,
  learnRecipientCategory,
  resolveLearnedCategoryId,
} from "@/features/categorization/categorizationService";
import { processIncomingShareIntent } from "@/features/share-intake/processShareIntent";
import { createTestDatabase } from "./sqliteTestHelper";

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

      const queueBefore = getCategorizationQueue(db);
      assert.equal(queueBefore.pendingRecipientCount, 1);
      assert.equal(queueBefore.pendingTransactionCount, 1);
      assert.equal(queueBefore.learnedRecipients.length, 0);
      assert.equal(resolveLearnedCategoryId(db, "K M STORES"), null);

      // Step 3 & 4: User assigns category -> learn locally + backfill.
      const learned = learnRecipientCategory(db, {
        recipientId: first.recipient.id,
        categoryId: groceries.id,
      });
      assert.equal(learned.categoryName, "Groceries");
      assert.equal(learned.backfilledCount, 1);
      assert.equal(resolveLearnedCategoryId(db, "  k m  stores "), groceries.id);

      const queueAfter = getCategorizationQueue(db);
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
      assert.equal(getCategorizationQueue(db).pendingRecipientCount, 0);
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
      assert.equal(getCategorizationQueue(db).learnedRecipients.length, 0);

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
      assert.equal(getCategorizationQueue(db).pendingRecipientCount, 1);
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
});
