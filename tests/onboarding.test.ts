import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

import { TRANSACTION_ACCOUNTS } from "@/data/db/types";
import {
  completeOnboarding,
  getOnboardingState,
  saveSelectedAccounts,
  saveUserName,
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
import {
  ONBOARDING_ROUTES,
  TOTAL_STEPS,
  stepFromPathname,
} from "@/features/onboarding/steps";
import {
  MAX_USER_NAME_LENGTH,
  formatHomeGreeting,
  getUserInitial,
  sanitizeUserName,
} from "@/features/onboarding/userName";
import { createTransactionStore } from "@/store/transactionStoreCore";
import { createTestDatabase } from "./sqliteTestHelper";

describe("onboarding steps", () => {
  it("resolves 0-based step indices from pathnames cleanly", () => {
    assert.equal(TOTAL_STEPS, 4);
    assert.equal(stepFromPathname("/welcome"), 0);
    assert.equal(stepFromPathname("/(onboarding)/setup-accounts"), 1);
    assert.equal(stepFromPathname("/name"), 2);
    assert.equal(stepFromPathname("/(onboarding)/name/"), 2);
    assert.equal(stepFromPathname("/finish/"), 3);
    assert.equal(stepFromPathname("/setup-accounts?edit=1#top"), 1);
    assert.equal(stepFromPathname("/accounts"), 0);
    assert.equal(stepFromPathname(""), 0);
    assert.equal(stepFromPathname("/unknown"), 0);
  });

  it("keeps onboarding routes disjoint from tab routes and backed by files", () => {
    const onboardingDir = path.resolve(process.cwd(), "app/(onboarding)");
    const tabsDir = path.resolve(process.cwd(), "app/(tabs)");

    const listRouteNames = (dir: string) =>
      fs
        .readdirSync(dir)
        .filter((file) => file.endsWith(".tsx") && file !== "_layout.tsx")
        .map((file) => file.replace(/\.tsx$/, ""));

    const onboardingRoutes = listRouteNames(onboardingDir);
    const tabRoutes = new Set(listRouteNames(tabsDir));

    for (const route of onboardingRoutes) {
      assert.equal(
        tabRoutes.has(route),
        false,
        `Onboarding route "${route}" collides with (tabs) route`
      );
    }

    for (const routePath of ONBOARDING_ROUTES) {
      const routeName = routePath.replace(/^\//, "");
      assert.ok(
        onboardingRoutes.includes(routeName),
        `Missing screen file for onboarding route ${routePath}`
      );
    }
  });
});

describe("onboarding user name helpers", () => {
  it("sanitizes whitespace, length, and empty/nullish values", () => {
    assert.equal(sanitizeUserName(null), "");
    assert.equal(sanitizeUserName(undefined), "");
    assert.equal(sanitizeUserName("   "), "");
    assert.equal(sanitizeUserName("  Saran   Kumar  "), "Saran Kumar");

    const overMax = "A".repeat(MAX_USER_NAME_LENGTH + 10);
    assert.equal(sanitizeUserName(overMax).length, MAX_USER_NAME_LENGTH);
  });

  it("formats the Home top bar greeting or returns null when unset", () => {
    assert.equal(formatHomeGreeting(""), null);
    assert.equal(formatHomeGreeting("   "), null);
    assert.equal(formatHomeGreeting(null), null);
    assert.equal(formatHomeGreeting("  Saran  "), "Hi! Saran");
  });

  it("extracts the uppercased user initial with M fallback", () => {
    assert.equal(getUserInitial("Saran"), "S");
    assert.equal(getUserInitial("  saran kumar  "), "S");
    assert.equal(getUserInitial(""), "M");
    assert.equal(getUserInitial("   "), "M");
    assert.equal(getUserInitial(null), "M");
    assert.equal(getUserInitial(undefined), "M");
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

  it("handles emoji badges and unnormalized selection entries cleanly (L9)", () => {
    assert.deepEqual(getAccountMeta("💳 Travel"), {
      badge: "💳",
      isGpayTone: false,
    });
    assert.deepEqual(toggleAccountSelection(["  GPay  "], "gpay"), []);
    const dupUnnormalized = addCustomAccount(["  Amazon   Pay "], "amazon pay");
    assert.equal(dupUnnormalized.addedLabel, null);
    assert.match(dupUnnormalized.error ?? "", /already selected/i);
  });
});

describe("onboarding persistence and store lifecycle", () => {
  it("persists onboarding state and userName in settingsRepository with safe defaults", () => {
    const { db, close } = createTestDatabase();
    try {
      assert.deepEqual(getOnboardingState(db), {
        onboardingCompleted: false,
        selectedAccounts: [],
        userName: "",
      });

      const savedFallback = saveSelectedAccounts(db, []);
      assert.deepEqual(savedFallback, [...TRANSACTION_ACCOUNTS]);

      assert.equal(saveUserName(db, "  Saran   K  "), "Saran K");

      const completedPreservingName = completeOnboarding(db, [
        "GPay",
        "SBI",
        "Amazon Pay",
      ]);
      assert.deepEqual(completedPreservingName, {
        onboardingCompleted: true,
        selectedAccounts: ["GPay", "SBI", "Amazon Pay"],
        userName: "Saran K",
      });
      assert.deepEqual(getOnboardingState(db), completedPreservingName);

      const completedWithNewName = completeOnboarding(
        db,
        ["GPay", "SBI"],
        "  Aarav  "
      );
      assert.deepEqual(completedWithNewName, {
        onboardingCompleted: true,
        selectedAccounts: ["GPay", "SBI"],
        userName: "Aarav",
      });
      assert.deepEqual(getOnboardingState(db), completedWithNewName);

      const clearedName = completeOnboarding(db, ["GPay"], "");
      assert.deepEqual(clearedName, {
        onboardingCompleted: true,
        selectedAccounts: ["GPay"],
        userName: "",
      });
      assert.deepEqual(getOnboardingState(db), clearedName);
    } finally {
      close();
    }
  });

  it("boots onboardingCompleted=false, completes onboarding with userName, and supports in-memory replay", () => {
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
      assert.equal(store.getState().userName, "");
      assert.deepEqual(store.getState().accounts, [...TRANSACTION_ACCOUNTS]);

      const ok = store
        .getState()
        .completeOnboarding(["GPay", "HDFC Bank", "Slice"], "  Saran  ");
      assert.equal(ok, true);
      assert.equal(store.getState().onboardingCompleted, true);
      assert.equal(store.getState().hasSavedAccounts, true);
      assert.equal(store.getState().userName, "Saran");
      assert.deepEqual(store.getState().accounts, [
        "GPay",
        "HDFC Bank",
        "Slice",
      ]);

      // Replay flips in-memory gate without wiping SQLite persistence or userName.
      store.getState().reopenOnboarding();
      assert.equal(store.getState().onboardingCompleted, false);
      assert.equal(store.getState().userName, "Saran");

      const relaunchedStore = makeStore();
      relaunchedStore.getState().bootstrap();
      assert.equal(relaunchedStore.getState().onboardingCompleted, true);
      assert.equal(relaunchedStore.getState().userName, "Saran");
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
