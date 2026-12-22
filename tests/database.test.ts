import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { getSchemaVersion, MIGRATIONS, runMigrations } from "@/data/db/migrations";
import {
  ALL_DEFAULT_CATEGORIES,
  DEFAULT_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
  seedDefaultCategories,
} from "@/data/db/seed";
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
  getRecipientStatsSnapshot,
  upsertRecipient,
} from "@/data/repositories/recipientRepository";
import {
  getSetting,
  setSetting,
} from "@/data/repositories/settingsRepository";
import {
  deleteTransaction,
  findTransactionByFingerprint,
  listTransactions,
  recordTransaction,
  recordTransfer,
  updateTransaction,
} from "@/data/repositories/transactionRepository";
import { learnRecipientCategory } from "@/features/categorization/categorizationService";
import { parseGPayTitle } from "@/features/parser/gpayParser";
import { normalizeRecipientName } from "@/features/parser/normalizer";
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
      assert.equal(first.length, ALL_DEFAULT_CATEGORIES.length);
      assert.equal(
        listCategories(db, { direction: "debit" }).length,
        DEFAULT_CATEGORIES.length
      );
      assert.equal(
        listCategories(db, { direction: "credit" }).length,
        DEFAULT_INCOME_CATEGORIES.length
      );
      assert.ok(first.every((c) => c.isDefault));

      seedDefaultCategories(db);
      const second = listCategories(db);
      assert.equal(second.length, ALL_DEFAULT_CATEGORIES.length);
    } finally {
      close();
    }
  });

  it("upgrades a populated v1 database cleanly to v6, scopes categories by direction, and enforces transfer integrity", () => {
    const { db, close } = createTestDatabase({ migrate: false });
    try {
      // Apply only v1 schema.
      db.withTransactionSync(() => {
        MIGRATIONS[0].up(db);
        db.execSync("PRAGMA user_version = 1;");
      });

      db.runSync(
        `INSERT INTO categories (name, color, icon, is_default, created_at)
         VALUES ('Food', '#EA580C', 'utensils', 0, 1796369482000)`
      );
      db.runSync(
        `INSERT INTO categories (name, color, icon, is_default, created_at)
         VALUES ('food', '#16A34A', 'tag', 0, 1796369483000)`
      );
      const cat1 = db.getFirstSync<{ id: number }>(
        "SELECT id FROM categories WHERE name = 'Food'"
      );
      const dupCat = db.getFirstSync<{ id: number }>(
        "SELECT id FROM categories WHERE name = 'food'"
      );
      assert.ok(cat1 && dupCat);

      db.runSync(
        `INSERT INTO recipients (normalized_name, display_name, category_id, last_seen_at)
         VALUES ('zomato', 'Zomato', ?, 1796369482000)`,
        [dupCat.id]
      );
      const rec = db.getFirstSync<{ id: number }>(
        "SELECT id FROM recipients WHERE normalized_name = 'zomato'"
      );
      assert.ok(rec);

      db.runSync(
        `INSERT INTO transactions (
           amount_minor, currency, direction, recipient_id, category_id,
           occurred_at, fingerprint, raw_share_title, source, created_at
         ) VALUES (12000, 'INR', 'debit', ?, ?, 1796369482000, 'v1:1796369482|12000|debit|zomato', NULL, 'manual', 1796369482000)`,
        [rec.id, dupCat.id]
      );
      db.runSync(
        `INSERT INTO transactions (
           amount_minor, currency, direction, recipient_id, category_id,
           occurred_at, fingerprint, raw_share_title, source, created_at
         ) VALUES (50000, 'INR', 'credit', ?, ?, 1796369490000, 'v1:1796369490|50000|credit|zomato', NULL, 'manual', 1796369490000)`,
        [rec.id, cat1.id]
      );

      const finalVersion = runMigrations(db);
      assert.equal(finalVersion, MIGRATIONS[MIGRATIONS.length - 1].version);

      const catsAfter = listCategories(db);
      assert.equal(catsAfter.length, 1);
      assert.equal(catsAfter[0].id, cat1.id);
      assert.equal(catsAfter[0].direction, "debit");

      const recAfter = getRecipientByNormalizedName(db, "zomato");
      assert.equal(recAfter?.categoryId, cat1.id);
      assert.equal(recAfter?.creditCategoryId, null);

      const txs = listTransactions(db);
      assert.equal(txs.length, 2);
      const debitTx = txs.find((t) => t.direction === "debit");
      const creditTx = txs.find((t) => t.direction === "credit");
      assert.equal(debitTx?.categoryId, cat1.id);
      assert.equal(creditTx?.categoryId, null);
      assert.equal(debitTx?.account, "GPay");
      assert.equal(debitTx?.description, null);
      assert.deepEqual(debitTx?.products, []);

      const indexes = db.getAllSync<{ name: string }>(
        "SELECT name FROM sqlite_master WHERE type = 'index'"
      );
      const indexNames = new Set(indexes.map((idx) => idx.name));
      assert.ok(indexNames.has("idx_categories_direction_name_nocase"));
      assert.ok(indexNames.has("idx_recipients_credit_category_id"));
      assert.ok(indexNames.has("idx_transactions_occurred_at"));
      assert.ok(indexNames.has("idx_transactions_recipient_id"));
      assert.ok(indexNames.has("idx_transactions_category_id"));
      assert.ok(indexNames.has("idx_transactions_occurred_at_id"));
      assert.ok(indexNames.has("idx_transactions_category_occurred"));
      assert.ok(indexNames.has("idx_recipients_last_seen_at"));

      assert.equal(debitTx?.toAccount, null);
      assert.throws(() => {
        db.runSync(
          `INSERT INTO transactions (
             amount_minor, currency, direction, recipient_id, category_id,
             occurred_at, fingerprint, raw_share_title, source, account, to_account, created_at
           ) VALUES (1000, 'INR', 'transfer', NULL, NULL, 1796369499000, 'bad-fp', NULL, 'manual', 'GPay', NULL, 1796369499000)`
        );
      });

      // Seeding after upgrade populates income defaults without resurrecting missing debit defaults.
      seedDefaultCategories(db);
      assert.equal(listCategories(db, { direction: "debit" }).length, 1);
      assert.equal(
        listCategories(db, { direction: "credit" }).length,
        DEFAULT_INCOME_CATEGORIES.length
      );
    } finally {
      close();
    }
  });

  it("does not resurrect deleted default categories on restart once seeded", () => {
    const { db, close } = createTestDatabase({ seed: true });
    try {
      for (const cat of listCategories(db)) {
        deleteCategory(db, cat.id);
      }
      assert.equal(listCategories(db).length, 0);

      seedDefaultCategories(db);
      assert.equal(listCategories(db).length, 0);
    } finally {
      close();
    }
  });

  it("supports savepoint rollback inside nested withTransactionSync", () => {
    const { db, close } = createTestDatabase();
    try {
      const outerCat = db.withTransactionSync(() => {
        const created = createCategory(db, { name: "Outer Keep" });
        assert.throws(() => {
          db.withTransactionSync(() => {
            createCategory(db, { name: "Inner Rollback" });
            throw new Error("inner abort");
          });
        }, /inner abort/);
        return created;
      });

      assert.ok(getCategoryByName(db, outerCat.name));
      assert.equal(getCategoryByName(db, "Inner Rollback"), null);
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

      // Case-insensitive and Unicode duplicate names must be rejected within the same direction.
      createCategory(db, { name: "Café", direction: "debit" });
      assert.throws(
        () => createCategory(db, { name: "CAFÉ", direction: "debit" }),
        /already exists/
      );
      const snacks = createCategory(db, { name: "Snacks", direction: "debit" });
      assert.throws(
        () => updateCategory(db, snacks.id, { name: "café" }),
        /already exists/
      );

      // Same name is allowed across debit and credit directions.
      const creditCafe = createCategory(db, {
        name: "CAFÉ",
        direction: "credit",
        color: "#0891B2",
        icon: "coffee",
      });
      assert.equal(creditCafe.direction, "credit");
      assert.equal(getCategoryByName(db, "CAFÉ", "credit")?.id, creditCafe.id);
      assert.notEqual(
        getCategoryByName(db, "Other", "debit")?.id,
        getCategoryByName(db, "Other", "credit")?.id
      );

      // ON DELETE SET NULL on recipients.credit_category_id.
      const creditTx = recordTransaction(db, {
        amountMinor: 5000,
        direction: "credit",
        recipientDisplayName: "Bonus Sender",
        occurredAt: 1796369499000,
        categoryIdOverride: creditCafe.id,
      });
      assert.equal(creditTx.status, "created");
      if (creditTx.status !== "created") return;
      assignRecipientCategory(db, creditTx.recipient.id, creditCafe.id, "credit");
      assert.equal(deleteCategory(db, creditCafe.id), true);
      assert.equal(
        getRecipientByNormalizedName(db, "bonus sender")?.creditCategoryId,
        null
      );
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

      const beforeStats = getRecipientStatsSnapshot(db);
      assert.equal(beforeStats.pendingTransactionCount, 2);
      const pendingRecipients = beforeStats.uncategorizedRecipients;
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
      const afterLearnStats = getRecipientStatsSnapshot(db);
      assert.equal(afterLearnStats.pendingTransactionCount, 0);
      assert.equal(afterLearnStats.uncategorizedRecipients.length, 0);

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
      assert.ok(getSchemaVersion(db) >= 3);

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

  it("recomputes fingerprint, checks collisions, and updates recipient recency on update/delete", () => {
    const { db, close } = createTestDatabase();
    try {
      const older = recordTransaction(db, {
        amountMinor: 10000,
        direction: "debit",
        recipientDisplayName: "Swiggy",
        occurredAt: 1796300000000,
      });
      const newer = recordTransaction(db, {
        amountMinor: 20000,
        direction: "debit",
        recipientDisplayName: "Swiggy",
        occurredAt: 1796369482000,
      });
      assert.equal(older.status, "created");
      assert.equal(newer.status, "created");
      if (older.status !== "created" || newer.status !== "created") return;

      const oldFp = older.transaction.fingerprint;
      const updated = updateTransaction(db, older.transaction.id, {
        amountMinor: 15000,
        direction: "credit",
        occurredAt: 1796380000000,
      });
      assert.ok(updated);
      assert.notEqual(updated.fingerprint, oldFp);
      assert.equal(updated.fingerprint, "v1:1796380000|15000|credit|swiggy");
      assert.equal(findTransactionByFingerprint(db, oldFp), null);

      // Recipient last_seen_at must reflect the new max timestamp.
      assert.equal(
        getRecipientByNormalizedName(db, "swiggy")?.lastSeenAt,
        1796380000000
      );

      // Re-recording the old amount/timestamp is now allowed (no stale fingerprint lock).
      const recreated = recordTransaction(db, {
        amountMinor: 10000,
        direction: "debit",
        recipientDisplayName: "Swiggy",
        occurredAt: 1796300000000,
      });
      assert.equal(recreated.status, "created");
      if (recreated.status !== "created") return;

      // Editing a transaction so its fingerprint matches another existing row must fail.
      assert.throws(
        () =>
          updateTransaction(db, recreated.transaction.id, {
            amountMinor: 20000,
            occurredAt: 1796369482000,
          }),
        /already exists/
      );

      // Deleting the newest transaction rolls recipient last_seen_at back to next newest.
      assert.equal(deleteTransaction(db, updated.id), true);
      assert.equal(
        getRecipientByNormalizedName(db, "swiggy")?.lastSeenAt,
        1796369482000
      );

      // Deleting all transactions for an unlearned recipient prunes the orphan recipient.
      const typo = recordTransaction(db, {
        amountMinor: 500,
        direction: "debit",
        recipientDisplayName: "Typo Merchant",
        occurredAt: 1796350000000,
      });
      assert.equal(typo.status, "created");
      if (typo.status !== "created") return;
      assert.equal(deleteTransaction(db, typo.transaction.id), true);
      assert.equal(getRecipientByNormalizedName(db, "typo merchant"), null);

      // Learned 0-transaction recipients remain preserved after deleting their transactions.
      const food = getCategoryByName(db, "Food & Dining", "debit");
      assert.ok(food);
      assignRecipientCategory(db, newer.recipient.id, food.id, "debit");
      assert.equal(deleteTransaction(db, newer.transaction.id), true);
      assert.equal(deleteTransaction(db, recreated.transaction.id), true);
      assert.equal(getRecipientByNormalizedName(db, "swiggy")?.categoryId, food.id);

      // 0-tx recipient with only creditCategoryId is also preserved.
      const salary = getCategoryByName(db, "Salary", "credit");
      assert.ok(salary);
      const employerTx = recordTransaction(db, {
        amountMinor: 100000,
        direction: "credit",
        recipientDisplayName: "Acme Corp",
        occurredAt: 1796390000000,
      });
      assert.equal(employerTx.status, "created");
      if (employerTx.status !== "created") return;
      assignRecipientCategory(db, employerTx.recipient.id, salary.id, "credit");
      assert.equal(deleteTransaction(db, employerTx.transaction.id), true);
      assert.equal(
        getRecipientByNormalizedName(db, "acme corp")?.creditCategoryId,
        salary.id
      );
    } finally {
      close();
    }
  });

  it("preserves newer recipient display names, preserves merchant prefixes, and aligns uncategorized queue", () => {
    const { db, close } = createTestDatabase();
    try {
      const food = getCategoryByName(db, "Food & Dining");
      assert.ok(food);

      const newer = upsertRecipient(db, {
        displayName: "K M Stores",
        seenAtMs: 1796400000000,
      });
      assert.equal(newer.displayName, "K M Stores");

      // Older transaction with differing whitespace/casing must not overwrite newer display name.
      const afterOlder = upsertRecipient(db, {
        displayName: "  k m   stores ",
        seenAtMs: 1796300000000,
      });
      assert.equal(afterOlder.displayName, "K M Stores");
      assert.equal(afterOlder.lastSeenAt, 1796400000000);

      // Leading direction words in merchant names are preserved intact.
      const prefixed = upsertRecipient(db, {
        displayName: "To Fresh Mart",
        seenAtMs: 1796350000000,
      });
      assert.equal(prefixed.displayName, "To Fresh Mart");
      assert.equal(prefixed.normalizedName, "to fresh mart");

      const fromMerchant = upsertRecipient(db, {
        displayName: "From Scratch Bakery",
        seenAtMs: 1796350000000,
      });
      assert.equal(fromMerchant.displayName, "From Scratch Bakery");
      assert.equal(fromMerchant.normalizedName, "from scratch bakery");

      // Explicit categoryIdOverride: null must NOT inherit learned category, and must appear in queue.
      assignRecipientCategory(db, newer.id, food.id);
      const explicitUncat = recordTransaction(db, {
        amountMinor: 3500,
        direction: "debit",
        recipientDisplayName: "K M Stores",
        occurredAt: 1796410000000,
        categoryIdOverride: null,
      });
      assert.equal(explicitUncat.status, "created");
      if (explicitUncat.status !== "created") return;
      assert.equal(explicitUncat.transaction.categoryId, null);
      const uncatSnap = getRecipientStatsSnapshot(db);
      assert.equal(uncatSnap.pendingTransactionCount, 1);
      assert.equal(uncatSnap.uncategorizedRecipients.length, 1);
      assert.equal(uncatSnap.uncategorizedRecipients[0].id, newer.id);
    } finally {
      close();
    }
  });

  it("validates timestamps/fingerprints and supports offset without limit", () => {
    const { db, close } = createTestDatabase();
    try {
      assert.throws(
        () =>
          recordTransaction(db, {
            amountMinor: 1000,
            direction: "debit",
            recipientDisplayName: "Bad Time",
            occurredAt: Number.NaN,
          }),
        /occurredAt/
      );
      assert.throws(
        () =>
          recordTransaction(db, {
            amountMinor: 1000,
            direction: "debit",
            recipientDisplayName: "Future Time",
            occurredAt: 1e20,
          }),
        /occurredAt/
      );
      assert.throws(
        () =>
          recordTransaction(db, {
            amountMinor: 1000,
            direction: "debit",
            recipientDisplayName: "Float Time",
            occurredAt: 1796369482000.5,
          }),
        /occurredAt/
      );
      assert.throws(
        () =>
          recordTransaction(db, {
            amountMinor: 1000,
            direction: "debit",
            recipientDisplayName: "Blank FP",
            occurredAt: 1796369482000,
            fingerprint: "   ",
          }),
        /fingerprint/
      );

      recordTransaction(db, {
        amountMinor: 1000,
        direction: "debit",
        recipientDisplayName: "First",
        occurredAt: 1796360000000,
      });
      recordTransaction(db, {
        amountMinor: 2000,
        direction: "debit",
        recipientDisplayName: "Second",
        occurredAt: 1796370000000,
      });

      const offsetRows = listTransactions(db, { offset: 1 });
      assert.equal(offsetRows.length, 1);
      assert.equal(offsetRows[0].recipientDisplayName, "First");
    } finally {
      close();
    }
  });
});

describe("settings repository", () => {
  it("reads missing keys as null and upserts arbitrary settings idempotently", () => {
    const { db, close } = createTestDatabase();
    try {
      assert.equal(getSetting(db, "custom_key"), null);

      setSetting(db, "custom_key", "first");
      assert.equal(getSetting(db, "custom_key"), "first");

      // Overwrite existing value cleanly
      setSetting(db, "custom_key", "second");
      assert.equal(getSetting(db, "custom_key"), "second");
    } finally {
      close();
    }
  });
});

describe("getRecipientStatsSnapshot", () => {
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
      const before = getRecipientStatsSnapshot(db).recipients;
      assert.equal(before.length, 2);
      assert.equal(before[0].displayName, "K M STORES");
      assert.equal(before[0].transactionCount, 1);
      assert.equal(before[0].categoryName, null);
      assert.equal(before[1].displayName, "Zomato");
      assert.equal(before[1].transactionCount, 2);

      assignRecipientCategory(db, before[1].id, food.id);
      const after = getRecipientStatsSnapshot(db).recipients;
      const zomato = after.find((r) => r.displayName === "Zomato");
      assert.equal(zomato?.categoryId, food.id);
      assert.equal(zomato?.categoryName, "Food & Dining");
      assert.ok(zomato?.categoryColor);
    } finally {
      close();
    }
  });
});

