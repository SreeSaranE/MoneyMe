import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";

import { getCategoryByName } from "@/data/repositories/categoryRepository";
import {
  BACKGROUND_SHARE_TASK_NAME,
  buildBackgroundShareNotification,
  parseNativeBackgroundSharePayload,
} from "@/features/share-intake/backgroundSharePayload";
import { createBackgroundShareRunner } from "@/features/share-intake/backgroundShareRunner";
import { createShareIntentDeduplicator } from "@/features/share-intake/shareDeduplicator";
import { createTransactionStore } from "@/store/transactionStoreCore";
import { createTestDatabase } from "./sqliteTestHelper";

const require = createRequire(import.meta.url);
const {
  applyBackgroundShareManifest,
  buildShareHeadlessTaskServiceKotlin,
  buildShareReceiverActivityKotlin,
} = require("../plugins/withBackgroundShareIntake.js") as {
  applyBackgroundShareManifest: (
    androidManifest: Record<string, unknown>,
    options?: { mimeTypes?: string[] }
  ) => Record<string, unknown>;
  buildShareHeadlessTaskServiceKotlin: (packageName: string) => string;
  buildShareReceiverActivityKotlin: (packageName: string) => string;
};

describe("backgroundSharePayload", () => {
  it("parses valid single-file, multi-file, text-only, and direct payloads", () => {
    const single = parseNativeBackgroundSharePayload({
      payloadJson: JSON.stringify({
        files: [
          {
            fileName: "1796369482 - 10.00 To K M STORES on Google Pay.png",
            contentUri: "content://media/external/images/media/1",
            path: "content://media/external/images/media/1",
            mimeType: "image/png",
            size: 197046,
          },
        ],
        metaTitle: "GPay Receipt",
        receivedAtMs: 1796369500000,
      }),
    });
    assert.equal(single.ok, true);
    if (!single.ok) return;
    assert.equal(single.shareIntent.type, "media");
    assert.equal(single.shareIntent.files?.length, 1);
    assert.equal(
      single.shareIntent.files?.[0].fileName,
      "1796369482 - 10.00 To K M STORES on Google Pay.png"
    );
    assert.equal(single.shareIntent.files?.[0].size, 197046);
    assert.equal(single.shareIntent.meta?.title, "GPay Receipt");

    const textOnly = parseNativeBackgroundSharePayload({
      text: "1796373082 - 45.00 To Metro on Google Pay",
    });
    assert.equal(textOnly.ok, true);
    if (!textOnly.ok) return;
    assert.equal(textOnly.shareIntent.type, "text");
    assert.equal(textOnly.shareIntent.files, null);
    assert.equal(
      textOnly.shareIntent.text,
      "1796373082 - 45.00 To Metro on Google Pay"
    );

    const multiFallback = parseNativeBackgroundSharePayload({
      payloadJson: JSON.stringify({
        files: [
          {
            fileName: "IMG_1.png",
            contentUri: "content://media/1",
            path: "file:///cache/share-fallback/share_1.png",
            mimeType: "image/png",
            size: "4200",
          },
          {
            fileName: "IMG_2.png",
            contentUri: "content://media/2",
            mimeType: "image/png",
            size: -1,
          },
          null,
        ],
      }),
    });
    assert.equal(multiFallback.ok, true);
    if (!multiFallback.ok) return;
    assert.equal(multiFallback.shareIntent.files?.length, 2);
    assert.equal(
      multiFallback.shareIntent.files?.[0].path,
      "file:///cache/share-fallback/share_1.png"
    );
    assert.equal(multiFallback.shareIntent.files?.[0].size, 4200);
    assert.equal(multiFallback.shareIntent.files?.[1].path, "content://media/2");
    assert.equal(multiFallback.shareIntent.files?.[1].size, null);
  });

  it("rejects malformed JSON, non-object payloads, empty payloadJson, and native errors", () => {
    assert.equal(parseNativeBackgroundSharePayload(null).ok, false);
    assert.equal(parseNativeBackgroundSharePayload([]).ok, false);
    assert.equal(parseNativeBackgroundSharePayload({ payloadJson: "" }).ok, false);
    assert.equal(
      parseNativeBackgroundSharePayload({ payloadJson: "{broken" }).ok,
      false
    );
    assert.equal(
      parseNativeBackgroundSharePayload({ payloadJson: JSON.stringify([1, 2]) }).ok,
      false
    );

    const nativeErr = parseNativeBackgroundSharePayload({
      payloadJson: JSON.stringify({ error: "Permission denied reading receipt" }),
    });
    assert.equal(nativeErr.ok, false);
    if (nativeErr.ok) return;
    assert.equal(nativeErr.error, "Permission denied reading receipt");
  });

  it("builds notifications for created, uncategorized, duplicate, unmatched, batch, and error outcomes", () => {
    const baseTx = {
      id: 1,
      amountMinor: 25000,
      currency: "INR",
      direction: "debit" as const,
      recipientId: 1,
      categoryId: null,
      occurredAt: 1796369482000,
      fingerprint: "v1:1796369482|25000|debit|zomato",
      rawShareTitle: "raw",
      source: "gpay_share" as const,
      account: "GPay",
      toAccount: null,
      description: null,
      products: [],
      createdAt: 1796369482000,
      recipientDisplayName: "Zomato",
      recipientNormalizedName: "zomato",
      categoryName: null,
      categoryColor: null,
      categoryIcon: null,
    };
    const recipient = {
      id: 1,
      normalizedName: "zomato",
      displayName: "Zomato",
      categoryId: null,
      creditCategoryId: null,
      lastSeenAt: 1796369482000,
    };

    const uncatNotif = buildBackgroundShareNotification({
      outcomes: [
        {
          kind: "created",
          transaction: baseTx,
          recipient,
          needsCategorization: true,
        },
      ],
    });
    assert.equal(uncatNotif.tone, "success");
    assert.equal(uncatNotif.route, "/categories?tab=rules");
    assert.match(uncatNotif.body, /Paid ₹250\.00 to Zomato · Tap to assign category/);

    const creditCatNotif = buildBackgroundShareNotification({
      outcomes: [
        {
          kind: "created",
          transaction: {
            ...baseTx,
            direction: "credit",
            recipientDisplayName: "Alice",
            categoryId: 2,
            categoryName: "Refunds",
          },
          recipient: { ...recipient, displayName: "Alice" },
          needsCategorization: false,
        },
      ],
    });
    assert.equal(creditCatNotif.tone, "success");
    assert.equal(creditCatNotif.route, "/transactions");
    assert.match(creditCatNotif.body, /Received ₹250\.00 from Alice · Refunds/);

    const dupNotif = buildBackgroundShareNotification({
      outcomes: [{ kind: "duplicate", transaction: baseTx }],
    });
    assert.equal(dupNotif.tone, "info");
    assert.equal(dupNotif.route, "/transactions");
    assert.match(dupNotif.body, /₹250\.00 to Zomato is already in your ledger/);

    const unmatchedNotif = buildBackgroundShareNotification({
      outcomes: [
        {
          kind: "unmatched",
          rawTitle: "Screenshot_1.png",
          reason: "Unrecognized format",
          imageUri: "file:///cache/s1.png",
        },
      ],
    });
    assert.equal(unmatchedNotif.tone, "error");
    assert.equal(unmatchedNotif.route, "/transaction-form?mode=fallback");
    assert.deepEqual(unmatchedNotif.fallback, {
      rawTitle: "Screenshot_1.png",
      reason: "Unrecognized format",
      imageUri: "file:///cache/s1.png",
    });

    const mixedBatch = buildBackgroundShareNotification({
      outcomes: [
        {
          kind: "created",
          transaction: baseTx,
          recipient,
          needsCategorization: true,
        },
        { kind: "duplicate", transaction: baseTx },
        {
          kind: "unmatched",
          rawTitle: "IMG_9.png",
          reason: "No match",
          imageUri: "file:///cache/9.png",
        },
      ],
    });
    assert.equal(mixedBatch.tone, "warning");
    assert.equal(mixedBatch.route, "/transaction-form?mode=fallback");
    assert.match(
      mixedBatch.body,
      /Saved 1 transaction · 1 duplicate · 1 need manual entry/
    );
    assert.equal(mixedBatch.fallback?.rawTitle, "IMG_9.png");

    const allDupBatch = buildBackgroundShareNotification({
      outcomes: [
        { kind: "duplicate", transaction: baseTx },
        { kind: "duplicate", transaction: baseTx },
      ],
    });
    assert.equal(allDupBatch.tone, "info");
    assert.equal(allDupBatch.route, "/transactions");
    assert.match(allDupBatch.body, /All 2 transactions are already in your ledger/);

    const errorNotif = buildBackgroundShareNotification({
      outcomes: [],
      errorMessage: "SQLite disk full",
    });
    assert.equal(errorNotif.tone, "error");
    assert.equal(errorNotif.body, "SQLite disk full");
    assert.equal(errorNotif.route, "/transaction-form?mode=fallback");

    const emptyNotif = buildBackgroundShareNotification({ outcomes: [] });
    assert.equal(emptyNotif.tone, "error");
    assert.equal(emptyNotif.route, "/transaction-form?mode=fallback");
  });
});

