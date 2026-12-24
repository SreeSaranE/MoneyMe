import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { getSchemaVersion, MIGRATIONS } from "@/data/db/migrations";
import {
  createCategory,
  deleteCategory,
} from "@/data/repositories/categoryRepository";
import {
  createRecurringPayment,
  deleteRecurringPayment,
  getRecurringPaymentById,
  listRecurringPayments,
  setRecurringPaymentPaused,
  updateRecurringPayment,
} from "@/data/repositories/recurringRepository";
import { listTransactions } from "@/data/repositories/transactionRepository";
import {
  exportBackupSnapshot,
  parseAndValidateBackup,
  restoreBackupSnapshot,
} from "@/features/backup/backupService";
import {
  computeMonthlyEquivalentMinor,
  computeNextReminderTriggerMs,
  computeRecurringSummary,
  formatDueCountdown,
  formatIntervalLabel,
  formatNextDueHint,
  formatPayDateLabel,
  getCycleKeyForDate,
  getNextDueDate,
  isPaidForCurrentCycle,
  logRecurringPaymentAsTransaction,
  processDueAutoLogRecurring,
  sortRecurringPayments,
} from "@/features/recurring/recurringService";
import { resolveSupportedNotificationRoute } from "@/features/share-intake/shareRouting";
import { createTransactionStore } from "@/store/transactionStoreCore";
import { createTestDatabase } from "./sqliteTestHelper";

describe("recurring payments repository and migration v7", () => {
  it("applies migration v7 and supports full CRUD with category direction safety", () => {
    const { db, close } = createTestDatabase({ seed: false });
    try {
      assert.equal(
        getSchemaVersion(db),
        MIGRATIONS[MIGRATIONS.length - 1].version
      );
      assert.ok(getSchemaVersion(db) >= 7);

      const debitCat = createCategory(db, {
        name: "Rent",
        direction: "debit",
        color: "#64748B",
        icon: "home",
      });
      const creditCat = createCategory(db, {
        name: "Salary",
        direction: "credit",
        color: "#16A34A",
        icon: "wallet",
      });

      const start = new Date(2026, 11, 1).getTime();
      const created = createRecurringPayment(
        db,
        {
          name: "House Rent",
          amountMinor: 1800000,
          direction: "debit",
          interval: "monthly",
          dayOfMonth: 5,
          startDate: start,
          account: "HDFC Bank",
          categoryId: debitCat.id,
          note: "Landlord",
          autoLog: true,
          reminderDaysBefore: 3,
        },
        start
      );

      assert.equal(created.name, "House Rent");
      assert.equal(created.categoryName, "Rent");
      assert.equal(created.autoLog, true);
      assert.equal(created.reminderDaysBefore, 3);
      assert.equal(created.isPaused, false);

      // Direction mismatch must be rejected.
      assert.throws(() =>
        createRecurringPayment(db, {
          name: "Bad Category",
          amountMinor: 50000,
          direction: "debit",
          interval: "monthly",
          dayOfMonth: 1,
          startDate: start,
          categoryId: creditCat.id,
        })
      );

      // Invalid schedule fields rejected.
      assert.throws(() =>
        createRecurringPayment(db, {
          name: "Bad Monthly",
          amountMinor: 50000,
          direction: "debit",
          interval: "monthly",
          dayOfMonth: 32,
          startDate: start,
        })
      );
      assert.throws(() =>
        createRecurringPayment(db, {
          name: "Bad Weekly",
          amountMinor: 50000,
          direction: "debit",
          interval: "weekly",
          dayOfWeek: 7,
          startDate: start,
        })
      );

      const updated = updateRecurringPayment(db, created.id, {
        amountMinor: 1900000,
        note: "Updated landlord",
      });
      assert.equal(updated?.amountMinor, 1900000);
      assert.equal(updated?.note, "Updated landlord");

      const paused = setRecurringPaymentPaused(db, created.id, true);
      assert.equal(paused?.isPaused, true);

      // Category deletion cascades to ON DELETE SET NULL.
      deleteCategory(db, debitCat.id);
      const afterCatDelete = getRecurringPaymentById(db, created.id);
      assert.equal(afterCatDelete?.categoryId, null);
      assert.equal(afterCatDelete?.categoryName, null);

      assert.equal(deleteRecurringPayment(db, created.id), true);
      assert.equal(listRecurringPayments(db).length, 0);
    } finally {
      close();
    }
  });
});