describe("self transfers repository", () => {
  it("records, updates, deduplicates, and deletes self transfers without affecting recipients or uncategorized counts", () => {
    const { db, close } = createTestDatabase();
    try {
      const occurredAt = 1796369482000;
      const first = recordTransfer(db, {
        amountMinor: 50000,
        fromAccount: "  HDFC   Bank ",
        toAccount: "GPay",
        occurredAt,
        description: "Top up UPI",
      });
      assert.equal(first.status, "created");
      assert.equal(first.transaction.direction, "transfer");
      assert.equal(first.transaction.recipientId, null);
      assert.equal(first.transaction.categoryId, null);
      assert.equal(first.transaction.account, "HDFC Bank");
      assert.equal(first.transaction.toAccount, "GPay");
      assert.equal(first.transaction.recipientDisplayName, "HDFC Bank → GPay");
      assert.equal(first.transaction.description, "Top up UPI");

      // Duplicate within same second & direction -> blocked.
      const dup = recordTransfer(db, {
        amountMinor: 50000,
        fromAccount: "hdfc bank",
        toAccount: "gpay",
        occurredAt: occurredAt + 500,
      });
      assert.equal(dup.status, "duplicate");
      assert.equal(dup.transaction.id, first.transaction.id);

      // Same source and destination rejected.
      assert.throws(
        () =>
          recordTransfer(db, {
            amountMinor: 1000,
            fromAccount: "GPay",
            toAccount: "  gpay ",
            occurredAt,
          }),
        /must be different/
      );

      // Excluded from uncategorized counts & recipient queues.
      const transferSnap = getRecipientStatsSnapshot(db);
      assert.equal(transferSnap.pendingTransactionCount, 0);
      assert.equal(listTransactions(db, { uncategorizedOnly: true }).length, 0);
      assert.equal(transferSnap.uncategorizedRecipients.length, 0);
      assert.equal(transferSnap.recipients.length, 0);

      // Second distinct transfer to test fingerprint collision on update.
      const second = recordTransfer(db, {
        amountMinor: 20000,
        fromAccount: "Cash",
        toAccount: "GPay",
        occurredAt: occurredAt + 60_000,
      });
      assert.equal(second.status, "created");

      // Collision rejected when updating second to match first.
      assert.throws(
        () =>
          updateTransaction(db, second.transaction.id, {
            amountMinor: 50000,
            account: "HDFC Bank",
            toAccount: "GPay",
            occurredAt,
          }),
        /already exists/
      );

      // Valid update modifies accounts, amount, and description cleanly.
      const updated = updateTransaction(db, first.transaction.id, {
        amountMinor: 75000,
        account: "SBI",
        toAccount: "Cash",
        description: "ATM withdrawal",
      });
      assert.ok(updated);
      assert.equal(updated.amountMinor, 75000);
      assert.equal(updated.account, "SBI");
      assert.equal(updated.toAccount, "Cash");
      assert.equal(updated.recipientDisplayName, "SBI → Cash");
      assert.equal(updated.description, "ATM withdrawal");

      // Delete transfer without touching recipients.
      assert.equal(deleteTransaction(db, first.transaction.id), true);
      assert.equal(listTransactions(db).length, 1);
      assert.equal(getRecipientStatsSnapshot(db).recipients.length, 0);
    } finally {
      close();
    }
  });

  it("keeps fingerprint, recipients.normalized_name, dedup, and rule lookup consistent for prefixed merchants", () => {
    const { db, close } = createTestDatabase();
    try {
      const food = getCategoryByName(db, "Food & Dining");
      assert.ok(food);

      const occurredAt = 1796369482000;
      const first = recordTransaction(db, {
        amountMinor: 1000,
        direction: "debit",
        recipientDisplayName: "From Scratch Bakery",
        occurredAt,
      });
      assert.equal(first.status, "created");
      if (first.status !== "created") return;

      assert.equal(first.recipient.displayName, "From Scratch Bakery");
      assert.equal(first.recipient.normalizedName, "from scratch bakery");
      assert.equal(
        first.transaction.fingerprint,
        "v1:1796369482|1000|debit|from scratch bakery"
      );

      // Distinct merchant "Scratch Bakery" stays separate and does not collide.
      const other = recordTransaction(db, {
        amountMinor: 1000,
        direction: "debit",
        recipientDisplayName: "Scratch Bakery",
        occurredAt,
      });
      assert.equal(other.status, "created");
      if (other.status !== "created") return;
      assert.notEqual(other.recipient.id, first.recipient.id);
      assert.equal(other.recipient.normalizedName, "scratch bakery");

      // Re-recording with stored displayName must deduplicate cleanly.
      const dup = recordTransaction(db, {
        amountMinor: 1000,
        direction: "debit",
        recipientDisplayName: first.recipient.displayName,
        occurredAt,
      });
      assert.equal(dup.status, "duplicate");
      assert.equal(listTransactions(db).length, 2);

      // Learning a category resolves cleanly without leaking to "Scratch Bakery".
      learnRecipientCategory(db, {
        recipientId: first.recipient.id,
        categoryId: food.id,
        direction: "debit",
      });
      assert.equal(
        getRecipientByNormalizedName(db, normalizeRecipientName("  from   scratch bakery "))?.categoryId ?? null,
        food.id
      );
      assert.equal(
        getRecipientByNormalizedName(db, normalizeRecipientName("From Scratch Bakery"))?.categoryId ?? null,
        food.id
      );
      assert.equal(
        getRecipientByNormalizedName(db, normalizeRecipientName("Scratch Bakery"))?.categoryId ?? null,
        null
      );

      // Updating amount keeps the same normalized recipient in the fingerprint.
      const updated = updateTransaction(db, first.transaction.id, {
        amountMinor: 2500,
      });
      assert.ok(updated);
      assert.equal(
        updated.fingerprint,
        "v1:1796369482|2500|debit|from scratch bakery"
      );
    } finally {
      close();
    }
  });

  it("prunes 0-transaction unlearned recipients on rule forget, category delete, and category direction change", () => {
    const { db, close } = createTestDatabase();
    try {
      const food = getCategoryByName(db, "Food & Dining", "debit");
      const salary = getCategoryByName(db, "Salary", "credit");
      assert.ok(food && salary);

      // 1) Forgetting the sole rule on a 0-tx recipient prunes it cleanly.
      const tx1 = recordTransaction(db, {
        amountMinor: 500,
        direction: "debit",
        recipientDisplayName: "Typo Shop",
        occurredAt: 1796350000000,
      });
      assert.equal(tx1.status, "created");
      if (tx1.status !== "created") return;
      assignRecipientCategory(db, tx1.recipient.id, food.id, "debit");
      assert.equal(deleteTransaction(db, tx1.transaction.id), true);
      assert.ok(getRecipientByNormalizedName(db, "typo shop"));

      const forgotten = assignRecipientCategory(
        db,
        tx1.recipient.id,
        null,
        "debit"
      );
      assert.ok(forgotten.recipient);
      assert.equal(forgotten.recipient.displayName, "Typo Shop");
      assert.equal(forgotten.recipient.categoryId, null);
      assert.equal(getRecipientByNormalizedName(db, "typo shop"), null);

      // 2) Dual-rule 0-tx recipient stays until both debit and credit rules are cleared.
      const dualTx = recordTransaction(db, {
        amountMinor: 1200,
        direction: "debit",
        recipientDisplayName: "Dual Broker",
        occurredAt: 1796351000000,
      });
      assert.equal(dualTx.status, "created");
      if (dualTx.status !== "created") return;
      assignRecipientCategory(db, dualTx.recipient.id, food.id, "debit");
      assignRecipientCategory(db, dualTx.recipient.id, salary.id, "credit");
      assert.equal(deleteTransaction(db, dualTx.transaction.id), true);

      const afterDebitForget = assignRecipientCategory(
        db,
        dualTx.recipient.id,
        null,
        "debit"
      );
      assert.equal(afterDebitForget.recipient?.creditCategoryId, salary.id);
      assert.ok(getRecipientByNormalizedName(db, "dual broker"));

      const afterCreditForget = assignRecipientCategory(
        db,
        dualTx.recipient.id,
        null,
        "credit"
      );
      assert.equal(afterCreditForget.recipient?.displayName, "Dual Broker");
      assert.equal(getRecipientByNormalizedName(db, "dual broker"), null);

      // 3) Deleting a category prunes 0-tx recipients that lost their only rule,
      // while preserving recipients with transactions or another direction rule.
      const tempCat = createCategory(db, {
        name: "Temp Cat",
        direction: "debit",
        color: "#0EA5E9",
        icon: "tag",
      });
      const zeroTxOnly = recordTransaction(db, {
        amountMinor: 900,
        direction: "debit",
        recipientDisplayName: "Ghost Vendor",
        occurredAt: 1796352000000,
      });
      const activeVendor = recordTransaction(db, {
        amountMinor: 1500,
        direction: "debit",
        recipientDisplayName: "Active Vendor",
        occurredAt: 1796353000000,
      });
      const dualVendor = recordTransaction(db, {
        amountMinor: 2000,
        direction: "debit",
        recipientDisplayName: "Dual Vendor",
        occurredAt: 1796354000000,
      });
      assert.equal(zeroTxOnly.status, "created");
      assert.equal(activeVendor.status, "created");
      assert.equal(dualVendor.status, "created");
      if (
        zeroTxOnly.status !== "created" ||
        activeVendor.status !== "created" ||
        dualVendor.status !== "created"
      ) {
        return;
      }

      assignRecipientCategory(db, zeroTxOnly.recipient.id, tempCat.id, "debit");
      assignRecipientCategory(db, activeVendor.recipient.id, tempCat.id, "debit");
      assignRecipientCategory(db, dualVendor.recipient.id, tempCat.id, "debit");
      assignRecipientCategory(db, dualVendor.recipient.id, salary.id, "credit");

      assert.equal(deleteTransaction(db, zeroTxOnly.transaction.id), true);
      assert.equal(deleteTransaction(db, dualVendor.transaction.id), true);

      assert.equal(deleteCategory(db, tempCat.id), true);
      assert.equal(getRecipientByNormalizedName(db, "ghost vendor"), null);
      assert.ok(getRecipientByNormalizedName(db, "active vendor"));
      assert.equal(
        getRecipientByNormalizedName(db, "dual vendor")?.creditCategoryId,
        salary.id
      );

      // 4) Changing a category's direction prunes 0-tx recipients whose sole rule was cleared.
      const dirCat = createCategory(db, {
        name: "Flip Cat",
        direction: "debit",
        color: "#22C55E",
        icon: "tag",
      });
      const flipGhost = recordTransaction(db, {
        amountMinor: 700,
        direction: "debit",
        recipientDisplayName: "Flip Ghost",
        occurredAt: 1796355000000,
      });
      assert.equal(flipGhost.status, "created");
      if (flipGhost.status !== "created") return;
      assignRecipientCategory(db, flipGhost.recipient.id, dirCat.id, "debit");
      assert.equal(deleteTransaction(db, flipGhost.transaction.id), true);

      const flippedCat = updateCategory(db, dirCat.id, { direction: "credit" });
      assert.equal(flippedCat?.direction, "credit");
      assert.equal(getRecipientByNormalizedName(db, "flip ghost"), null);
      assert.ok(getRecipientByNormalizedName(db, "active vendor"));
    } finally {
      close();
    }
  });

  it("enforces category direction invariants in recordTransaction and updateTransaction", () => {
    const { db, close } = createTestDatabase();
    try {
      const foodDebit = getCategoryByName(db, "Food & Dining", "debit");
      const salaryCredit = getCategoryByName(db, "Salary", "credit");
      assert.ok(foodDebit);
      assert.ok(salaryCredit);

      assert.throws(
        () =>
          recordTransaction(db, {
            amountMinor: 1000,
            direction: "credit",
            recipientDisplayName: "Acme Corp",
            occurredAt: 1796369482000,
            categoryIdOverride: foodDebit.id,
          }),
        /is for debit transactions, not credit/
      );

      assert.throws(
        () =>
          recordTransaction(db, {
            amountMinor: 1000,
            direction: "debit",
            recipientDisplayName: "Acme Corp",
            occurredAt: 1796369482000,
            categoryIdOverride: salaryCredit.id,
          }),
        /is for credit transactions, not debit/
      );

      assert.throws(
        () =>
          recordTransaction(db, {
            amountMinor: 1000,
            direction: "debit",
            recipientDisplayName: "Acme Corp",
            occurredAt: 1796369482000,
            categoryIdOverride: 999999,
          }),
        /Category 999999 not found/
      );

      const created = recordTransaction(db, {
        amountMinor: 1000,
        direction: "debit",
        recipientDisplayName: "Cafe Mocha",
        occurredAt: 1796369482000,
        categoryIdOverride: foodDebit.id,
      });
      assert.equal(created.status, "created");
      if (created.status !== "created") return;

      assert.throws(
        () =>
          updateTransaction(db, created.transaction.id, {
            categoryId: salaryCredit.id,
          }),
        /is for credit transactions, not debit/
      );

      assert.throws(
        () =>
          updateTransaction(db, created.transaction.id, {
            categoryId: 999999,
          }),
        /Category 999999 not found/
      );

      // Flipping direction without patch.categoryId clears incompatible category.
      const flippedToCredit = updateTransaction(db, created.transaction.id, {
        direction: "credit",
      });
      assert.ok(flippedToCredit);
      assert.equal(flippedToCredit.direction, "credit");
      assert.equal(flippedToCredit.categoryId, null);

      // Assigning credit category and flipping back clears credit category too.
      const withSalary = updateTransaction(db, created.transaction.id, {
        categoryId: salaryCredit.id,
      });
      assert.ok(withSalary);
      assert.equal(withSalary.categoryId, salaryCredit.id);

      const flippedToDebitWithOverride = updateTransaction(
        db,
        created.transaction.id,
        {
          direction: "debit",
          categoryId: foodDebit.id,
        }
      );
      assert.ok(flippedToDebitWithOverride);
      assert.equal(flippedToDebitWithOverride.direction, "debit");
      assert.equal(flippedToDebitWithOverride.categoryId, foodDebit.id);

      const flippedBackToCredit = updateTransaction(db, created.transaction.id, {
        direction: "credit",
      });
      assert.ok(flippedBackToCredit);
      assert.equal(flippedBackToCredit.direction, "credit");
      assert.equal(flippedBackToCredit.categoryId, null);
    } finally {
      close();
    }
  });
});
