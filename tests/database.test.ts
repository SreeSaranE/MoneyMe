import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { getSchemaVersion, MIGRATIONS, runMigrations } from "@/data/db/migrations";
import { DEFAULT_CATEGORIES, seedDefaultCategories } from "@/data/db/seed";
import {
  createCategory,
  deleteCategory,
  getCategoryByName,
  listCategories,
  updateCategory,
} from "@/data/repositories/categoryRepository";
import {
  assignRecipientCategory,
  getRecipientByNormalizedName,
  listRecipientsWithStats,
  listUncategorizedRecipients,
} from "@/data/repositories/recipientRepository";
import {
  getAppSettings,
  getSetting,
  setDisplayName,
  setSetting,
  setThemeMode,
} from "@/data/repositories/settingsRepository";
import {
  countUncategorizedTransactions,
  deleteTransaction,
  listTransactions,
  recordTransaction,
  updateTransaction,
} from "@/data/repositories/transactionRepository";
import { parseGPayTitle } from "@/features/parser/gpayParser";
import { createTestDatabase } from "./sqliteTestHelper";

describe("SQLite migrations and seeding", () => {
  it("applies migrations idempotently and updates PRAGMA user_version", () => {
    const { db, close } = createTestDatabase({ seed: false });
    try {
      const expectedVersion = MIGRATIONS[MIGRATIONS.length - 1].version;
      assert.equal(getSchemaVersion(db), expectedVersion);

      // Re-running migrations should be a safe no-op.
      assert.equal(runMigrations(db), expectedVersion);
    } finally {
      close();
    }
  });

  it("seeds default categories once without duplicating", () => {
    const { db, close } = createTestDatabase({ seed: true });
    try {
      const first = listCategories(db);
      assert.equal(first.length, DEFAULT_CATEGORIES.length);
      assert.ok(first.every((c) => c.isDefault));

      seedDefaultCategories(db);
      const second = listCategories(db);
      assert.equal(second.length, DEFAULT_CATEGORIES.length);
    } finally {
      close();
    }
  });
});

describe("category repository", () => {
  it("supports create, update, lookup, and ON DELETE SET NULL", () => {
    const { db, close } = createTestDatabase();
    try {
      const custom = createCategory(db, {
        name: "Coffee",
        color: "#7C2D12",
        icon: "coffee",
      });
      assert.equal(custom.name, "Coffee");
      assert.equal(custom.isDefault, false);

      const updated = updateCategory(db, custom.id, { name: "Tea & Coffee" });
      assert.equal(updated?.name, "Tea & Coffee");
      assert.equal(getCategoryByName(db, "tea & coffee")?.id, custom.id);

      const txResult = recordTransaction(db, {
        amountMinor: 2500,
        direction: "debit",
        recipientDisplayName: "Chai Point",
        occurredAt: 1796369482000,
        categoryIdOverride: custom.id,
      });
      assert.equal(txResult.status, "created");
      if (txResult.status !== "created") return;

      assignRecipientCategory(db, txResult.recipient.id, custom.id);
      assert.equal(deleteCategory(db, custom.id), true);

      // Foreign key ON DELETE SET NULL should preserve recipient and transaction.
      const recipient = getRecipientByNormalizedName(db, "chai point");
      assert.equal(recipient?.categoryId, null);
      const txs = listTransactions(db);
      assert.equal(txs[0].categoryId, null);
    } finally {
      close();
    }
  });
});

