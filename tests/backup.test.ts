import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  createCategory,
  getCategoryByName,
  listCategories,
} from "@/data/repositories/categoryRepository";
import {
  getRecipientByNormalizedName,
  getRecipientStatsSnapshot,
} from "@/data/repositories/recipientRepository";
import {
  getSetting,
  setSetting,
} from "@/data/repositories/settingsRepository";
import {
  listTransactions,
  recordTransaction,
  recordTransfer,
} from "@/data/repositories/transactionRepository";
import {
  buildBackupFileName,
  parseAndValidateBackup,
  restoreBackupSnapshot,
  serializeBackup,
} from "@/features/backup/backupService";
import { learnRecipientCategory } from "@/features/categorization/categorizationService";
import { createTestDatabase } from "./sqliteTestHelper";

describe("offline JSON backup and restore", () => {
  it("builds a date-stamped backup filename", () => {
    const ts = new Date(2026, 11, 7, 10, 0, 0).getTime();
    assert.equal(buildBackupFileName(ts), "moneyme-backup-v1-2026-12-07.json");
  });

  it("exports, validates, and restores in merge mode without duplicating transactions", () => {
    const source = createTestDatabase();
    const target = createTestDatabase();

    try {
      const coffee = createCategory(source.db, {
        name: "Coffee",
        color: "#7C2D12",
      });
      const tx1 = recordTransaction(source.db, {
        amountMinor: 15000,
        direction: "debit",
        recipientDisplayName: "Blue Tokai",
        occurredAt: 1796369482000,
      });
      assert.equal(tx1.status, "created");
      if (tx1.status !== "created") return;

      learnRecipientCategory(source.db, {
        recipientId: tx1.recipient.id,
        categoryId: coffee.id,
      });

      const tx2 = recordTransaction(source.db, {
        amountMinor: 1000,
        direction: "debit",
        recipientDisplayName: "K M STORES",
        occurredAt: 1796373082000,
      });
      assert.equal(tx2.status, "created");

      const rawJson = serializeBackup(source.db, 1796374000000);
      const parsed = parseAndValidateBackup(rawJson);

      assert.equal(parsed.app, "MoneyMe");
      assert.equal(parsed.schemaVersion, 1);
      assert.equal(parsed.data.transactions.length, 2);

      // Seed target with one overlapping transaction + one unique local transaction.
      recordTransaction(target.db, {
        amountMinor: 1000,
        direction: "debit",
        recipientDisplayName: "K M STORES",
        occurredAt: 1796373082000,
      });
      recordTransaction(target.db, {
        amountMinor: 9900,
        direction: "debit",
        recipientDisplayName: "Local Only Shop",
        occurredAt: 1796380000000,
      });

      const mergeResult = restoreBackupSnapshot(target.db, parsed, {
        mode: "merge",
      });

      assert.equal(mergeResult.categoriesAdded, 1); // Coffee
      assert.equal(mergeResult.transactionsImported, 1); // Blue Tokai
      assert.equal(mergeResult.transactionsSkipped, 1); // K M STORES duplicate

      assert.equal(listTransactions(target.db).length, 3);
      assert.ok(getCategoryByName(target.db, "Coffee"));
      const learned = getRecipientStatsSnapshot(target.db).learnedRecipients;
      assert.equal(learned.length, 1);
      assert.equal(learned[0].displayName, "Blue Tokai");
      assert.equal(learned[0].categoryName, "Coffee");
    } finally {
      source.close();
      target.close();
    }
  });

  it("replaces all local data cleanly in replace mode", () => {
    const source = createTestDatabase();
    const target = createTestDatabase();

    try {
      const groceries = getCategoryByName(source.db, "Groceries");
      assert.ok(groceries);

      const tx = recordTransaction(source.db, {
        amountMinor: 2500,
        direction: "debit",
        recipientDisplayName: "K M STORES",
        occurredAt: 1796369482000,
        categoryIdOverride: groceries.id,
      });
      assert.equal(tx.status, "created");

      const backup = parseAndValidateBackup(serializeBackup(source.db));

      // Add extra local data on target that must be removed by replace mode.
      createCategory(target.db, { name: "Temporary Category" });
      recordTransaction(target.db, {
        amountMinor: 50000,
        direction: "debit",
        recipientDisplayName: "Should Be Replaced",
        occurredAt: 1796390000000,
      });

      const result = restoreBackupSnapshot(target.db, backup, {
        mode: "replace",
      });

      assert.equal(result.transactionsImported, 1);
      assert.equal(result.transactionsSkipped, 0);
      assert.equal(getCategoryByName(target.db, "Temporary Category"), null);
      assert.equal(
        listCategories(target.db).length,
        listCategories(source.db).length
      );
      const restoredTxs = listTransactions(target.db);
      assert.equal(restoredTxs.length, 1);
      assert.equal(restoredTxs[0].recipientDisplayName, "K M STORES");
      assert.equal(restoredTxs[0].categoryName, "Groceries");
    } finally {
      source.close();
      target.close();
    }
  });

  it("rejects malformed or non-MoneyMe backup files", () => {
    assert.throws(
      () => parseAndValidateBackup("not json"),
      /not valid JSON/
    );
    assert.throws(
      () => parseAndValidateBackup(JSON.stringify({ app: "OtherApp" })),
      /not a MoneyMe backup/
    );
    assert.throws(
      () =>
        parseAndValidateBackup(
          JSON.stringify({ app: "MoneyMe", schemaVersion: 99, data: {} })
        ),
      /Unsupported backup schema version/
    );
      assert.throws(
        () =>
          parseAndValidateBackup(
            JSON.stringify({
              app: "MoneyMe",
              schemaVersion: 1,
              data: {
                categories: [],
                recipients: [],
                transactions: [
                  {
                    amountMinor: -50,
                    direction: "debit",
                    recipientDisplayName: "Bad",
                    occurredAt: 1796369482000,
                    fingerprint: "fp1",
                  },
                ],
              },
            })
          ),
        /Invalid transaction amountMinor/
      );
  });

  it("round-trips account and description, imports legacy v1 without them, and preserves app_settings in replace mode", () => {
    const source = createTestDatabase();
    const target = createTestDatabase();
    try {
      recordTransaction(source.db, {
        amountMinor: 4200,
        direction: "debit",
        recipientDisplayName: "Metro",
        occurredAt: 1796369482000,
        account: "UPI Lite",
        description: "Morning commute",
        products: [
          { name: "Token", amount: "30" },
          { name: "Water", amount: "12" },
        ],
      });

      const roundTripped = parseAndValidateBackup(serializeBackup(source.db));
      assert.equal(roundTripped.data.transactions[0].account, "UPI Lite");
      assert.equal(
        roundTripped.data.transactions[0].description,
        "Morning commute"
      );
      assert.deepEqual(roundTripped.data.transactions[0].products, [
        { name: "Token", amount: "30" },
        { name: "Water", amount: "12" },
      ]);

      // Legacy v1 JSON without account/description/products
      const legacyJson = JSON.stringify({
        app: "MoneyMe",
        schemaVersion: 1,
        exportedAt: "2026-12-01T00:00:00.000Z",
        data: {
          categories: [],
          recipients: [],
          transactions: [
            {
              amountMinor: 1000,
              currency: "INR",
              direction: "debit",
              recipientNormalizedName: "legacy shop",
              recipientDisplayName: "Legacy Shop",
              categoryName: null,
              occurredAt: 1796369482000,
              fingerprint: "v1:1796369482|1000|debit|legacy shop",
              rawShareTitle: null,
              source: "manual",
              createdAt: 1796369482000,
            },
          ],
        },
      });
      const legacyParsed = parseAndValidateBackup(legacyJson);
      assert.equal(legacyParsed.data.transactions[0].account, "GPay");
      assert.equal(legacyParsed.data.transactions[0].description, null);
      assert.deepEqual(legacyParsed.data.transactions[0].products, []);

      setSetting(target.db, "custom_flag", "enabled");

      restoreBackupSnapshot(target.db, roundTripped, { mode: "replace" });
      const restoredTxs = listTransactions(target.db);
      assert.equal(restoredTxs.length, 1);
      assert.equal(restoredTxs[0].account, "UPI Lite");
      assert.equal(restoredTxs[0].description, "Morning commute");
      assert.deepEqual(restoredTxs[0].products, [
        { name: "Token", amount: "30" },
        { name: "Water", amount: "12" },
      ]);

      assert.equal(getSetting(target.db, "custom_flag"), "enabled");
    } finally {
      source.close();
      target.close();
    }
  });

  it("rejects out-of-range/float timestamps and invalid fields during backup validation", () => {
    const wrapTx = (txOverride: Record<string, unknown>) =>
      JSON.stringify({
        app: "MoneyMe",
        schemaVersion: 1,
        data: {
          categories: [],
          recipients: [],
          transactions: [
            {
              amountMinor: 1000,
              direction: "debit",
              recipientDisplayName: "Shop",
              occurredAt: 1796369482000,
              fingerprint: "fp1",
              ...txOverride,
            },
          ],
        },
      });

    assert.throws(
      () => parseAndValidateBackup(wrapTx({ occurredAt: 1e20 })),
      /Invalid transaction occurredAt/
    );
    assert.throws(
      () => parseAndValidateBackup(wrapTx({ occurredAt: 1796369482000.5 })),
      /Invalid transaction occurredAt/
    );
    assert.throws(
      () => parseAndValidateBackup(wrapTx({ createdAt: -1 })),
      /Invalid transaction createdAt/
    );
    assert.throws(
      () => parseAndValidateBackup(wrapTx({ direction: "other" })),
      /Invalid transaction direction/
    );
    assert.throws(
      () => parseAndValidateBackup(wrapTx({ fingerprint: "  " })),
      /Invalid transaction fingerprint/
    );
  });

  it("backfills local uncategorized transactions, preserves newer display names, normalizes whitespace, and deduplicates Unicode categories on restore", () => {
    const { db, close } = createTestDatabase();
    try {
      createCategory(db, { name: "Café", color: "#9333EA" });
      recordTransaction(db, {
        amountMinor: 2500,
        direction: "debit",
        recipientDisplayName: "K M Stores",
        occurredAt: 1796400000000,
      });

      const backup = parseAndValidateBackup(
        JSON.stringify({
          app: "MoneyMe",
          schemaVersion: 1,
          exportedAt: "2026-12-01T00:00:00.000Z",
          data: {
            categories: [
              {
                name: "CAFÉ",
                color: "",
                icon: "",
                isDefault: false,
                createdAt: 1796300000000,
              },
            ],
            recipients: [
              {
                normalizedName: "k  m  stores",
                displayName: "To K  M  STORES",
                categoryName: "CAFÉ",
                lastSeenAt: 1796300000000,
              },
              {
                normalizedName: "k m stores",
                displayName: "K M STORES DUP",
                categoryName: null,
                lastSeenAt: 1796300000000,
              },
            ],
            transactions: [
              {
                amountMinor: 1200,
                currency: "inr",
                direction: "debit",
                recipientNormalizedName: "To  k  m  stores",
                recipientDisplayName: "Paid to k m stores",
                categoryName: "CAFÉ",
                occurredAt: 1796300000000,
                fingerprint: "v1:1796300000|1200|debit|k m stores",
                rawShareTitle: null,
                source: "manual",
                createdAt: 1796300000000,
              },
              {
                amountMinor: 1200,
                currency: "INR",
                direction: "debit",
                recipientNormalizedName: "k m stores",
                recipientDisplayName: "K M Stores",
                categoryName: "CAFÉ",
                occurredAt: 1796300000000,
                fingerprint: "v1:1796300000|1200|debit|k m stores",
                rawShareTitle: null,
                source: "manual",
                createdAt: 1796300000000,
              },
            ],
          },
        })
      );

      const res = restoreBackupSnapshot(db, backup, { mode: "merge" });
      assert.equal(res.categoriesAdded, 0); // Unicode "CAFÉ" matched local "Café"
      assert.equal(res.recipientsUpserted, 1); // Duplicate normalized recipient counted once
      assert.equal(res.transactionsImported, 1);
      assert.equal(res.transactionsSkipped, 1); // Duplicate fp within backup skipped

      // Local uncategorized tx was backfilled when recipient learned "Café" from backup.
      const snap = getRecipientStatsSnapshot(db);
      assert.equal(snap.pendingTransactionCount, 0);
      assert.equal(snap.uncategorizedRecipients.length, 0);

      // Newer local display name and timestamp were preserved over older backup.
      const rec = getRecipientByNormalizedName(db, "k m stores");
      assert.equal(rec?.displayName, "K M Stores");
      assert.equal(rec?.lastSeenAt, 1796400000000);
      assert.ok(rec?.categoryId !== null);

      // In replace mode, duplicate recipient entries in same backup do not wipe learned category.
      const replaceTarget = createTestDatabase();
      try {
        const repRes = restoreBackupSnapshot(replaceTarget.db, backup, {
          mode: "replace",
        });
        assert.equal(repRes.recipientsUpserted, 1);
        const repRec = getRecipientByNormalizedName(
          replaceTarget.db,
          "k m stores"
        );
        assert.ok(repRec?.categoryId !== null);
        // Empty color "" in backup fell back to default non-empty "#64748B".
        const cafeCat = getCategoryByName(replaceTarget.db, "CAFÉ");
      assert.equal(cafeCat?.color, "#64748B");
      } finally {
        replaceTarget.close();
      }
    } finally {
      close();
    }
  });

  it("sanitizes invalid color and icon formats to defaults while preserving valid ones", () => {
    const { db, close } = createTestDatabase();
    try {
      const backup = parseAndValidateBackup(
        JSON.stringify({
          app: "MoneyMe",
          schemaVersion: 1,
          exportedAt: "2026-12-01T00:00:00.000Z",
          data: {
            categories: [
              {
                name: "MaliciousColor",
                color: "not-a-color",
                icon: "<script>alert(1)</script>",
                createdAt: 1796300000000,
              },
              {
                name: "LongIcon",
                color: "rgb(1,2,3)",
                icon: "x".repeat(60),
                createdAt: 1796300000000,
              },
              {
                name: "ValidHex",
                color: "#abc",
                icon: "shopping-basket",
                createdAt: 1796300000000,
              },
            ],
            recipients: [],
            transactions: [],
          },
        })
      );

      assert.equal(backup.data.categories[0].color, null);
      assert.equal(backup.data.categories[0].icon, null);
      assert.equal(backup.data.categories[1].color, null);
      assert.equal(backup.data.categories[1].icon, null);
      assert.equal(backup.data.categories[2].color, "#abc");
      assert.equal(backup.data.categories[2].icon, "shopping-basket");

      restoreBackupSnapshot(db, backup, { mode: "replace" });
      const mal = getCategoryByName(db, "MaliciousColor");
      const valid = getCategoryByName(db, "ValidHex");
      assert.equal(mal?.color, "#64748B");
      assert.equal(mal?.icon, "tag");
      assert.equal(valid?.color, "#abc");
      assert.equal(valid?.icon, "shopping-basket");
    } finally {
      close();
    }
  });

  it("round-trips category direction and per-direction recipient rules across replace and merge", () => {
    const source = createTestDatabase();
    const replaceTarget = createTestDatabase();
    const mergeTarget = createTestDatabase();

    try {
      const transfers = getCategoryByName(source.db, "Transfers", "debit");
      const dividend = getCategoryByName(source.db, "Dividend", "credit");
      assert.ok(transfers && dividend);

      const stipend = createCategory(source.db, {
        name: "Stipend",
        direction: "credit",
        color: "#0891B2",
        icon: "wallet",
      });
      const bonusDebit = createCategory(source.db, {
        name: "Bonus",
        direction: "debit",
        color: "#EA580C",
        icon: "gift",
      });
      const bonusCredit = createCategory(source.db, {
        name: "Bonus",
        direction: "credit",
        color: "#16A34A",
        icon: "gift",
      });
      assert.notEqual(bonusDebit.id, bonusCredit.id);

      const debitTx = recordTransaction(source.db, {
        amountMinor: 50000,
        direction: "debit",
        recipientDisplayName: "Zerodha",
        occurredAt: 1796369482000,
      });
      const creditTx = recordTransaction(source.db, {
        amountMinor: 12000,
        direction: "credit",
        recipientDisplayName: "Zerodha",
        occurredAt: 1796369582000,
      });
      assert.equal(debitTx.status, "created");
      assert.equal(creditTx.status, "created");
      if (debitTx.status !== "created" || creditTx.status !== "created") return;

      learnRecipientCategory(source.db, {
        recipientId: debitTx.recipient.id,
        categoryId: transfers.id,
        direction: "debit",
      });
      learnRecipientCategory(source.db, {
        recipientId: creditTx.recipient.id,
        categoryId: dividend.id,
        direction: "credit",
      });

      const backup = parseAndValidateBackup(serializeBackup(source.db));
      const stipendEntry = backup.data.categories.find(
        (c) => c.name === "Stipend"
      );
      assert.equal(stipendEntry?.direction, "credit");
      const bonusEntries = backup.data.categories.filter(
        (c) => c.name === "Bonus"
      );
      assert.equal(bonusEntries.length, 2);
      const zerodhaRec = backup.data.recipients.find(
        (r) => r.normalizedName === "zerodha"
      );
      assert.equal(zerodhaRec?.categoryName, "Transfers");
      assert.equal(zerodhaRec?.creditCategoryName, "Dividend");

      // Replace restores all categories with their directions and both recipient rules.
      restoreBackupSnapshot(replaceTarget.db, backup, { mode: "replace" });
      assert.equal(
        getCategoryByName(replaceTarget.db, "Stipend", "credit")?.id !== undefined,
        true
      );
      assert.equal(
        getCategoryByName(replaceTarget.db, "Stipend", "debit"),
        null
      );
      const restoredDebitBonus = getCategoryByName(
        replaceTarget.db,
        "Bonus",
        "debit"
      );
      const restoredCreditBonus = getCategoryByName(
        replaceTarget.db,
        "Bonus",
        "credit"
      );
      assert.ok(restoredDebitBonus && restoredCreditBonus);
      assert.notEqual(restoredDebitBonus.id, restoredCreditBonus.id);

      const restoredZerodha = getRecipientByNormalizedName(
        replaceTarget.db,
        "zerodha"
      );
      assert.equal(
        restoredZerodha?.categoryId,
        getCategoryByName(replaceTarget.db, "Transfers", "debit")?.id
      );
      assert.equal(
        restoredZerodha?.creditCategoryId,
        getCategoryByName(replaceTarget.db, "Dividend", "credit")?.id
      );

      // Merge mode backfills local uncategorized credit tx without touching local debit rule or debit uncategorized tx.
      const localOtherDebit = getCategoryByName(mergeTarget.db, "Other", "debit");
      assert.ok(localOtherDebit);
      const localCredit = recordTransaction(mergeTarget.db, {
        amountMinor: 9000,
        direction: "credit",
        recipientDisplayName: "Zerodha",
        occurredAt: 1796400000000,
      });
      const localDebit = recordTransaction(mergeTarget.db, {
        amountMinor: 8000,
        direction: "debit",
        recipientDisplayName: "Zerodha",
        occurredAt: 1796400100000,
      });
      assert.equal(localCredit.status, "created");
      assert.equal(localDebit.status, "created");
      if (localCredit.status !== "created" || localDebit.status !== "created") {
        return;
      }

      // Give mergeTarget an existing debit rule so we verify merge preserves it while learning credit rule.
      learnRecipientCategory(mergeTarget.db, {
        recipientId: localDebit.recipient.id,
        categoryId: localOtherDebit.id,
        direction: "debit",
      });
      // Also create a second uncategorized debit tx on mergeTarget after clearing debit rule?
      // Better: verify credit-only backfill separately on another recipient with only credit learned in backup!
      const creditOnlyBackup = parseAndValidateBackup(
        JSON.stringify({
          app: "MoneyMe",
          schemaVersion: 1,
          exportedAt: "2026-12-01T00:00:00.000Z",
          data: {
            categories: [
              {
                name: "Stipend",
                direction: "credit",
                color: "#0891B2",
                icon: "wallet",
                isDefault: false,
                createdAt: stipend.createdAt,
              },
            ],
            recipients: [
              {
                normalizedName: "university lab",
                displayName: "University Lab",
                categoryName: null,
                creditCategoryName: "Stipend",
                lastSeenAt: 1796300000000,
              },
            ],
            transactions: [],
          },
        })
      );
      recordTransaction(mergeTarget.db, {
        amountMinor: 5000,
        direction: "debit",
        recipientDisplayName: "University Lab",
        occurredAt: 1796410000000,
      });
      recordTransaction(mergeTarget.db, {
        amountMinor: 30000,
        direction: "credit",
        recipientDisplayName: "University Lab",
        occurredAt: 1796410100000,
      });

      restoreBackupSnapshot(mergeTarget.db, creditOnlyBackup, { mode: "merge" });
      restoreBackupSnapshot(mergeTarget.db, backup, { mode: "merge" });

      const mergeZerodha = getRecipientByNormalizedName(
        mergeTarget.db,
        "zerodha"
      );
      assert.equal(mergeZerodha?.categoryId, localOtherDebit.id);
      assert.equal(
        mergeZerodha?.creditCategoryId,
        getCategoryByName(mergeTarget.db, "Dividend", "credit")?.id
      );

      const labTxs = listTransactions(mergeTarget.db).filter(
        (t) => t.recipientNormalizedName === "university lab"
      );
      const labCredit = labTxs.find((t) => t.direction === "credit");
      const labDebit = labTxs.find((t) => t.direction === "debit");
      assert.equal(labCredit?.categoryName, "Stipend");
      assert.equal(labDebit?.categoryId, null);

      // Legacy v1 JSON without direction/creditCategoryName defaults cleanly.
      const legacy = parseAndValidateBackup(
        JSON.stringify({
          app: "MoneyMe",
          schemaVersion: 1,
          data: {
            categories: [
              { name: "LegacyCat", color: "#64748B", icon: "tag", isDefault: false },
            ],
            recipients: [
              {
                normalizedName: "legacy",
                displayName: "Legacy",
                categoryName: "LegacyCat",
              },
            ],
            transactions: [],
          },
        })
      );
      assert.equal(legacy.data.categories[0].direction, "debit");
      assert.equal(legacy.data.recipients[0].creditCategoryName, null);

      // Invalid category direction must be rejected.
      assert.throws(
        () =>
          parseAndValidateBackup(
            JSON.stringify({
              app: "MoneyMe",
              schemaVersion: 1,
              data: {
                categories: [{ name: "Bad", direction: "invalid" }],
                recipients: [],
                transactions: [],
              },
            })
          ),
        /Invalid category direction/
      );

      // Self transfers round-trip cleanly across replace & merge without creating recipients.
      const transferRes = recordTransfer(source.db, {
        amountMinor: 150000,
        fromAccount: "HDFC Bank",
        toAccount: "GPay",
        occurredAt: 1796420000000,
        description: "Monthly wallet top-up",
      });
      assert.equal(transferRes.status, "created");

      const transferBackup = parseAndValidateBackup(serializeBackup(source.db));
      const exportedTransfer = transferBackup.data.transactions.find(
        (t) => t.direction === "transfer"
      );
      assert.ok(exportedTransfer);
      assert.equal(exportedTransfer.account, "HDFC Bank");
      assert.equal(exportedTransfer.toAccount, "GPay");

      const replaceTransfers = restoreBackupSnapshot(
        replaceTarget.db,
        transferBackup,
        { mode: "replace" }
      );
      assert.ok(replaceTransfers.transactionsImported >= 1);
      const restoredTransfer = listTransactions(replaceTarget.db).find(
        (t) => t.direction === "transfer"
      );
      assert.ok(restoredTransfer);
      assert.equal(restoredTransfer.recipientId, null);
      assert.equal(restoredTransfer.categoryId, null);
      assert.equal(restoredTransfer.account, "HDFC Bank");
      assert.equal(restoredTransfer.toAccount, "GPay");
      assert.equal(restoredTransfer.description, "Monthly wallet top-up");

      // Merge deduplicates identical transfers by fingerprint.
      const mergeDup = restoreBackupSnapshot(mergeTarget.db, transferBackup, {
        mode: "merge",
      });
      const mergeSecond = restoreBackupSnapshot(mergeTarget.db, transferBackup, {
        mode: "merge",
      });
      assert.ok(mergeDup.transactionsImported >= 1);
      assert.equal(mergeSecond.transactionsSkipped, transferBackup.data.transactions.length);

      // Invalid transfer backup missing/matching toAccount or missing/blank account must be rejected.
      assert.throws(
        () =>
          parseAndValidateBackup(
            JSON.stringify({
              app: "MoneyMe",
              schemaVersion: 1,
              data: {
                categories: [],
                recipients: [],
                transactions: [
                  {
                    amountMinor: 5000,
                    direction: "transfer",
                    account: "GPay",
                    toAccount: "gpay",
                    occurredAt: 1796420000000,
                    fingerprint: "v1:1796420000|5000|transfer|gpay->gpay",
                  },
                ],
              },
            })
          ),
        /must be different/
      );

      for (const badTransfer of [
        {
          amountMinor: 5000,
          direction: "transfer",
          account: "",
          toAccount: "HDFC Bank",
          occurredAt: 1796420000000,
          fingerprint: "v1:1796420000|5000|transfer|->hdfc bank",
        },
        {
          amountMinor: 5000,
          direction: "transfer",
          account: "   ",
          toAccount: "GPay",
          occurredAt: 1796420001000,
          fingerprint: "v1:1796420001|5000|transfer|->gpay",
        },
        {
          amountMinor: 5000,
          direction: "transfer",
          toAccount: "HDFC Bank",
          occurredAt: 1796420002000,
          fingerprint: "v1:1796420002|5000|transfer|->hdfc bank",
        },
      ]) {
        assert.throws(
          () =>
            parseAndValidateBackup(
              JSON.stringify({
                app: "MoneyMe",
                schemaVersion: 1,
                data: {
                  categories: [],
                  recipients: [],
                  transactions: [badTransfer],
                },
              })
            ),
          /Invalid transfer account/
        );
      }
    } finally {
      source.close();
      replaceTarget.close();
      mergeTarget.close();
    }
  });

  it("round-trips transactions with leading-direction merchant names without truncation or duplication", () => {
    const source = createTestDatabase();
    const replaceTarget = createTestDatabase();
    const mergeTarget = createTestDatabase();

    try {
      const first = recordTransaction(source.db, {
        amountMinor: 1500,
        direction: "debit",
        recipientDisplayName: "From Scratch Bakery",
        occurredAt: 1796369482000,
      });
      const second = recordTransaction(source.db, {
        amountMinor: 2500,
        direction: "debit",
        recipientDisplayName: "To Go Coffee",
        occurredAt: 1796369582000,
      });
      assert.equal(first.status, "created");
      assert.equal(second.status, "created");
      if (first.status !== "created" || second.status !== "created") return;

      const json = serializeBackup(source.db);
      const parsed = parseAndValidateBackup(json);

      assert.equal(parsed.data.recipients.length, 2);
      assert.deepEqual(
        parsed.data.recipients.map((r) => [r.displayName, r.normalizedName]),
        [
          ["To Go Coffee", "to go coffee"],
          ["From Scratch Bakery", "from scratch bakery"],
        ]
      );
      assert.equal(parsed.data.transactions.length, 2);
      assert.equal(
        parsed.data.transactions[0].recipientDisplayName,
        "To Go Coffee"
      );
      assert.equal(
        parsed.data.transactions[1].recipientDisplayName,
        "From Scratch Bakery"
      );
      assert.equal(
        parsed.data.transactions[1].fingerprint,
        first.transaction.fingerprint
      );

      restoreBackupSnapshot(replaceTarget.db, parsed, { mode: "replace" });
      const replacedTxs = listTransactions(replaceTarget.db);
      assert.equal(replacedTxs.length, 2);
      assert.equal(replacedTxs[0].recipientDisplayName, "To Go Coffee");
      assert.equal(replacedTxs[1].recipientDisplayName, "From Scratch Bakery");
      assert.equal(
        replacedTxs[1].recipientNormalizedName,
        "from scratch bakery"
      );
      assert.equal(replacedTxs[1].fingerprint, first.transaction.fingerprint);

      const firstMerge = restoreBackupSnapshot(mergeTarget.db, parsed, {
        mode: "merge",
      });
      assert.equal(firstMerge.transactionsImported, 2);

      const secondMerge = restoreBackupSnapshot(mergeTarget.db, parsed, {
        mode: "merge",
      });
      assert.equal(secondMerge.transactionsImported, 0);
      assert.equal(secondMerge.transactionsSkipped, 2);
    } finally {
      source.close();
      replaceTarget.close();
      mergeTarget.close();
    }
  });
});
