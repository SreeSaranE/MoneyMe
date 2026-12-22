import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { TransactionWithDetails } from "@/data/db/types";
import { getCategoryByName } from "@/data/repositories/categoryRepository";
import {
  listTransactions,
  recordTransaction,
  recordTransfer,
} from "@/data/repositories/transactionRepository";
import {
  computeAccountSummaries,
  computeLast7DaysSpend,
  computeMonthlySummary,
  getAvailableMonths,
  getMsUntilNextLocalMidnight,
  groupTransactionsByMonth,
  matchesAccountFilter,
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
      assert.equal(
        summary.categoryBreakdown[0].categoryIcon,
        "shopping-basket"
      );
      assert.equal(summary.categoryBreakdown[0].amountMinor, 6000);
      assert.equal(summary.categoryBreakdown[0].percentage, 60);

      assert.equal(summary.categoryBreakdown[1].categoryName, "Food & Dining");
      assert.equal(summary.categoryBreakdown[1].categoryIcon, "utensils");
      assert.equal(summary.categoryBreakdown[1].percentage, 30);

      assert.equal(summary.categoryBreakdown[2].categoryName, "Uncategorized");
      assert.equal(summary.categoryBreakdown[2].categoryIcon, null);
      assert.equal(summary.categoryBreakdown[2].percentage, 10);

      assert.equal(summary.incomeCategoryBreakdown.length, 1);
      assert.equal(
        summary.incomeCategoryBreakdown[0].categoryName,
        "Uncategorized"
      );
      assert.equal(summary.incomeCategoryBreakdown[0].amountMinor, 25000);
      assert.equal(summary.incomeCategoryBreakdown[0].percentage, 100);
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

  it("enforces deterministic tie-breaking, exact month boundaries, and ignores future/invalid dates", () => {
    const { db, close } = createTestDatabase();
    try {
      const shopping = getCategoryByName(db, "Shopping");
      const food = getCategoryByName(db, "Food & Dining");
      const groceries = getCategoryByName(db, "Groceries");
      const transport = getCategoryByName(db, "Transport");
      assert.ok(shopping && food && groceries && transport);

      const decStart = new Date(2026, 11, 1, 0, 0, 0, 0).getTime();
      const decEnd = new Date(2026, 11, 31, 23, 59, 59, 999).getTime();
      const janStart = new Date(2027, 0, 1, 0, 0, 0, 0).getTime();

      // Shopping: 2 txs totaling 3000 vs Food: 1 tx totaling 3000 -> Shopping wins tie despite 'S' > 'F'.
      recordTransaction(db, {
        amountMinor: 1500,
        direction: "debit",
        recipientDisplayName: "Store A",
        occurredAt: decStart,
        categoryIdOverride: shopping.id,
      });
      recordTransaction(db, {
        amountMinor: 1500,
        direction: "debit",
        recipientDisplayName: "Store B",
        occurredAt: decStart + 1000,
        categoryIdOverride: shopping.id,
      });
      recordTransaction(db, {
        amountMinor: 3000,
        direction: "debit",
        recipientDisplayName: "Cafe",
        occurredAt: decStart + 2000,
        categoryIdOverride: food.id,
      });
      // Equal amount (2000) & equal count (1): Groceries before Transport alphabetically.
      recordTransaction(db, {
        amountMinor: 2000,
        direction: "debit",
        recipientDisplayName: "Cab",
        occurredAt: decEnd,
        categoryIdOverride: transport.id,
      });
      recordTransaction(db, {
        amountMinor: 2000,
        direction: "debit",
        recipientDisplayName: "Mart",
        occurredAt: decStart + 3000,
        categoryIdOverride: groceries.id,
      });
      // Next month exact boundary -> excluded from Dec 2026.
      recordTransaction(db, {
        amountMinor: 5000,
        direction: "debit",
        recipientDisplayName: "Jan Mart",
        occurredAt: janStart,
        categoryIdOverride: groceries.id,
      });

      const baseTxs = listTransactions(db);
      const invalidTx: TransactionWithDetails = {
        ...baseTxs[0],
        id: 99999,
        occurredAt: Number.NaN,
      };
      const withInvalid = [...baseTxs, invalidTx];

      const decSummary = computeMonthlySummary(withInvalid, {
        year: 2026,
        month: 11,
      });
      assert.equal(decSummary.totalDebitMinor, 10000);
      assert.deepEqual(
        decSummary.categoryBreakdown.map((c) => c.categoryName),
        ["Shopping", "Food & Dining", "Groceries", "Transport"]
      );

      const janSummary = computeMonthlySummary(withInvalid, {
        year: 2027,
        month: 0,
      });
      assert.equal(janSummary.totalDebitMinor, 5000);

      // 7-day bounds on Dec 9: decStart..decEnd outside [Dec 3 00:00, Dec 10 00:00).
      const dec2Late = new Date(2026, 11, 2, 23, 59, 59, 999).getTime();
      const dec3Start = new Date(2026, 11, 3, 0, 0, 0, 0).getTime();
      const dec9Late = new Date(2026, 11, 9, 23, 59, 59, 999).getTime();
      const dec10Start = new Date(2026, 11, 10, 0, 0, 0, 0).getTime();

      const sevenDay = computeLast7DaysSpend(
        [
          { ...baseTxs[0], id: 101, amountMinor: 900, direction: "debit", occurredAt: dec2Late },
          { ...baseTxs[0], id: 102, amountMinor: 1100, direction: "debit", occurredAt: dec3Start },
          { ...baseTxs[0], id: 103, amountMinor: 2200, direction: "debit", occurredAt: dec9Late },
          { ...baseTxs[0], id: 104, amountMinor: 3300, direction: "debit", occurredAt: dec10Start },
          invalidTx,
        ],
        dec9Late
      );
      assert.equal(sevenDay.days[0].amountMinor, 1100);
      assert.equal(sevenDay.days[6].amountMinor, 2200);
      assert.equal(sevenDay.totalMinor, 3300);

      const available = getAvailableMonths(withInvalid, janStart);
      assert.deepEqual(
        available.map((m) => m.key),
        ["2027-01", "2026-12"]
      );

      const sections = groupTransactionsByMonth(withInvalid);
      assert.deepEqual(
        sections.map((s) => s.key),
        ["2027-01", "2026-12"]
      );

      // Finite out-of-Date-range nowMs falls back safely to current valid Date.
      const outOfRangeMonths = getAvailableMonths([], 1e20);
      assert.equal(outOfRangeMonths.length, 1);
      assert.ok(/^\d{4}-\d{2}$/.test(outOfRangeMonths[0].key));

      const outOfRange7Day = computeLast7DaysSpend([], 1e20);
      assert.equal(outOfRange7Day.days.length, 7);
      assert.ok(
        outOfRange7Day.days.every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d.dateKey))
      );
    } finally {
      close();
    }
  });

  it("computes sorted incomeCategoryBreakdown with icons, percentages, tie-breaking, and month scoping", () => {
    const { db, close } = createTestDatabase();
    try {
      const salary = getCategoryByName(db, "Salary", "credit");
      const dividend = getCategoryByName(db, "Dividend", "credit");
      const freelance = getCategoryByName(db, "Freelance", "credit");
      const groceries = getCategoryByName(db, "Groceries", "debit");
      assert.ok(salary && dividend && freelance && groceries);

      const dec1 = new Date(2026, 11, 1, 9, 0, 0).getTime();
      const dec5 = new Date(2026, 11, 5, 11, 0, 0).getTime();
      const dec10 = new Date(2026, 11, 10, 15, 0, 0).getTime();
      const nov25 = new Date(2026, 10, 25, 12, 0, 0).getTime();

      recordTransaction(db, {
        amountMinor: 50000,
        direction: "credit",
        recipientDisplayName: "Acme Corp",
        occurredAt: dec1,
        categoryIdOverride: salary.id,
      });
      // Dividend: 2 transactions totaling 20000 vs Freelance: 1 transaction totaling 20000 -> Dividend wins tie by count.
      recordTransaction(db, {
        amountMinor: 12000,
        direction: "credit",
        recipientDisplayName: "Zerodha",
        occurredAt: dec5,
        categoryIdOverride: dividend.id,
      });
      recordTransaction(db, {
        amountMinor: 8000,
        direction: "credit",
        recipientDisplayName: "HDFC AMC",
        occurredAt: dec5 + 1000,
        categoryIdOverride: dividend.id,
      });
      recordTransaction(db, {
        amountMinor: 20000,
        direction: "credit",
        recipientDisplayName: "Design Client",
        occurredAt: dec5 + 2000,
        categoryIdOverride: freelance.id,
      });
      recordTransaction(db, {
        amountMinor: 10000,
        direction: "credit",
        recipientDisplayName: "Cashback",
        occurredAt: dec10,
      });
      // Debit transaction should stay isolated in categoryBreakdown.
      recordTransaction(db, {
        amountMinor: 4000,
        direction: "debit",
        recipientDisplayName: "K M STORES",
        occurredAt: dec10 + 1000,
        categoryIdOverride: groceries.id,
      });
      // Previous month credit must be excluded from Dec 2026.
      recordTransaction(db, {
        amountMinor: 90000,
        direction: "credit",
        recipientDisplayName: "Acme Corp",
        occurredAt: nov25,
        categoryIdOverride: salary.id,
      });

      const summary = computeMonthlySummary(listTransactions(db), {
        year: 2026,
        month: 11,
      });

      assert.equal(summary.totalCreditMinor, 100000);
      assert.equal(summary.creditCount, 5);
      assert.equal(summary.totalDebitMinor, 4000);
      assert.equal(summary.categoryBreakdown.length, 1);
      assert.equal(summary.categoryBreakdown[0].categoryName, "Groceries");

      assert.deepEqual(
        summary.incomeCategoryBreakdown.map((item) => item.categoryName),
        ["Salary", "Dividend", "Freelance", "Uncategorized"]
      );
      assert.deepEqual(
        summary.incomeCategoryBreakdown.map((item) => item.categoryIcon),
        ["briefcase", "trending-up", "laptop", null]
      );
      assert.deepEqual(
        summary.incomeCategoryBreakdown.map((item) => item.percentage),
        [50, 20, 20, 10]
      );
    } finally {
      close();
    }
  });

  it("supports sortedDesc early-exit and computes ms until next local midnight", () => {
    const { db, close } = createTestDatabase();
    try {
      const dec15 = new Date(2026, 11, 15, 12, 0, 0).getTime(); // future relative to Dec 9
      const dec9 = new Date(2026, 11, 9, 18, 0, 0).getTime();
      const dec5 = new Date(2026, 11, 5, 10, 0, 0).getTime();
      const nov30 = new Date(2026, 10, 30, 23, 0, 0).getTime();
      const oct15 = new Date(2026, 9, 15, 9, 0, 0).getTime();

      recordTransaction(db, {
        amountMinor: 5000,
        direction: "debit",
        recipientDisplayName: "Future Entry",
        occurredAt: dec15,
      });
      recordTransaction(db, {
        amountMinor: 1200,
        direction: "debit",
        recipientDisplayName: "Today",
        occurredAt: dec9,
      });
      recordTransaction(db, {
        amountMinor: 3400,
        direction: "debit",
        recipientDisplayName: "Recent",
        occurredAt: dec5,
      });
      recordTransaction(db, {
        amountMinor: 9900,
        direction: "credit",
        recipientDisplayName: "Old Credit",
        occurredAt: nov30,
      });
      recordTransaction(db, {
        amountMinor: 8800,
        direction: "debit",
        recipientDisplayName: "Older Debit",
        occurredAt: oct15,
      });

      const txs = listTransactions(db);
      assert.deepEqual(
        computeMonthlySummary(txs, { year: 2026, month: 11 }, { sortedDesc: true }),
        computeMonthlySummary(txs, { year: 2026, month: 11 })
      );
      assert.deepEqual(
        computeLast7DaysSpend(txs, dec9, { sortedDesc: true }),
        computeLast7DaysSpend(txs, dec9)
      );

      // Verify early-exit stops reading once an entry falls below the lower bound.
      let monthlyReads = 0;
      const monthlyProxy = new Proxy(txs, {
        get(target, prop, receiver) {
          if (typeof prop === "string" && /^\d+$/.test(prop)) {
            monthlyReads += 1;
          }
          return Reflect.get(target, prop, receiver);
        },
      });
      computeMonthlySummary(
        monthlyProxy,
        { year: 2026, month: 11 },
        { sortedDesc: true }
      );
      assert.equal(monthlyReads, 4);

      let sevenDayReads = 0;
      const sevenDayProxy = new Proxy(txs, {
        get(target, prop, receiver) {
          if (typeof prop === "string" && /^\d+$/.test(prop)) {
            sevenDayReads += 1;
          }
          return Reflect.get(target, prop, receiver);
        },
      });
      computeLast7DaysSpend(sevenDayProxy, dec9, { sortedDesc: true });
      assert.equal(sevenDayReads, 4);

      // Local midnight rollover delay includes a 1s buffer.
      const midday = new Date(2026, 11, 9, 12, 0, 0, 0).getTime();
      const dec10Midnight = new Date(2026, 11, 10, 0, 0, 0, 0).getTime();
      assert.equal(
        getMsUntilNextLocalMidnight(midday),
        dec10Midnight - midday + 1000
      );

      const oneMsBefore = dec10Midnight - 1;
      assert.equal(getMsUntilNextLocalMidnight(oneMsBefore), 1001);

      const exactMidnight = dec10Midnight;
      const dec11Midnight = new Date(2026, 11, 11, 0, 0, 0, 0).getTime();
      assert.equal(
        getMsUntilNextLocalMidnight(exactMidnight),
        dec11Midnight - exactMidnight + 1000
      );

      const fallbackDelay = getMsUntilNextLocalMidnight(Number.NaN);
      assert.ok(fallbackDelay >= 1000 && fallbackDelay <= 25 * 60 * 60 * 1000);
    } finally {
      close();
    }
  });
});