describe("transactions, deduplication, and recipient auto-categorization", () => {
  it("records parsed GPay transactions and blocks duplicates by fingerprint", () => {
    const { db, close } = createTestDatabase();
    try {
      const parsed = parseGPayTitle(
        "1796369482 - 10.00 To K M STORES on Google Pay.png"
      );
      assert.equal(parsed.ok, true);
      if (!parsed.ok) return;

      const first = recordTransaction(db, {
        amountMinor: parsed.data.amountMinor,
        currency: parsed.data.currency,
        direction: parsed.data.direction,
        recipientDisplayName: parsed.data.recipientDisplayName,
        occurredAt: parsed.data.occurredAt,
        fingerprint: parsed.data.fingerprint,
        rawShareTitle: parsed.data.rawTitle,
        source: "gpay_share",
      });
      assert.equal(first.status, "created");
      if (first.status !== "created") return;
      assert.equal(first.needsCategorization, true);
      assert.equal(first.transaction.categoryId, null);
      assert.equal(first.transaction.recipientDisplayName, "K M STORES");

      // Sharing the exact same screenshot again must be rejected as duplicate.
      const duplicate = recordTransaction(db, {
        amountMinor: parsed.data.amountMinor,
        currency: parsed.data.currency,
        direction: parsed.data.direction,
        recipientDisplayName: "  k m  stores ",
        occurredAt: parsed.data.occurredAt,
        rawShareTitle: parsed.data.rawTitle,
        source: "gpay_share",
      });
      assert.equal(duplicate.status, "duplicate");
      assert.equal(duplicate.transaction.id, first.transaction.id);
      assert.equal(listTransactions(db).length, 1);
    } finally {
      close();
    }
  });

  it("learns recipient category, backfills uncategorized history, and auto-categorizes future shares", () => {
    const { db, close } = createTestDatabase();
    try {
      const groceries = getCategoryByName(db, "Groceries");
      const other = getCategoryByName(db, "Other");
      assert.ok(groceries && other);

      // 1. Two uncategorized transactions for K M STORES (different timestamps).
      const tx1 = recordTransaction(db, {
        amountMinor: 1000,
        direction: "debit",
        recipientDisplayName: "K M STORES",
        occurredAt: 1796369482000,
      });
      const tx2 = recordTransaction(db, {
        amountMinor: 4500,
        direction: "debit",
        recipientDisplayName: "k m stores",
        occurredAt: 1796373082000,
      });
      // Plus one transaction with a manual override that should NOT be overwritten on backfill.
      const tx3 = recordTransaction(db, {
        amountMinor: 2000,
        direction: "debit",
        recipientDisplayName: "K M STORES",
        occurredAt: 1796376682000,
        categoryIdOverride: other.id,
      });

      assert.equal(tx1.status, "created");
      assert.equal(tx2.status, "created");
      assert.equal(tx3.status, "created");
      if (tx1.status !== "created" || tx3.status !== "created") return;

      assert.equal(countUncategorizedTransactions(db), 2);
      const pendingRecipients = listUncategorizedRecipients(db);
      assert.equal(pendingRecipients.length, 1);
      assert.equal(pendingRecipients[0].transactionCount, 2);
      assert.equal(pendingRecipients[0].totalAmountMinor, 5500);

      // 2. User assigns Groceries to K M STORES -> learn + backfill.
      const learned = assignRecipientCategory(
        db,
        tx1.recipient.id,
        groceries.id
      );
      assert.equal(learned.recipient?.categoryId, groceries.id);
      assert.equal(learned.backfilledCount, 2);
      assert.equal(countUncategorizedTransactions(db), 0);
      assert.equal(listUncategorizedRecipients(db).length, 0);

      // Verify manual override on tx3 stayed "Other".
      const allAfterLearn = listTransactions(db);
      const tx3Updated = allAfterLearn.find((t) => t.id === tx3.transaction.id);
      assert.equal(tx3Updated?.categoryId, other.id);

      // 3. Future transaction from K M STORES auto-categorizes as Groceries.
      const tx4 = recordTransaction(db, {
        amountMinor: 7500,
        direction: "debit",
        recipientDisplayName: "K M STORES",
        occurredAt: 1796380282000,
      });
      assert.equal(tx4.status, "created");
      if (tx4.status !== "created") return;
      assert.equal(tx4.needsCategorization, false);
      assert.equal(tx4.transaction.categoryId, groceries.id);
      assert.equal(tx4.transaction.categoryName, "Groceries");
    } finally {
      close();
    }
  });

  it("supports transaction update, filtering, and deletion", () => {
    const { db, close } = createTestDatabase();
    try {
      const food = getCategoryByName(db, "Food & Dining");
      assert.ok(food);

      const created = recordTransaction(db, {
        amountMinor: 15000,
        direction: "debit",
        recipientDisplayName: "Zomato",
        occurredAt: 1796369482000,
      });
      assert.equal(created.status, "created");
      if (created.status !== "created") return;

      const updated = updateTransaction(db, created.transaction.id, {
        amountMinor: 16500,
        categoryId: food.id,
      });
      assert.equal(updated?.amountMinor, 16500);
      assert.equal(updated?.categoryName, "Food & Dining");

      assert.equal(listTransactions(db, { categoryId: food.id }).length, 1);
      assert.equal(listTransactions(db, { uncategorizedOnly: true }).length, 0);

      assert.equal(deleteTransaction(db, created.transaction.id), true);
      assert.equal(listTransactions(db).length, 0);
    } finally {
      close();
    }
  });

  it("persists account and description with GPay defaults in migration v2", () => {
    const { db, close } = createTestDatabase();
    try {
      assert.ok(getSchemaVersion(db) >= 2);

      const first = recordTransaction(db, {
        amountMinor: 5000,
        direction: "debit",
        recipientDisplayName: "Default Store",
        occurredAt: 1796369482000,
      });
      assert.equal(first.status, "created");
      if (first.status !== "created") return;
      assert.equal(first.transaction.account, "GPay");
      assert.equal(first.transaction.description, null);

      const second = recordTransaction(db, {
        amountMinor: 12000,
        direction: "credit",
        recipientDisplayName: "Freelance Client",
        occurredAt: 1796373082000,
        account: "HDFC Bank",
        description: "  Design milestone  ",
      });
      assert.equal(second.status, "created");
      if (second.status !== "created") return;
      assert.equal(second.transaction.account, "HDFC Bank");
      assert.equal(second.transaction.description, "Design milestone");

      const updated = updateTransaction(db, second.transaction.id, {
        account: "Cash",
        description: "",
      });
      assert.equal(updated?.account, "Cash");
      assert.equal(updated?.description, null);
    } finally {
      close();
    }
  });

  it("persists, updates, and safely parses products in migration v3", () => {
    const { db, close } = createTestDatabase();
    try {
      assert.equal(getSchemaVersion(db), 3);

      const emptyTx = recordTransaction(db, {
        amountMinor: 5000,
        direction: "debit",
        recipientDisplayName: "Tea Stall",
        occurredAt: 1796369482000,
      });
      assert.equal(emptyTx.status, "created");
      if (emptyTx.status !== "created") return;
      assert.deepEqual(emptyTx.transaction.products, []);

      const withProducts = recordTransaction(db, {
        amountMinor: 15000,
        direction: "debit",
        recipientDisplayName: "Supermarket",
        occurredAt: 1796373082000,
        products: [
          { name: "  Milk  ", amount: " 60 " },
          { name: "   ", amount: "  " },
          { name: "Bread", amount: "" },
        ],
      });
      assert.equal(withProducts.status, "created");
      if (withProducts.status !== "created") return;
      assert.deepEqual(withProducts.transaction.products, [
        { name: "Milk", amount: "60" },
        { name: "Bread", amount: "" },
      ]);

      const updated = updateTransaction(db, withProducts.transaction.id, {
        products: [{ name: "Butter", amount: "90" }],
      });
      assert.deepEqual(updated?.products, [{ name: "Butter", amount: "90" }]);

      const cleared = updateTransaction(db, withProducts.transaction.id, {
        products: [],
      });
      assert.deepEqual(cleared?.products, []);

      // Malformed JSON in products column should safely parse as [].
      db.runSync("UPDATE transactions SET products = ? WHERE id = ?", [
        "{not-valid-json",
        withProducts.transaction.id,
      ]);
      const reloaded = listTransactions(db).find(
        (t) => t.id === withProducts.transaction.id
      );
      assert.deepEqual(reloaded?.products, []);
    } finally {
      close();
    }
  });
});

