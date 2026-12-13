import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { TRANSACTION_ACCOUNTS } from "@/data/db/types";
import {
  completeOnboarding,
  getOnboardingState,
  saveSelectedAccounts,
} from "@/data/repositories/settingsRepository";
import {
  ALL_ACCOUNT_PRESETS,
  addCustomAccount,
  getAccountIconKey,
  getAccountMeta,
  parseStoredAccounts,
  serializeStoredAccounts,
  toggleAccountSelection,
} from "@/features/onboarding/accountsCatalog";
import { stepFromPathname } from "@/features/onboarding/steps";
import { createTransactionStore } from "@/store/transactionStoreCore";
import { createTestDatabase } from "./sqliteTestHelper";

describe("onboarding steps", () => {
  it("resolves 0-based step indices from pathnames cleanly", () => {
    assert.equal(stepFromPathname("/welcome"), 0);
    assert.equal(stepFromPathname("/(onboarding)/accounts"), 1);
    assert.equal(stepFromPathname("/finish/"), 2);
    assert.equal(stepFromPathname("/accounts?edit=1#top"), 1);
    assert.equal(stepFromPathname(""), 0);
    assert.equal(stepFromPathname("/unknown"), 0);
  });
});

describe("onboarding accounts catalog", () => {
  it("toggles preset and custom selections case-insensitively", () => {
    let selected = ["GPay"];
    selected = toggleAccountSelection(selected, "HDFC Bank");
    assert.deepEqual(selected, ["GPay", "HDFC Bank"]);

    selected = toggleAccountSelection(selected, "gpay");
    assert.deepEqual(selected, ["HDFC Bank"]);

    selected = toggleAccountSelection(selected, "  sbi ");
    assert.deepEqual(selected, ["HDFC Bank", "SBI"]);
  });

  it("validates, canonicalizes, and deduplicates custom accounts", () => {
    const empty = addCustomAccount(["GPay"], "   ");
    assert.equal(empty.addedLabel, null);
    assert.ok(empty.error);

    const tooLong = addCustomAccount(["GPay"], "A".repeat(33));
    assert.equal(tooLong.addedLabel, null);
    assert.ok(tooLong.error);

    const dupPreset = addCustomAccount(["GPay"], " gpay ");
    assert.equal(dupPreset.addedLabel, null);
    assert.match(dupPreset.error ?? "", /already selected/i);

    const canonicalPreset = addCustomAccount(["GPay"], "  phonepe ");
    assert.equal(canonicalPreset.error, null);
    assert.equal(canonicalPreset.addedLabel, "PhonePe");
    assert.deepEqual(canonicalPreset.selected, ["GPay", "PhonePe"]);

    const custom = addCustomAccount(canonicalPreset.selected, "  Amazon   Pay ");
    assert.equal(custom.error, null);
    assert.equal(custom.addedLabel, "Amazon Pay");
    assert.deepEqual(custom.selected, ["GPay", "PhonePe", "Amazon Pay"]);
  });

  it("serializes/parses stored accounts and computes account badges", () => {
    const raw = serializeStoredAccounts([" GPay ", "gpay", "", "SBI"]);
    assert.deepEqual(parseStoredAccounts(raw), ["GPay", "SBI"]);
    assert.deepEqual(parseStoredAccounts(null), []);
    assert.deepEqual(parseStoredAccounts("{bad json"), []);

    assert.deepEqual(getAccountMeta("GPay"), { badge: "G", isGpayTone: true });
    assert.deepEqual(getAccountMeta("hdfc bank"), {
      badge: "H",
      isGpayTone: false,
    });
    assert.deepEqual(getAccountMeta("Amazon Pay"), {
      badge: "A",
      isGpayTone: false,
    });
  });

  it("resolves icon keys for all presets, legacy Card, and custom accounts", () => {
    for (const preset of ALL_ACCOUNT_PRESETS) {
      assert.equal(getAccountIconKey(preset.label), preset.iconKey);
      assert.equal(
        getAccountIconKey(`  ${preset.label.toLowerCase()}  `),
        preset.iconKey
      );
    }
    assert.equal(getAccountIconKey("Card"), "debit-card");
    assert.equal(getAccountIconKey("card"), "debit-card");
    assert.equal(getAccountIconKey("Amazon Pay"), null);
    assert.equal(getAccountIconKey(""), null);
    assert.equal(getAccountIconKey("   "), null);
  });
});

describe("onboarding persistence and store lifecycle", () => {
  it("persists onboarding state in settingsRepository with safe defaults", () => {
    const { db, close } = createTestDatabase();
    try {
      assert.deepEqual(getOnboardingState(db), {
        onboardingCompleted: false,
        selectedAccounts: [],
      });

      const savedFallback = saveSelectedAccounts(db, []);
      assert.deepEqual(savedFallback, [...TRANSACTION_ACCOUNTS]);

      const completed = completeOnboarding(db, ["GPay", "SBI", "Amazon Pay"]);
      assert.deepEqual(completed, {
        onboardingCompleted: true,
        selectedAccounts: ["GPay", "SBI", "Amazon Pay"],
      });
      assert.deepEqual(getOnboardingState(db), completed);
    } finally {
      close();
    }
  });

  it("boots onboardingCompleted=false, completes onboarding, and supports in-memory replay", () => {
    const { db, close } = createTestDatabase();
    const makeStore = () =>
      createTransactionStore({
        getDatabase: () => db,
        exportBackupToFile: async () => ({
          fileName: "b.json",
          uri: "file:///b.json",
        }),
        notifyUncategorizedRecipients: async () => undefined,
        clearUncategorizedNotification: async () => undefined,
      });

    try {
      const store = makeStore();
      assert.equal(store.getState().onboardingCompleted, null);

      store.getState().bootstrap();
      assert.equal(store.getState().onboardingCompleted, false);
      assert.equal(store.getState().hasSavedAccounts, false);
      assert.deepEqual(store.getState().accounts, [...TRANSACTION_ACCOUNTS]);

      const ok = store
        .getState()
        .completeOnboarding(["GPay", "HDFC Bank", "Slice"]);
      assert.equal(ok, true);
      assert.equal(store.getState().onboardingCompleted, true);
      assert.equal(store.getState().hasSavedAccounts, true);
      assert.deepEqual(store.getState().accounts, [
        "GPay",
        "HDFC Bank",
        "Slice",
      ]);

      // Replay flips in-memory gate without wiping SQLite persistence.
      store.getState().reopenOnboarding();
      assert.equal(store.getState().onboardingCompleted, false);

      const relaunchedStore = makeStore();
      relaunchedStore.getState().bootstrap();
      assert.equal(relaunchedStore.getState().onboardingCompleted, true);
      assert.deepEqual(relaunchedStore.getState().accounts, [
        "GPay",
        "HDFC Bank",
        "Slice",
      ]);
    } finally {
      close();
    }
  });
});
