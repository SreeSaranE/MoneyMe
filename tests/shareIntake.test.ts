import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { getCategoryByName } from "@/data/repositories/categoryRepository";
import { assignRecipientCategory } from "@/data/repositories/recipientRepository";
import { listTransactions } from "@/data/repositories/transactionRepository";
import { processIncomingShareIntent } from "@/features/share-intake/processShareIntent";
import { createTestDatabase } from "./sqliteTestHelper";

describe("processIncomingShareIntent", () => {
  it("parses and records a shared GPay screenshot, then detects duplicates", () => {
    const { db, close } = createTestDatabase();
    try {
      const shareIntent = {
        type: "media" as const,
        files: [
          {
            fileName: "1796369482 - 10.00 To K M STORES on Google Pay.png",
            mimeType: "image/png",
            path: "file:///cache/1796369482.png",
            size: 197046,
            width: 1080,
            height: 2400,
            duration: null,
          },
        ],
        text: null,
        webUrl: null,
        meta: null,
      };

      const first = processIncomingShareIntent(db, shareIntent, 1796369500000);
      assert.equal(first.kind, "created");
      if (first.kind !== "created") return;

      assert.equal(first.needsCategorization, true);
      assert.equal(first.transaction.amountMinor, 1000);
      assert.equal(first.transaction.recipientDisplayName, "K M STORES");
      assert.equal(first.transaction.source, "gpay_share");

      // Re-sharing the exact same receipt should return duplicate.
      const second = processIncomingShareIntent(db, shareIntent, 1796369600000);
      assert.equal(second.kind, "duplicate");
      assert.equal(listTransactions(db).length, 1);
    } finally {
      close();
    }
  });

  it("auto-categorizes repeat shared transactions after learning recipient category", () => {
    const { db, close } = createTestDatabase();
    try {
      const groceries = getCategoryByName(db, "Groceries");
      assert.ok(groceries);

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

      assignRecipientCategory(db, first.recipient.id, groceries.id);

      const repeat = processIncomingShareIntent(db, {
        type: "media",
        files: [
          {
            fileName: "1796373082 - 55.00 To K M STORES on Google Pay.png",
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
      assert.equal(repeat.transaction.categoryName, "Groceries");
    } finally {
      close();
    }
  });

  it("returns unmatched outcome with imageUri for non-GPay screenshots", () => {
    const { db, close } = createTestDatabase();
    try {
      const outcome = processIncomingShareIntent(db, {
        type: "media",
        files: [
          {
            fileName: "Screenshot_20261204_130122.png",
            mimeType: "image/png",
            path: "file:///cache/Screenshot_20261204_130122.png",
            size: 50000,
            width: 1080,
            height: 2400,
            duration: null,
          },
        ],
        text: null,
        webUrl: null,
        meta: null,
      });

      assert.equal(outcome.kind, "unmatched");
      if (outcome.kind !== "unmatched") return;
      assert.equal(outcome.rawTitle, "Screenshot_20261204_130122.png");
      assert.equal(outcome.imageUri, "file:///cache/Screenshot_20261204_130122.png");
      assert.equal(listTransactions(db).length, 0);
    } finally {
      close();
    }
  });
});