describe("account summaries and filtering", () => {
  it("matches account filters case-insensitively with whitespace normalization and GPay fallback", () => {
    assert.equal(matchesAccountFilter("GPay", "GPay"), true);
    assert.equal(matchesAccountFilter("  gpay ", "GPay"), true);
    assert.equal(matchesAccountFilter("HDFC   Bank", "hdfc bank"), true);
    assert.equal(matchesAccountFilter("PhonePe", "GPay"), false);
    assert.equal(matchesAccountFilter("", "GPay"), true);
    assert.equal(matchesAccountFilter("   ", "gpay"), true);
    assert.equal(matchesAccountFilter("", "PhonePe"), false);
    assert.equal(matchesAccountFilter("GPay", ""), false);
    assert.equal(matchesAccountFilter("GPay", "   "), false);
  });

  it("computes owned and historical account summaries across month-scoped and all-time periods", () => {
    const { db, close } = createTestDatabase();
    try {
      const decStart = new Date(2026, 11, 1, 0, 0, 0, 0).getTime();
      const decEnd = new Date(2026, 11, 31, 23, 59, 59, 999).getTime();
      const novLate = new Date(2026, 10, 30, 23, 59, 59, 999).getTime();
      const janStart = new Date(2027, 0, 1, 0, 0, 0, 0).getTime();

      // Owned GPay: debit 1500, credit 4000 in Dec; also test whitespace/case variant.
      recordTransaction(db, {
        amountMinor: 1500,
        direction: "debit",
        recipientDisplayName: "Store A",
        occurredAt: decStart,
        account: "GPay",
      });
      recordTransaction(db, {
        amountMinor: 4000,
        direction: "credit",
        recipientDisplayName: "Friend",
        occurredAt: decStart + 5000,
        account: "  gpay ",
      });

      // Owned Cash: debit 2500 (negative net) in Dec.
      recordTransaction(db, {
        amountMinor: 2500,
        direction: "debit",
        recipientDisplayName: "Local Mart",
        occurredAt: decEnd,
        account: "Cash",
      });

      // Historical non-owned Paytm in Dec (mixed case) and Nov.
      // listTransactions returns newest first, so decStart + 20000 ("Paytm") is encountered first.
      recordTransaction(db, {
        amountMinor: 1200,
        direction: "debit",
        recipientDisplayName: "Tea Stall",
        occurredAt: decStart + 10000,
        account: "paytm",
      });
      recordTransaction(db, {
        amountMinor: 3000,
        direction: "credit",
        recipientDisplayName: "Refund",
        occurredAt: decStart + 20000,
        account: "Paytm",
      });
      recordTransaction(db, {
        amountMinor: 8000,
        direction: "debit",
        recipientDisplayName: "Nov Paytm",
        occurredAt: novLate,
        account: "Paytm",
      });

      // Next month boundary -> excluded from Dec 2026, included in All Time.
      recordTransaction(db, {
        amountMinor: 5000,
        direction: "debit",
        recipientDisplayName: "Jan PhonePe",
        occurredAt: janStart,
        account: "PhonePe",
      });

      const baseTxs = listTransactions(db);
      const blankAccountTx: TransactionWithDetails = {
        ...baseTxs[0],
        id: 99001,
        amountMinor: 500,
        direction: "debit",
        account: "   ",
        occurredAt: decStart + 30000,
      };
      const invalidTxs: TransactionWithDetails[] = [
        { ...baseTxs[0], id: 99002, occurredAt: Number.NaN, account: "GPay" },
        {
          ...baseTxs[0],
          id: 99003,
          occurredAt: Number.POSITIVE_INFINITY,
          account: "PhonePe",
        },
        { ...baseTxs[0], id: 99004, occurredAt: 1e20, account: "Cash" },
      ];
      const allTxs = [...baseTxs, blankAccountTx, ...invalidTxs];

      // Owned list includes zero-activity PhonePe, duplicate case entry, and blank entry.
      const owned = ["GPay", "PhonePe", "Cash", "  gpay ", "   "];

      const decSnapshot = computeAccountSummaries(allTxs, owned, {
        year: 2026,
        month: 11,
      });

      assert.equal(decSnapshot.items.length, 4);
      assert.deepEqual(
        decSnapshot.items.map((item) => [item.account, item.isOwned]),
        [
          ["GPay", true],
          ["PhonePe", true],
          ["Cash", true],
          ["Paytm", false],
        ]
      );

      // GPay: debit = 1500 + 500 (blank fallback) = 2000, credit = 4000, net = +2000.
      assert.deepEqual(decSnapshot.items[0], {
        account: "GPay",
        isOwned: true,
        totalDebitMinor: 2000,
        totalCreditMinor: 4000,
        transferInMinor: 0,
        transferOutMinor: 0,
        netMinor: 2000,
        debitCount: 2,
        creditCount: 1,
        transferCount: 0,
        transactionCount: 3,
      });
      // PhonePe: 0 activity in Dec.
      assert.deepEqual(decSnapshot.items[1], {
        account: "PhonePe",
        isOwned: true,
        totalDebitMinor: 0,
        totalCreditMinor: 0,
        transferInMinor: 0,
        transferOutMinor: 0,
        netMinor: 0,
        debitCount: 0,
        creditCount: 0,
        transferCount: 0,
        transactionCount: 0,
      });
      // Cash: debit 2500, credit 0, net = -2500.
      assert.deepEqual(decSnapshot.items[2], {
        account: "Cash",
        isOwned: true,
        totalDebitMinor: 2500,
        totalCreditMinor: 0,
        transferInMinor: 0,
        transferOutMinor: 0,
        netMinor: -2500,
        debitCount: 1,
        creditCount: 0,
        transferCount: 0,
        transactionCount: 1,
      });
      // Paytm (historical non-owned): merged case-insensitively.
      assert.deepEqual(decSnapshot.items[3], {
        account: "Paytm",
        isOwned: false,
        totalDebitMinor: 1200,
        totalCreditMinor: 3000,
        transferInMinor: 0,
        transferOutMinor: 0,
        netMinor: 1800,
        debitCount: 1,
        creditCount: 1,
        transferCount: 0,
        transactionCount: 2,
      });

      assert.equal(decSnapshot.totalDebitMinor, 5700);
      assert.equal(decSnapshot.totalCreditMinor, 7000);
      assert.equal(decSnapshot.totalTransferMinor, 0);
      assert.equal(decSnapshot.netMinor, 1300);
      assert.equal(decSnapshot.transferCount, 0);
      assert.equal(decSnapshot.transactionCount, 6);

      // All Time (targetMonth = null): includes Nov Paytm and Jan PhonePe, ignores invalid timestamps.
      const allTimeSnapshot = computeAccountSummaries(allTxs, owned, null);
      assert.equal(allTimeSnapshot.items.length, 4);
      assert.equal(allTimeSnapshot.items[1].account, "PhonePe");
      assert.equal(allTimeSnapshot.items[1].totalDebitMinor, 5000);
      assert.equal(allTimeSnapshot.items[1].transactionCount, 1);

      assert.equal(allTimeSnapshot.items[3].account, "Paytm");
      assert.equal(allTimeSnapshot.items[3].totalDebitMinor, 9200);
      assert.equal(allTimeSnapshot.items[3].totalCreditMinor, 3000);
      assert.equal(allTimeSnapshot.items[3].netMinor, -6200);
      assert.equal(allTimeSnapshot.items[3].transactionCount, 3);

      assert.equal(allTimeSnapshot.totalDebitMinor, 18700);
      assert.equal(allTimeSnapshot.totalCreditMinor, 7000);
      assert.equal(allTimeSnapshot.totalTransferMinor, 0);
      assert.equal(allTimeSnapshot.netMinor, -11700);
      assert.equal(allTimeSnapshot.transferCount, 0);
      assert.equal(allTimeSnapshot.transactionCount, 8);
    } finally {
      close();
    }
  });

  it("excludes self transfers from monthly summaries and tracks transfer in/out on both accounts", () => {
    const { db, close } = createTestDatabase();
    try {
      const dec5 = new Date(2026, 11, 5, 10, 0, 0).getTime();
      const dec6 = new Date(2026, 11, 6, 12, 0, 0).getTime();

      recordTransaction(db, {
        amountMinor: 10000,
        direction: "debit",
        recipientDisplayName: "Store",
        occurredAt: dec5,
        account: "GPay",
      });
      recordTransaction(db, {
        amountMinor: 50000,
        direction: "credit",
        recipientDisplayName: "Employer",
        occurredAt: dec5 + 1000,
        account: "HDFC Bank",
      });
      recordTransfer(db, {
        amountMinor: 25000,
        fromAccount: "HDFC Bank",
        toAccount: "GPay",
        occurredAt: dec6,
      });

      const txs = listTransactions(db);
      const monthly = computeMonthlySummary(txs, { year: 2026, month: 11 });
      assert.equal(monthly.totalDebitMinor, 10000);
      assert.equal(monthly.totalCreditMinor, 50000);
      assert.equal(monthly.netMinor, 40000);
      assert.equal(monthly.transactionCount, 2);

      const sevenDay = computeLast7DaysSpend(txs, dec6);
      assert.equal(sevenDay.totalMinor, 10000);

      const accountsSnapshot = computeAccountSummaries(
        txs,
        ["HDFC Bank", "GPay"],
        { year: 2026, month: 11 }
      );
      assert.equal(accountsSnapshot.totalDebitMinor, 10000);
      assert.equal(accountsSnapshot.totalCreditMinor, 50000);
      assert.equal(accountsSnapshot.totalTransferMinor, 25000);
      assert.equal(accountsSnapshot.netMinor, 40000);
      assert.equal(accountsSnapshot.transferCount, 1);
      assert.equal(accountsSnapshot.transactionCount, 3);

      const hdfc = accountsSnapshot.items[0];
      assert.equal(hdfc.account, "HDFC Bank");
      assert.equal(hdfc.totalCreditMinor, 50000);
      assert.equal(hdfc.transferOutMinor, 25000);
      assert.equal(hdfc.transferInMinor, 0);
      assert.equal(hdfc.netMinor, 25000);
      assert.equal(hdfc.transferCount, 1);
      assert.equal(hdfc.transactionCount, 2);

      const gpay = accountsSnapshot.items[1];
      assert.equal(gpay.account, "GPay");
      assert.equal(gpay.totalDebitMinor, 10000);
      assert.equal(gpay.transferInMinor, 25000);
      assert.equal(gpay.transferOutMinor, 0);
      assert.equal(gpay.netMinor, 15000);
      assert.equal(gpay.transferCount, 1);
      assert.equal(gpay.transactionCount, 2);

      assert.equal(matchesAccountFilter("HDFC Bank", "hdfc bank", "GPay"), true);
      assert.equal(matchesAccountFilter("HDFC Bank", "gpay", "GPay"), true);
      assert.equal(matchesAccountFilter("HDFC Bank", "Cash", "GPay"), false);
    } finally {
      close();
    }
  });
});