describe("recurring schedule, summary, countdown, and reminder math", () => {
  it("clamps month-end and leap-year dates accurately", () => {
    // 2026-02-10: monthly day 31 clamps to 2026-02-28.
    const feb2026 = new Date(2026, 1, 10).getTime();
    const monthly31 = getNextDueDate(
      {
        interval: "monthly",
        dayOfMonth: 31,
        dayOfWeek: null,
        monthOfYear: null,
        startDate: new Date(2026, 0, 1).getTime(),
      },
      feb2026
    );
    assert.equal(getCycleKeyForDate("daily", monthly31), "2026-02-28");

    // Leap day yearly recurring: Feb 29 clamps to Feb 28 in non-leap year 2026.
    const yearlyLeap = getNextDueDate(
      {
        interval: "yearly",
        dayOfMonth: 29,
        dayOfWeek: null,
        monthOfYear: 1,
        startDate: new Date(2024, 1, 29).getTime(),
      },
      new Date(2026, 0, 5).getTime()
    );
    assert.equal(getCycleKeyForDate("daily", yearlyLeap), "2026-02-28");

    // Weekly on Monday from Thursday 2026-12-24 -> 2026-12-28.
    const thuDec24 = new Date(2026, 11, 24).getTime();
    const weeklyMon = getNextDueDate(
      {
        interval: "weekly",
        dayOfMonth: null,
        dayOfWeek: 1,
        monthOfYear: null,
        startDate: new Date(2026, 11, 1).getTime(),
      },
      thuDec24
    );
    assert.equal(getCycleKeyForDate("daily", weeklyMon), "2026-12-28");
  });

  it("computes monthly equivalents, summaries, labels, countdowns, and reminders", () => {
    const { db, close } = createTestDatabase({ seed: false });
    try {
      const nowMs = new Date(2026, 11, 24, 10, 0, 0, 0).getTime(); // 24 Dec 2026 10:00 AM
      const start = new Date(2026, 11, 1).getTime();

      assert.equal(computeMonthlyEquivalentMinor(10000, "daily"), 300000);
      assert.equal(
        computeMonthlyEquivalentMinor(120000, "yearly"),
        10000
      );
      assert.equal(formatIntervalLabel("monthly"), "Monthly");

      const rent = createRecurringPayment(
        db,
        {
          name: "Rent",
          amountMinor: 1800000,
          direction: "debit",
          interval: "monthly",
          dayOfMonth: 27,
          startDate: start,
          reminderDaysBefore: 3,
        },
        nowMs
      );
      const salary = createRecurringPayment(
        db,
        {
          name: "Salary",
          amountMinor: 8500000,
          direction: "credit",
          interval: "monthly",
          dayOfMonth: 1,
          startDate: start,
          reminderDaysBefore: 0,
        },
        nowMs
      );
      const paused = createRecurringPayment(
        db,
        {
          name: "Prime",
          amountMinor: 149900,
          direction: "debit",
          interval: "yearly",
          monthOfYear: 2,
          dayOfMonth: 15,
          startDate: start,
          isPaused: true,
        },
        nowMs
      );

      assert.equal(formatPayDateLabel(rent), "27th");
      assert.equal(formatPayDateLabel(paused), "15 Mar");

      const summary = computeRecurringSummary(listRecurringPayments(db), nowMs);
      assert.equal(summary.activeCount, 2);
      assert.equal(summary.pausedCount, 1);
      assert.equal(summary.monthlyExpenseMinor, 1800000);
      assert.equal(summary.monthlyIncomeMinor, 8500000);
      assert.equal(summary.monthlyNetMinor, 6700000);
      assert.equal(summary.nextDue?.item.id, rent.id);
      assert.equal(summary.nextDue?.daysUntil, 3);
      assert.equal(formatNextDueHint(summary.nextDue), "Next: Rent in 3d");

      assert.deepEqual(formatDueCountdown(rent, nowMs), {
        label: "In 3d",
        tone: "dueSoon",
      });
      assert.deepEqual(formatDueCountdown(paused, nowMs), {
        label: "Paused",
        tone: "paused",
      });

      const sorted = sortRecurringPayments(listRecurringPayments(db), nowMs);
      assert.equal(sorted[0].id, rent.id);
      assert.equal(sorted[1].id, salary.id);
      assert.equal(sorted[2].id, paused.id);

      // Reminder for Rent (due Dec 27, 3d before = Dec 24 09:00 AM) already passed at 10:00 AM -> advances to Jan 24 09:00 AM.
      const rentTrigger = computeNextReminderTriggerMs(rent, nowMs);
      assert.ok(rentTrigger !== null);
      const triggerDate = new Date(rentTrigger);
      assert.equal(triggerDate.getFullYear(), 2027);
      assert.equal(triggerDate.getMonth(), 0);
      assert.equal(triggerDate.getDate(), 24);
      assert.equal(triggerDate.getHours(), 9);

      assert.equal(computeNextReminderTriggerMs(paused, nowMs), null);
    } finally {
      close();
    }
  });
});

