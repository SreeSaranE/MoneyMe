import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { getCategoryByName } from "@/data/repositories/categoryRepository";
import {
  listTransactions,
  recordTransaction,
} from "@/data/repositories/transactionRepository";
import {
  computeLast7DaysSpend,
  computeMonthlySummary,
  getAvailableMonths,
  groupTransactionsByMonth,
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
      assert.equal(summary.avgDebitMinor, 3333);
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

  it("computes last 7 days debit spend and groups transactions by month", () => {
    const { db, close } = createTestDatabase();
    try {
      const dec1 = new Date(2026, 11, 1, 9, 0, 0).getTime(); // outside 7d window relative to Dec 9
      const dec3 = new Date(2026, 11, 3, 10, 0, 0).getTime(); // day 0 of window
      const dec7 = new Date(2026, 11, 7, 14, 0, 0).getTime();
      const dec9 = new Date(2026, 11, 9, 18, 0, 0).getTime(); // today
      const nov20 = new Date(2026, 10, 20, 12, 0, 0).getTime();

      recordTransaction(db, {
        amountMinor: 50000,
        direction: "debit",
        recipientDisplayName: "Old Dec",
        occurredAt: dec1,
      });
      recordTransaction(db, {
        amountMinor: 25000,
        direction: "debit",
        recipientDisplayName: "Day One",
        occurredAt: dec3,
      });
      recordTransaction(db, {
        amountMinor: 125000,
        direction: "debit",
        recipientDisplayName: "Peak Day",
        occurredAt: dec7,
      });
      recordTransaction(db, {
        amountMinor: 99900,
        direction: "credit",
        recipientDisplayName: "Credit Ignored",
        occurredAt: dec9,
      });
      recordTransaction(db, {
        amountMinor: 10000,
        direction: "debit",
        recipientDisplayName: "Today Spend",
        occurredAt: dec9,
      });
      recordTransaction(db, {
        amountMinor: 40000,
        direction: "debit",
        recipientDisplayName: "Nov Spend",
        occurredAt: nov20,
      });

      const txs = listTransactions(db);
      const sevenDay = computeLast7DaysSpend(txs, dec9);

      assert.equal(sevenDay.days.length, 7);
      assert.equal(sevenDay.days[0].dateKey, "2026-12-03");
      assert.equal(sevenDay.days[0].amountMinor, 25000);
      assert.equal(sevenDay.days[6].dateKey, "2026-12-09");
      assert.equal(sevenDay.days[6].amountMinor, 10000);
      assert.equal(sevenDay.days[6].isToday, true);
      assert.equal(sevenDay.peakMinor, 125000);
      assert.equal(sevenDay.totalMinor, 160000);

      const sections = groupTransactionsByMonth(txs);
      assert.deepEqual(
        sections.map((s) => s.title),
        ["December 2026", "November 2026"]
      );
      assert.equal(sections[0].data.length, 5);
      assert.equal(sections[1].data.length, 1);
    } finally {
      close();
    }
  });
});