describe("settings repository", () => {
  it("reads defaults and persists theme mode and display name idempotently", () => {
    const { db, close } = createTestDatabase();
    try {
      assert.deepEqual(getAppSettings(db), {
        themeMode: "system",
        displayName: "",
      });

      setThemeMode(db, "dark");
      setDisplayName(db, "  Saran  ");
      assert.deepEqual(getAppSettings(db), {
        themeMode: "dark",
        displayName: "Saran",
      });

      // Overwrite existing values cleanly
      setThemeMode(db, "light");
      assert.equal(getAppSettings(db).themeMode, "light");

      // Invalid theme value falls back to system
      setSetting(db, "theme_mode", "invalid");
      assert.equal(getSetting(db, "theme_mode"), "invalid");
      assert.equal(getAppSettings(db).themeMode, "system");
    } finally {
      close();
    }
  });
});

describe("listRecipientsWithStats", () => {
  it("returns recipients with transaction counts, recency order, and learned category metadata", () => {
    const { db, close } = createTestDatabase();
    try {
      recordTransaction(db, {
        amountMinor: 5000,
        direction: "debit",
        recipientDisplayName: "Zomato",
        occurredAt: 1796300000000,
      });
      recordTransaction(db, {
        amountMinor: 8000,
        direction: "debit",
        recipientDisplayName: "Zomato",
        occurredAt: 1796350000000,
      });
      const km = recordTransaction(db, {
        amountMinor: 1500,
        direction: "debit",
        recipientDisplayName: "K M STORES",
        occurredAt: 1796360000000,
      });
      assert.equal(km.status, "created");

      const food = getCategoryByName(db, "Food & Dining");
      assert.ok(food);
      const before = listRecipientsWithStats(db);
      assert.equal(before.length, 2);
      assert.equal(before[0].displayName, "K M STORES");
      assert.equal(before[0].transactionCount, 1);
      assert.equal(before[0].categoryName, null);
      assert.equal(before[1].displayName, "Zomato");
      assert.equal(before[1].transactionCount, 2);

      assignRecipientCategory(db, before[1].id, food.id);
      const after = listRecipientsWithStats(db);
      const zomato = after.find((r) => r.displayName === "Zomato");
      assert.equal(zomato?.categoryId, food.id);
      assert.equal(zomato?.categoryName, "Food & Dining");
      assert.ok(zomato?.categoryColor);
    } finally {
      close();
    }
  });
});