describe("createBackgroundShareRunner", () => {
  it("logs GPay shares to SQLite, awaits notification, avoids double reminders, and handles repeats/errors", async () => {
    const { db, close } = createTestDatabase();
    const uncategorizedCalls: Array<{ count: number; name?: string }> = [];
    const shareNotifications: Array<{
      title: string;
      body: string;
      route: string;
      data?: Record<string, unknown>;
    }> = [];
    let notificationResolved = false;

    const store = createTransactionStore({
      getDatabase: () => db,
      exportBackupToFile: async () => ({
        fileName: "backup.json",
        uri: "file:///tmp/backup.json",
      }),
      notifyUncategorizedRecipients: async (pendingCount, latestRecipientName) => {
        uncategorizedCalls.push({
          count: pendingCount,
          name: latestRecipientName,
        });
      },
      clearUncategorizedNotification: async () => undefined,
    });

    const runner = createBackgroundShareRunner({
      handleIncomingShareDetailed: (intent, options) =>
        store.getState().handleIncomingShareDetailed(intent, options),
      notifyShareIntakeResult: async (input) => {
        await new Promise((r) => setTimeout(r, 10));
        shareNotifications.push(input);
        notificationResolved = true;
        return true;
      },
      deduplicator: createShareIntentDeduplicator(50),
    });

    try {
      assert.equal(BACKGROUND_SHARE_TASK_NAME, "MoneyMeBackgroundShare");

      // 1. First share (uncategorized) saves and posts single share notification without reminder duplication.
      const firstPayload = {
        payloadJson: JSON.stringify({
          files: [
            {
              fileName: "1796369482 - 10.00 To K M STORES on Google Pay.png",
              mimeType: "image/png",
              path: "content://media/1",
            },
          ],
        }),
      };
      await runner(firstPayload);
      assert.equal(notificationResolved, true);
      assert.equal(store.getState().transactions.length, 1);
      assert.equal(uncategorizedCalls.length, 0);
      assert.equal(shareNotifications.length, 1);
      assert.equal(shareNotifications[0].route, "/categories?tab=rules");
      assert.match(shareNotifications[0].body, /Paid ₹10\.00 to K M STORES/);

      // 2. Immediate burst duplicate emission is ignored by deduplicator.
      await runner(firstPayload);
      assert.equal(shareNotifications.length, 1);

      // 3. Re-share after burst window posts duplicate info notification.
      await new Promise((r) => setTimeout(r, 60));
      await runner(firstPayload);
      assert.equal(shareNotifications.length, 2);
      assert.equal(shareNotifications[1].title, "MoneyMe · Already recorded");
      assert.equal(shareNotifications[1].route, "/transactions");

      // 4. Learn category, then repeat share auto-categorizes and routes to /transactions.
      const groceries = getCategoryByName(db, "Groceries", "debit");
      assert.ok(groceries);
      const recId = store.getState().uncategorizedRecipients[0]?.id;
      assert.ok(recId);
      store.getState().assignCategoryToRecipient(recId, groceries.id, "debit");

      await runner({
        payloadJson: JSON.stringify({
          files: [
            {
              fileName: "1796373082 - 55.00 To K M STORES on Google Pay.png",
              mimeType: "image/png",
              path: "content://media/2",
            },
          ],
        }),
      });
      assert.equal(store.getState().transactions.length, 2);
      assert.equal(shareNotifications.length, 3);
      assert.equal(shareNotifications[2].route, "/transactions");
      assert.match(
        shareNotifications[2].body,
        /Paid ₹55\.00 to K M STORES · Groceries/
      );

      // 5. Unmatched share sends error notification with fallback payload.
      await runner({
        payloadJson: JSON.stringify({
          files: [
            {
              fileName: "Screenshot_20261219.png",
              mimeType: "image/png",
              path: "file:///cache/share-fallback/s.png",
            },
          ],
        }),
      });
      assert.equal(shareNotifications.length, 4);
      assert.equal(shareNotifications[3].route, "/transaction-form?mode=fallback");
      assert.deepEqual(shareNotifications[3].data?.fallback, {
        rawTitle: "Screenshot_20261219.png",
        reason: "No candidate matched a known Google Pay format",
        imageUri: "file:///cache/share-fallback/s.png",
      });

      // 6. Malformed payload notifies error cleanly without throwing.
      await runner({ payloadJson: "{not-json" });
      assert.equal(shareNotifications.length, 5);
      assert.equal(
        shareNotifications[4].title,
        "MoneyMe · Couldn't save transaction"
      );
    } finally {
      close();
    }
  });
});