describe("recurring manual logging and offline auto-log", () => {
  it("logs recurring payments once via Mark Paid and idempotently auto-logs due active items", () => {
    const { db, close } = createTestDatabase({ seed: false });
    try {
      const cat = createCategory(db, {
        name: "Bills",
        direction: "debit",
        color: "#2563EB",
        icon: "zap",
      });
      const dec1 = new Date(2026, 11, 1).getTime();
      const dec24 = new Date(2026, 11, 24, 12, 0, 0, 0).getTime();

      const dueItem = createRecurringPayment(
        db,
        {
          name: "Jio Fiber",
          amountMinor: 99900,
          direction: "debit",
          interval: "monthly",
          dayOfMonth: 20,
          startDate: dec1,
          account: "GPay",
          categoryId: cat.id,
          autoLog: true,
        },
        dec1
      );
      const futureItem = createRecurringPayment(
        db,
        {
          name: "Future Sub",
          amountMinor: 29900,
          direction: "debit",
          interval: "monthly",
          dayOfMonth: 1,
          startDate: new Date(2027, 0, 1).getTime(),
          autoLog: true,
        },
        dec1
      );
      const manualItem = createRecurringPayment(
        db,
        {
          name: "Gym",
          amountMinor: 150000,
          direction: "debit",
          interval: "monthly",
          dayOfMonth: 25,
          startDate: dec1,
          autoLog: false,
        },
        dec1
      );

      // Auto-log logs only Jio Fiber (due Dec 20 <= Dec 24), skips future and non-autoLog items.
      const firstRun = processDueAutoLogRecurring(db, dec24);
      assert.equal(firstRun.loggedCount, 1);
      assert.deepEqual(firstRun.loggedNames, ["Jio Fiber"]);
      assert.equal(listTransactions(db).length, 1);
      assert.equal(listTransactions(db)[0].categoryId, cat.id);

      // Repeat run is idempotent.
      const secondRun = processDueAutoLogRecurring(db, dec24);
      assert.equal(secondRun.loggedCount, 0);
      assert.equal(listTransactions(db).length, 1);

      const refreshedDue = getRecurringPaymentById(db, dueItem.id)!;
      assert.equal(isPaidForCurrentCycle(refreshedDue, dec24), true);
      assert.deepEqual(formatDueCountdown(refreshedDue, dec24), {
        label: "Paid",
        tone: "paid",
      });

      const refreshedFuture = getRecurringPaymentById(db, futureItem.id)!;
      assert.equal(refreshedFuture.lastLoggedCycle, null);

      // 1-tap Mark Paid logs manual item immediately.
      const manualResult = logRecurringPaymentAsTransaction(
        db,
        manualItem.id,
        dec24
      );
      assert.equal(manualResult.status, "created");
      assert.equal(listTransactions(db).length, 2);
      assert.equal(isPaidForCurrentCycle(manualResult.recurring, dec24), true);
    } finally {
      close();
    }
  });
});

