import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { TransactionWithDetails } from "@/data/db/types";
import {
  computeFilteredTransactionsSummary,
  filterTransactions,
  firstRouteParam,
  formatFilteredSummaryHeadline,
  formatMonthKeyLabel,
  parseAccountParam,
  parseCategoryParam,
  parseDateParam,
  parseDirectionParam,
  parseMonthParam,
} from "@/features/analytics/transactionFilter";

function makeTx(
  overrides: Partial<TransactionWithDetails> & { id: number }
): TransactionWithDetails {
  return {
    amountMinor: 1000,
    currency: "INR",
    direction: "debit",
    recipientId: 1,
    categoryId: 10,
    occurredAt: new Date(2026, 11, 15, 12, 0, 0).getTime(),
    fingerprint: `fp-${overrides.id}`,
    rawShareTitle: null,
    source: "manual",
    account: "GPay",
    toAccount: null,
    description: null,
    products: [],
    createdAt: new Date(2026, 11, 15, 12, 0, 0).getTime(),
    recipientDisplayName: "Zomato",
    recipientNormalizedName: "zomato",
    categoryName: "Food & Dining",
    categoryColor: "#EA580C",
    categoryIcon: "utensils",
    ...overrides,
  };
}

describe("transactionFilter route param parsers", () => {
  it("parses single, array, and invalid route params safely", () => {
    assert.equal(firstRouteParam("  hello  "), "hello");
    assert.equal(firstRouteParam([" first ", "second"]), "first");
    assert.equal(firstRouteParam("   "), null);
    assert.equal(firstRouteParam(undefined), null);

    assert.equal(parseAccountParam("  HDFC   Bank "), "HDFC Bank");
    assert.equal(parseAccountParam(["GPay", "Cash"]), "GPay");
    assert.equal(parseAccountParam("   "), null);

    assert.equal(parseDirectionParam("debit"), "debit");
    assert.equal(parseDirectionParam("credit"), "credit");
    assert.equal(parseDirectionParam("transfer"), "transfer");
    assert.equal(parseDirectionParam("invalid"), "all");
    assert.equal(parseDirectionParam(undefined), "all");

    assert.deepEqual(parseCategoryParam("uncategorized"), {
      kind: "uncategorized",
    });
    assert.deepEqual(parseCategoryParam("42"), { kind: "id", categoryId: 42 });
    assert.equal(parseCategoryParam("0"), null);
    assert.equal(parseCategoryParam("01"), null);
    assert.equal(parseCategoryParam("-5"), null);
    assert.equal(parseCategoryParam("12.3"), null);
    assert.equal(parseCategoryParam("abc"), null);
    assert.equal(parseCategoryParam("999999999999999999999"), null);

    assert.equal(parseMonthParam("2026-12"), "2026-12");
    assert.equal(parseMonthParam("2026-01"), "2026-01");
    assert.equal(parseMonthParam("2026-00"), null);
    assert.equal(parseMonthParam("2026-13"), null);
    assert.equal(parseMonthParam("2026-1"), null);

    assert.equal(parseDateParam("2026-12-15"), "2026-12-15");
    assert.equal(parseDateParam("2026-02-28"), "2026-02-28");
    assert.equal(parseDateParam("2026-02-29"), null);
    assert.equal(parseDateParam("2026-02-31"), null);
    assert.equal(parseDateParam("2024-02-29"), "2024-02-29");
    assert.equal(parseDateParam("bad-date"), null);

    assert.equal(formatMonthKeyLabel("2026-12"), "Dec 2026");
    assert.equal(formatMonthKeyLabel("2026-01"), "Jan 2026");
    assert.equal(formatMonthKeyLabel("invalid"), "invalid");
  });
});