describe("withBackgroundShareIntake config plugin", () => {
  it("moves SEND/SEND_MULTIPLE filters off MainActivity onto transparent ShareReceiverActivity idempotently", () => {
    const manifest: {
      manifest: {
        "uses-permission": Array<{ $: { "android:name": string } }>;
        application: Array<{
          $: { "android:name": string };
          activity: Array<{
            $: Record<string, string>;
            "intent-filter"?: Array<{
              action: Array<{ $: { "android:name": string } }>;
              category?: Array<{ $: { "android:name": string } }>;
              data?: Array<{ $: { "android:mimeType": string } }>;
            }>;
          }>;
          service?: Array<{ $: Record<string, string> }>;
        }>;
      };
    } = {
      manifest: {
        "uses-permission": [
          { $: { "android:name": "android.permission.INTERNET" } },
        ],
        application: [
          {
            $: { "android:name": ".MainApplication" },
            activity: [
              {
                $: { "android:name": ".MainActivity" },
                "intent-filter": [
                  {
                    action: [{ $: { "android:name": "android.intent.action.MAIN" } }],
                  },
                  {
                    action: [{ $: { "android:name": "android.intent.action.VIEW" } }],
                  },
                  {
                    action: [{ $: { "android:name": "android.intent.action.SEND" } }],
                    data: [{ $: { "android:mimeType": "image/*" } }],
                  },
                  {
                    action: [
                      { $: { "android:name": "android.intent.action.SEND_MULTIPLE" } },
                    ],
                    data: [{ $: { "android:mimeType": "image/*" } }],
                  },
                ],
              },
            ],
          },
        ],
      },
    };

    applyBackgroundShareManifest(manifest, { mimeTypes: ["image/*"] });
    // Run a second time to verify idempotency.
    applyBackgroundShareManifest(manifest, { mimeTypes: ["image/*"] });

    const wakeLockPerms = manifest.manifest["uses-permission"].filter(
      (p) => p.$["android:name"] === "android.permission.WAKE_LOCK"
    );
    assert.equal(wakeLockPerms.length, 1);

    const app = manifest.manifest.application[0];
    const mainActivity = app.activity.find(
      (a) => a.$["android:name"] === ".MainActivity"
    );
    assert.ok(mainActivity);
    assert.equal(mainActivity.$["android:launchMode"], "singleTask");
    assert.equal(mainActivity["intent-filter"]?.length, 2);
    assert.deepEqual(
      mainActivity["intent-filter"]?.map((f) => f.action[0].$["android:name"]),
      ["android.intent.action.MAIN", "android.intent.action.VIEW"]
    );

    const receivers = app.activity.filter(
      (a) => a.$["android:name"] === ".ShareReceiverActivity"
    );
    assert.equal(receivers.length, 1);
    const receiver = receivers[0];
    assert.equal(receiver.$["android:exported"], "true");
    assert.equal(
      receiver.$["android:theme"],
      "@android:style/Theme.Translucent.NoTitleBar"
    );
    assert.equal(receiver.$["android:taskAffinity"], "");
    assert.equal(receiver.$["android:excludeFromRecents"], "true");
    assert.equal(receiver.$["android:noHistory"], "true");
    assert.equal(receiver["intent-filter"]?.length, 2);
    assert.deepEqual(
      receiver["intent-filter"]?.map((f) => f.action[0].$["android:name"]),
      ["android.intent.action.SEND", "android.intent.action.SEND_MULTIPLE"]
    );
    assert.equal(
      receiver["intent-filter"]?.[0].data?.[0].$["android:mimeType"],
      "image/*"
    );

    const services = (app.service ?? []).filter(
      (s) => s.$["android:name"] === ".ShareHeadlessTaskService"
    );
    assert.equal(services.length, 1);
    assert.equal(services[0].$["android:exported"], "false");

    // Verify generated Kotlin references matching task name and package.
    const serviceKt = buildShareHeadlessTaskServiceKotlin("com.moneyme.app");
    assert.match(serviceKt, /package com\.moneyme\.app/);
    assert.match(serviceKt, /MoneyMeBackgroundShare/);
    assert.match(serviceKt, /HeadlessJsTaskConfig\(/);

    const receiverKt = buildShareReceiverActivityKotlin("com.moneyme.app");
    assert.match(receiverKt, /package com\.moneyme\.app/);
    assert.match(receiverKt, /ShareHeadlessTaskService/);
    assert.match(receiverKt, /acquireWakeLockNow/);
    assert.match(receiverKt, /finishNoTransition/);
  });
});