describe("recurring store actions, backup/restore, and notification route", () => {
  it("syncs reminders across store mutations and round-trips recurring payments through backup/restore", () => {
    const { db, close } = createTestDatabase({ seed: false });
    try {
      let reminderSyncCalls = 0;
      const store = createTransactionStore({
        getDatabase: () => db,
        exportBackupToFile: async () => ({
          fileName: "test.json",
          uri: "file:///test.json",
        }),
        notifyUncategorizedRecipients: async () => undefined,
        clearUncategorizedNotification: async () => undefined,
        syncRecurringReminders: async () => {
          reminderSyncCalls += 1;
        },
      });

      store.getState().bootstrap();
      assert.equal(reminderSyncCalls, 1);

      const added = store.getState().addRecurringPayment({
        name: "Spotify",
        amountMinor: 14900,
        direction: "debit",
        interval: "monthly",
        dayOfMonth: 12,
        startDate: new Date(2026, 11, 1).getTime(),
        account: "GPay",
        reminderDaysBefore: 1,
      });
      assert.equal(added, true);
      assert.equal(store.getState().recurringPayments.length, 1);
      assert.equal(reminderSyncCalls, 2);

      const item = store.getState().recurringPayments[0];
      assert.equal(store.getState().setRecurringPaymentPaused(item.id, true), true);
      assert.equal(store.getState().recurringPayments[0].isPaused, true);
      assert.equal(store.getState().setRecurringPaymentPaused(item.id, false), true);
      assert.equal(store.getState().logRecurringPaymentNow(item.id), true);
      assert.equal(store.getState().transactions.length, 1);

      // Export & validate backup with recurringPayments.
      const snapshot = exportBackupSnapshot(db);
      assert.equal(snapshot.data.recurringPayments?.length, 1);
      const parsed = parseAndValidateBackup(JSON.stringify(snapshot));
      assert.equal(parsed.data.recurringPayments?.length, 1);

      // Merge restore does not duplicate existing recurring payment.
      restoreBackupSnapshot(db, parsed, { mode: "merge" });
      assert.equal(listRecurringPayments(db).length, 1);

      // Replace restore wipes & recreates cleanly.
      restoreBackupSnapshot(db, parsed, { mode: "replace" });
      assert.equal(listRecurringPayments(db).length, 1);
      assert.equal(listRecurringPayments(db)[0].name, "Spotify");

      // Legacy v1 backup without recurringPayments remains valid.
      const legacy = {
        ...snapshot,
        data: {
          categories: snapshot.data.categories,
          recipients: snapshot.data.recipients,
          transactions: snapshot.data.transactions,
        },
      };
      const parsedLegacy = parseAndValidateBackup(JSON.stringify(legacy));
      assert.equal(parsedLegacy.data.recurringPayments, undefined);

      // Deep-link route resolves /recurring cleanly.
      assert.deepEqual(resolveSupportedNotificationRoute("/recurring", "r1"), {
        dedupeKey: "r1",
        pathname: "/recurring",
      });

      assert.equal(
        store.getState().removeRecurringPayment(listRecurringPayments(db)[0].id),
        true
      );
      assert.equal(store.getState().recurringPayments.length, 0);
    } finally {
      close();
    }
  });
});