describe("filterTransactions and summary formatting", () => {
  const sampleTxs: TransactionWithDetails[] = [
    makeTx({
      id: 1,
      direction: "debit",
      amountMinor: 45000,
      account: "GPay",
      categoryId: 10,
      categoryName: "Food & Dining",
      recipientDisplayName: "Zomato",
      occurredAt: new Date(2026, 11, 15, 13, 0, 0).getTime(),
      description: "Lunch order",
      products: [{ name: "Biryani", amount: "450" }],
    }),
    makeTx({
      id: 2,
      direction: "debit",
      amountMinor: 12000,
      account: "Cash",
      categoryId: null,
      categoryName: null,
      recipientDisplayName: "Tea Stall",
      occurredAt: new Date(2026, 11, 15, 17, 30, 0).getTime(),
    }),
    makeTx({
      id: 3,
      direction: "credit",
      amountMinor: 100000,
      account: "HDFC Bank",
      categoryId: 20,
      categoryName: "Salary",
      recipientDisplayName: "Acme Corp",
      occurredAt: new Date(2026, 11, 1, 9, 0, 0).getTime(),
    }),
    makeTx({
      id: 4,
      direction: "transfer",
      amountMinor: 50000,
      account: "HDFC Bank",
      toAccount: "GPay",
      recipientId: null,
      categoryId: null,
      categoryName: null,
      recipientDisplayName: "HDFC Bank → GPay",
      occurredAt: new Date(2026, 10, 20, 10, 0, 0).getTime(),
    }),
    makeTx({
      id: 5,
      direction: "debit",
      amountMinor: 2000,
      occurredAt: Number.NaN,
    }),
  ];

  it("filters by account, category, uncategorized (excluding transfers), month, date, direction, and query", () => {
    const base = {
      account: null,
      category: null,
      month: null,
      date: null,
      direction: "all" as const,
      query: "",
    };

    assert.deepEqual(
      filterTransactions(sampleTxs, {
        ...base,
        category: { kind: "uncategorized" },
      }).map((t) => t.id),
      [2]
    );

    assert.deepEqual(
      filterTransactions(sampleTxs, {
        ...base,
        category: { kind: "id", categoryId: 10 },
      }).map((t) => t.id),
      [1, 5]
    );

    assert.deepEqual(
      filterTransactions(sampleTxs, {
        ...base,
        month: "2026-12",
      }).map((t) => t.id),
      [1, 2, 3]
    );

    assert.deepEqual(
      filterTransactions(sampleTxs, {
        ...base,
        date: "2026-12-15",
        direction: "debit",
      }).map((t) => t.id),
      [1, 2]
    );

    assert.deepEqual(
      filterTransactions(sampleTxs, {
        ...base,
        account: "gpay",
        query: "self transfer",
      }).map((t) => t.id),
      [4]
    );

    assert.deepEqual(
      filterTransactions(sampleTxs, {
        ...base,
        query: "biryani",
      }).map((t) => t.id),
      [1]
    );
  });

  it("computes summaries and formats headlines for debit, credit, transfer, and mixed sets", () => {
    const debitOnly = computeFilteredTransactionsSummary([
      sampleTxs[0],
      sampleTxs[1],
    ]);
    assert.deepEqual(debitOnly, {
      count: 2,
      totalDebitMinor: 57000,
      totalCreditMinor: 0,
      totalTransferMinor: 0,
      netMinor: -57000,
    });
    assert.deepEqual(formatFilteredSummaryHeadline(debitOnly, "all"), {
      countLabel: "2 entries",
      valueLabel: "-₹570.00",
      tone: "danger",
    });

    const singleCredit = computeFilteredTransactionsSummary([sampleTxs[2]]);
    assert.deepEqual(formatFilteredSummaryHeadline(singleCredit, "all"), {
      countLabel: "1 entry",
      valueLabel: "+₹1,000.00",
      tone: "success",
    });

    const singleTransfer = computeFilteredTransactionsSummary([sampleTxs[3]]);
    assert.deepEqual(formatFilteredSummaryHeadline(singleTransfer, "all"), {
      countLabel: "1 transfer",
      valueLabel: "₹500.00",
      tone: "accent",
    });

    const mixed = computeFilteredTransactionsSummary([
      sampleTxs[0],
      sampleTxs[2],
      sampleTxs[3],
    ]);
    assert.deepEqual(mixed, {
      count: 3,
      totalDebitMinor: 45000,
      totalCreditMinor: 100000,
      totalTransferMinor: 50000,
      netMinor: 55000,
    });
    assert.deepEqual(formatFilteredSummaryHeadline(mixed, "all"), {
      countLabel: "3 entries",
      valueLabel: "Net +₹550.00",
      tone: "success",
    });

    const empty = computeFilteredTransactionsSummary([]);
    assert.deepEqual(formatFilteredSummaryHeadline(empty, "debit"), {
      countLabel: "0 entries",
      valueLabel: "-₹0.00",
      tone: "neutral",
    });
  });
});
