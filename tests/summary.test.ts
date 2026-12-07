import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { getCategoryByName } from "@/data/repositories/categoryRepository";
import {
  listTransactions,
  recordTransaction,
} from "@/data/repositories/transactionRepository";
import {
  computeMonthlySummary,
  getAvailableMonths,
} from "@/features/analytics/summaryService";
import { createTestDatabase } from "./sqliteTestHelper";

describe("monthly and category spending summaries", () => {
  it("lists available months sorted newest first including current month", () => {
    const { db, close } = createTestDatabase();
    try {
      const nov2026 = new Date(2026, 10, 15, 12, 0, 0).getTime();
      const oct2026 = new Date(2026, 9, 5, 10, 0, 0).getTime();
      const dec2026 = new Date(2026, 11, 7, 9, 0, 0).getTime();

      recordTransaction(db, {
        amountMinor: 5000,
        direction: "debit",
        recipientDisplayName: "Shop A",
        occurredAt: oct2026,
      });
      recordTransaction(db, {
        amountMinor: 7000,
        direction: "debit",
        recipientDisplayName: "Shop B",
        occurredAt: nov2026,
      });

      const months = getAvailableMonths(listTransactions(db), dec2026);
      assert.deepEqual(
        months.map((m) => m.key),
        ["2026-12", "2026-11", "2026-10"]
      );
    } finally {
      close();
    }
  });

  it("computes debit/credit totals, net flow, and sorted category breakdown", () => {
    const { db, close } = createTestDatabase();
    try {
      const groceries = getCategoryByName(db, "Groceries");
      const food = getCategoryByName(db, "Food & Dining");
      assert.ok(groceries && food);

      const dec4 = new Date(2026, 11, 4, 13, 1, 0).getTime();
      const dec5 = new Date(2026, 11, 5, 18, 30, 0).getTime();
      const dec6 = new Date(2026, 11, 6, 9, 15, 0).getTime();
      const dec7 = new Date(2026, 11, 7, 10, 0, 0).getTime();
      const nov28 = new Date(2026, 10, 28, 10, 0, 0).getTime();

      recordTransaction(db, {
        amountMinor: 6000,
        direction: "debit",
        recipientDisplayName: "K M STORES",
        occurredAt: dec4,
        categoryIdOverride: groceries.id,
      });
      recordTransaction(db, {
        amountMinor: 3000,
        direction: "debit",
        recipientDisplayName: "Zomato",
        occurredAt: dec5,
        categoryIdOverride: food.id,
      });
      recordTransaction(db, {
        amountMinor: 1000,
        direction: "debit",
        recipientDisplayName: "Unknown Stall",
        occurredAt: dec6,
      });
      recordTransaction(db, {
        amountMinor: 25000,
        direction: "credit",
        recipientDisplayName: "Friend Refund",
        occurredAt: dec7,
      });
      // Different month should be excluded from Dec 2026 summary.
      recordTransaction(db, {
        amountMinor: 99900,
        direction: "debit",
        recipientDisplayName: "Old Month",
        occurredAt: nov28,
        categoryIdOverride: groceries.id,
      });

      const summary = computeMonthlySummary(listTransactions(db), {
        year: 2026,
        month: 11,
      });

      assert.equal(summary.totalDebitMinor, 10000);
      assert.equal(summary.totalCreditMinor, 25000);
      assert.equal(summary.netMinor, 15000);
      assert.equal(summary.debitCount, 3);
      assert.equal(summary.creditCount, 1);
      assert.equal(summary.categoryBreakdown.length, 3);

      assert.equal(summary.categoryBreakdown[0].categoryName, "Groceries");
      assert.equal(summary.categoryBreakdown[0].amountMinor, 6000);
      assert.equal(summary.categoryBreakdown[0].percentage, 60);

      assert.equal(summary.categoryBreakdown[1].categoryName, "Food & Dining");
      assert.equal(summary.categoryBreakdown[1].percentage, 30);

      assert.equal(summary.categoryBreakdown[2].categoryName, "Uncategorized");
      assert.equal(summary.categoryBreakdown[2].percentage, 10);
    } finally {
      close();
    }
  });
});
