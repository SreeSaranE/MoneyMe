import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { getCategoryByName } from "@/data/repositories/categoryRepository";
import { assignRecipientCategory } from "@/data/repositories/recipientRepository";
import { listTransactions } from "@/data/repositories/transactionRepository";
import {
  buildCapturedShareEvent,
  checkGPayTitlePattern,
  extractCandidateTitle,
} from "@/features/share-intake/probeUtils";
import {
  processIncomingShareIntent,
  processIncomingShareIntentBatch,
} from "@/features/share-intake/processShareIntent";
import {
  buildShareIntentSignature,
  createShareIntentDeduplicator,
  SHARE_BURST_DEDUPE_WINDOW_MS,
} from "@/features/share-intake/shareDeduplicator";
import {
  createDeferredFallbackRouter,
  createDeferredNotificationRouter,
  isMainAppReadyForShareRoute,
  resolveSupportedNotificationRoute,
} from "@/features/share-intake/shareRouting";
import { createTestDatabase } from "./sqliteTestHelper";

describe("processIncomingShareIntent", () => {
  it("parses and records a shared GPay screenshot, then detects duplicates", () => {
    const { db, close } = createTestDatabase();
    try {
      const shareIntent = {
        type: "media" as const,
        files: [
          {
            fileName: "1796369482 - 10.00 To K M STORES on Google Pay.png",
            mimeType: "image/png",
            path: "file:///cache/1796369482.png",
            size: 197046,
            width: 1080,
            height: 2400,
            duration: null,
          },
        ],
        text: null,
        webUrl: null,
        meta: null,
      };

      const first = processIncomingShareIntent(db, shareIntent, 1796369500000);
      assert.equal(first.kind, "created");
      if (first.kind !== "created") return;

      assert.equal(first.needsCategorization, true);
      assert.equal(first.transaction.amountMinor, 1000);
      assert.equal(first.transaction.recipientDisplayName, "K M STORES");
      assert.equal(first.transaction.source, "gpay_share");

      // Re-sharing the exact same receipt should return duplicate.
      const second = processIncomingShareIntent(db, shareIntent, 1796369600000);
      assert.equal(second.kind, "duplicate");
      assert.equal(listTransactions(db).length, 1);
    } finally {
      close();
    }
  });

  it("auto-categorizes repeat shared transactions after learning recipient category", () => {
    const { db, close } = createTestDatabase();
    try {
      const groceries = getCategoryByName(db, "Groceries");
      assert.ok(groceries);

      const first = processIncomingShareIntent(db, {
        type: "media",
        files: [
          {
            fileName: "1796369482 - 10.00 To K M STORES on Google Pay.png",
            mimeType: "image/png",
            path: "file:///cache/1.png",
            size: 1000,
            width: 1080,
            height: 2400,
            duration: null,
          },
        ],
        text: null,
        webUrl: null,
        meta: null,
      });
      assert.equal(first.kind, "created");
      if (first.kind !== "created") return;

      assignRecipientCategory(db, first.recipient.id, groceries.id);

      const repeat = processIncomingShareIntent(db, {
        type: "media",
        files: [
          {
            fileName: "1796373082 - 55.00 To K M STORES on Google Pay.png",
            mimeType: "image/png",
            path: "file:///cache/2.png",
            size: 1000,
            width: 1080,
            height: 2400,
            duration: null,
          },
        ],
        text: null,
        webUrl: null,
        meta: null,
      });

      assert.equal(repeat.kind, "created");
      if (repeat.kind !== "created") return;
      assert.equal(repeat.needsCategorization, false);
      assert.equal(repeat.transaction.categoryName, "Groceries");
    } finally {
      close();
    }
  });

  it("returns unmatched outcome with imageUri for non-GPay screenshots", () => {
    const { db, close } = createTestDatabase();
    try {
      const outcome = processIncomingShareIntent(db, {
        type: "media",
        files: [
          {
            fileName: "Screenshot_20261204_130122.png",
            mimeType: "image/png",
            path: "file:///cache/Screenshot_20261204_130122.png",
            size: 50000,
            width: 1080,
            height: 2400,
            duration: null,
          },
        ],
        text: null,
        webUrl: null,
        meta: null,
      });

      assert.equal(outcome.kind, "unmatched");
      if (outcome.kind !== "unmatched") return;
      assert.equal(outcome.rawTitle, "Screenshot_20261204_130122.png");
      assert.equal(outcome.imageUri, "file:///cache/Screenshot_20261204_130122.png");
      assert.equal(listTransactions(db).length, 0);
    } finally {
      close();
    }
  });

  it("falls back to file.path, meta.title, and text, and handles credit shares", () => {
    const { db, close } = createTestDatabase();
    try {
      const fromPath = processIncomingShareIntent(db, {
        type: "media",
        files: [
          {
            fileName: "",
            mimeType: "image/png",
            path: "file:///cache/1796369482 - 200.00 From Alice on Google Pay.png",
            size: 12000,
            width: 1080,
            height: 2400,
            duration: null,
          },
        ],
        text: null,
        webUrl: null,
        meta: null,
      });
      assert.equal(fromPath.kind, "created");
      if (fromPath.kind !== "created") return;
      assert.equal(fromPath.transaction.direction, "credit");
      assert.equal(fromPath.transaction.recipientDisplayName, "Alice");
      assert.equal(fromPath.transaction.amountMinor, 20000);

      const fromTextOnly = processIncomingShareIntent(db, {
        type: "text",
        files: [],
        text: "1796373082 - 45.00 To Metro on Google Pay",
        webUrl: null,
        meta: null,
      });
      assert.equal(fromTextOnly.kind, "created");
      if (fromTextOnly.kind !== "created") return;
      assert.equal(fromTextOnly.transaction.recipientDisplayName, "Metro");
    } finally {
      close();
    }
  });

  it("processes multi-file shares via processIncomingShareIntentBatch", () => {
    const { db, close } = createTestDatabase();
    try {
      const outcomes = processIncomingShareIntentBatch(db, {
        type: "media",
        files: [
          {
            fileName: "1796369482 - 10.00 To Store A on Google Pay.png",
            mimeType: "image/png",
            path: "file:///cache/a.png",
            size: 1000,
            width: 1080,
            height: 2400,
            duration: null,
          },
          {
            fileName: "1796369482 - 10.00 To Store A on Google Pay (1).png",
            mimeType: "image/png",
            path: "file:///cache/a1.png",
            size: 1000,
            width: 1080,
            height: 2400,
            duration: null,
          },
          {
            fileName: "IMG_999.png",
            mimeType: "image/png",
            path: "file:///cache/img999.png",
            size: 1000,
            width: 1080,
            height: 2400,
            duration: null,
          },
        ],
        text: null,
        webUrl: null,
        meta: null,
      });

      assert.equal(outcomes.length, 3);
      assert.equal(outcomes[0].kind, "created");
      assert.equal(outcomes[1].kind, "duplicate");
      assert.equal(outcomes[2].kind, "unmatched");
      assert.equal(listTransactions(db).length, 1);
    } finally {
      close();
    }
  });

  it("records requested-payment GPay screenshots and detects duplicates", () => {
    const { db, close } = createTestDatabase();
    try {
      const shareIntent = {
        type: "media" as const,
        files: [
          {
            fileName:
              "1796430745 - 900.00 Zerodha Broking Ltd requested money from you on Google Pay.png",
            mimeType: "image/png",
            path: "file:///cache/1796430745.png",
            size: 150000,
            width: 1080,
            height: 2400,
            duration: null,
          },
        ],
        text: null,
        webUrl: null,
        meta: null,
      };

      const first = processIncomingShareIntent(db, shareIntent, 1796430800000);
      assert.equal(first.kind, "created");
      if (first.kind !== "created") return;

      assert.equal(first.transaction.direction, "debit");
      assert.equal(first.transaction.amountMinor, 90000);
      assert.equal(first.transaction.recipientDisplayName, "Zerodha Broking Ltd");
      assert.equal(first.transaction.source, "gpay_share");

      const second = processIncomingShareIntent(db, shareIntent, 1796430900000);
      assert.equal(second.kind, "duplicate");
      assert.equal(listTransactions(db).length, 1);
    } finally {
      close();
    }
  });

  it("isolates per-file failures in multi-file batches and preserves each file's imageUri", () => {
    const { db, close } = createTestDatabase();
    try {
      let txInsertAttempts = 0;
      const faultyDb: typeof db = {
        execSync: (sql) => db.execSync(sql),
        getAllSync: (sql, params) => db.getAllSync(sql, params),
        getFirstSync: (sql, params) => db.getFirstSync(sql, params),
        withTransactionSync: (fn) => db.withTransactionSync(fn),
        runSync: (sql, params) => {
          if (sql.includes("INSERT INTO transactions")) {
            txInsertAttempts += 1;
            if (txInsertAttempts === 2) {
              throw new Error("Simulated disk write failure");
            }
          }
          return db.runSync(sql, params);
        },
      };

      const outcomes = processIncomingShareIntentBatch(faultyDb, {
        type: "media",
        files: [
          {
            fileName: "1796369482 - 10.00 To Store A on Google Pay.png",
            mimeType: "image/png",
            path: "file:///cache/a.png",
            size: 1000,
            width: 1080,
            height: 2400,
            duration: null,
          },
          {
            fileName: "1796369582 - 20.00 To Store B on Google Pay.png",
            mimeType: "image/png",
            path: "file:///cache/b.png",
            size: 1000,
            width: 1080,
            height: 2400,
            duration: null,
          },
        ],
        text: null,
        webUrl: null,
        meta: null,
      });

      assert.equal(outcomes.length, 2);
      assert.equal(outcomes[0].kind, "created");
      assert.equal(outcomes[1].kind, "unmatched");
      if (outcomes[1].kind !== "unmatched") return;
      assert.equal(outcomes[1].imageUri, "file:///cache/b.png");
      assert.match(outcomes[1].reason, /Simulated disk write failure/);
      assert.equal(listTransactions(db).length, 1);
    } finally {
      close();
    }
  });
});

describe("probeUtils", () => {
  it("matches GPay candidates across fileName, path, meta.title, and text consistently", () => {
    const intentWithMeta = {
      type: "media" as const,
      files: [
        {
          fileName: "shared_image.png",
          mimeType: "image/png",
          path: "file:///cache/shared_image.png",
          size: 1000,
          width: 1080,
          height: 2400,
          duration: null,
        },
      ],
      text: null,
      webUrl: null,
      meta: { title: "1796369482 - 10.00 To K M STORES on Google Pay" },
    };

    const event = buildCapturedShareEvent(intentWithMeta);
    assert.equal(event.matchesGPayPattern, true);
    assert.equal(
      event.candidateTitle,
      "1796369482 - 10.00 To K M STORES on Google Pay"
    );
    assert.equal(
      extractCandidateTitle(intentWithMeta),
      "1796369482 - 10.00 To K M STORES on Google Pay"
    );
    assert.equal(checkGPayTitlePattern(event.candidateTitle), true);
    assert.equal(checkGPayTitlePattern(null), false);
  });
});

describe("shareDeduplicator", () => {
  it("blocks duplicate burst emissions for the same GPay income share even when temp paths differ", () => {
    const deduper = createShareIntentDeduplicator();
    const firstEmission = {
      type: "media" as const,
      files: [
        {
          fileName: "1796369482 - 500.00 From Alice on Google Pay.png",
          mimeType: "image/png",
          path: "file:///cache/run1/1796369482 - 500.00 From Alice on Google Pay.png",
          size: 18500,
          width: 1080,
          height: 2400,
          duration: null,
        },
      ],
      text: null,
      webUrl: null,
      meta: null,
    };
    const duplicateEmission = {
      ...firstEmission,
      files: [
        {
          ...firstEmission.files[0],
          path: "file:///cache/run2/1796369482 - 500.00 From Alice on Google Pay.png",
        },
      ],
    };

    assert.equal(
      buildShareIntentSignature(firstEmission),
      buildShareIntentSignature(duplicateEmission)
    );
    assert.equal(deduper.shouldProcess(firstEmission, 1000), true);
    assert.equal(deduper.shouldProcess(duplicateEmission, 1250), false);
    assert.equal(
      deduper.shouldProcess(duplicateEmission, 1000 + SHARE_BURST_DEDUPE_WINDOW_MS - 1),
      false
    );

    // After burst window expires, an intentional re-share is allowed.
    assert.equal(
      deduper.shouldProcess(duplicateEmission, 1000 + SHARE_BURST_DEDUPE_WINDOW_MS),
      true
    );
  });

  it("allows distinct shares immediately, preserves unnamed file paths, and resets on background", () => {
    const deduper = createShareIntentDeduplicator();
    const incomeShare = {
      type: "media" as const,
      files: [
        {
          fileName: "1796369482 - 500.00 From Alice on Google Pay.png",
          mimeType: "image/png",
          path: "file:///cache/alice.png",
          size: 12000,
          width: 1080,
          height: 2400,
          duration: null,
        },
      ],
      text: null,
      webUrl: null,
      meta: null,
    };
    const otherShare = {
      type: "media" as const,
      files: [
        {
          fileName: "1796369500 - 200.00 To Bob on Google Pay.png",
          mimeType: "image/png",
          path: "file:///cache/bob.png",
          size: 12000,
          width: 1080,
          height: 2400,
          duration: null,
        },
      ],
      text: null,
      webUrl: null,
      meta: null,
    };

    assert.equal(deduper.shouldProcess(incomeShare, 1000), true);
    assert.equal(deduper.shouldProcess(otherShare, 1050), true);

    // After resetting (e.g. app backgrounded and user returned to share again), same share is allowed.
    deduper.reset();
    assert.equal(deduper.shouldProcess(otherShare, 1100), true);

    // Unnamed fallback files remain distinct by path.
    const unnamedA = {
      type: "media" as const,
      files: [
        {
          fileName: "",
          mimeType: "image/png",
          path: "file:///cache/IMG_1.png",
          size: 5000,
          width: 1080,
          height: 2400,
          duration: null,
        },
      ],
      text: null,
      webUrl: null,
      meta: null,
    };
    const unnamedB = {
      ...unnamedA,
      files: [
        {
          ...unnamedA.files[0],
          path: "file:///cache/IMG_2.png",
        },
      ],
    };
    assert.notEqual(
      buildShareIntentSignature(unnamedA),
      buildShareIntentSignature(unnamedB)
    );
    assert.equal(deduper.shouldProcess(unnamedA, 2000), true);
    assert.equal(deduper.shouldProcess(unnamedB, 2050), true);
  });
});

describe("shareRouting", () => {
  it("reports main app share route readiness accurately across onboarding and init states", () => {
    assert.equal(
      isMainAppReadyForShareRoute({
        onboardingCompleted: null,
        initError: null,
        firstSegment: undefined,
      }),
      false
    );
    assert.equal(
      isMainAppReadyForShareRoute({
        onboardingCompleted: false,
        initError: null,
        firstSegment: "(onboarding)",
      }),
      false
    );
    assert.equal(
      isMainAppReadyForShareRoute({
        onboardingCompleted: true,
        initError: null,
        firstSegment: "(onboarding)",
      }),
      false
    );
    assert.equal(
      isMainAppReadyForShareRoute({
        onboardingCompleted: true,
        initError: null,
        firstSegment: undefined,
      }),
      false
    );
    assert.equal(
      isMainAppReadyForShareRoute({
        onboardingCompleted: true,
        initError: null,
        firstSegment: "(tabs)",
      }),
      true
    );
    assert.equal(
      isMainAppReadyForShareRoute({
        onboardingCompleted: true,
        initError: null,
        firstSegment: "transactions",
      }),
      true
    );
    assert.equal(
      isMainAppReadyForShareRoute({
        onboardingCompleted: true,
        initError: null,
        firstSegment: "transaction-form",
      }),
      true
    );
    assert.equal(
      isMainAppReadyForShareRoute({
        onboardingCompleted: null,
        initError: "SQLite init failed",
        firstSegment: "(tabs)",
      }),
      true
    );
  });

  it("defers unmatched share routing during onboarding and flushes once main app is ready", () => {
    const routerState = createDeferredFallbackRouter();

    // Immediate navigation when main app is already ready.
    assert.equal(routerState.onUnmatchedShare(true), true);
    assert.equal(routerState.hasDeferred(), false);

    // Multiple unmatched shares during onboarding defer without premature flush.
    assert.equal(routerState.onUnmatchedShare(false), false);
    assert.equal(routerState.hasDeferred(), true);
    assert.equal(routerState.onUnmatchedShare(false), false);
    assert.equal(routerState.flush(false, 2), false);
    assert.equal(routerState.hasDeferred(), true);

    // Flushes exactly once when main app becomes ready with pending items.
    assert.equal(routerState.flush(true, 2), true);
    assert.equal(routerState.hasDeferred(), false);
    assert.equal(routerState.flush(true, 2), false);

    // Clears deferred flag if queue is cleared before readiness.
    assert.equal(routerState.onUnmatchedShare(false), false);
    assert.equal(routerState.hasDeferred(), true);
    assert.equal(routerState.flush(true, 0), false);
    assert.equal(routerState.hasDeferred(), false);
  });

  it("resolves supported notification routes and defers/flushes onboarding taps cleanly (M10)", () => {
    assert.deepEqual(
      resolveSupportedNotificationRoute("/categories?tab=rules", "id1:100"),
      {
        dedupeKey: "id1:100",
        pathname: "/",
        params: { tab: "categories", expandRules: "1" },
      }
    );
    assert.deepEqual(
      resolveSupportedNotificationRoute("/categorize", "id2:200"),
      {
        dedupeKey: "id2:200",
        pathname: "/",
        params: { tab: "categories", expandRules: "1" },
      }
    );
    assert.deepEqual(
      resolveSupportedNotificationRoute("/?tab=categories", "id_home_cat:210"),
      {
        dedupeKey: "id_home_cat:210",
        pathname: "/",
        params: { tab: "categories", expandRules: "1" },
      }
    );
    assert.deepEqual(
      resolveSupportedNotificationRoute("/transactions", "id_tx:250"),
      {
        dedupeKey: "id_tx:250",
        pathname: "/transactions",
      }
    );
    assert.deepEqual(
      resolveSupportedNotificationRoute(
        "/transaction-form?mode=fallback",
        "id_fb:260",
        {
          fallback: {
            rawTitle: "IMG_42.png",
            reason: "Could not read",
            imageUri: "file:///cache/42.png",
          },
        }
      ),
      {
        dedupeKey: "id_fb:260",
        pathname: "/transaction-form",
        params: { mode: "fallback" },
        fallback: {
          rawTitle: "IMG_42.png",
          reason: "Could not read",
          imageUri: "file:///cache/42.png",
        },
      }
    );
    assert.equal(resolveSupportedNotificationRoute("/other", "id3:300"), null);
    assert.equal(resolveSupportedNotificationRoute(undefined, "id4:400"), null);

    const notifRouter = createDeferredNotificationRouter();
    const r1 = resolveSupportedNotificationRoute(
      "/categories?tab=rules",
      "rem:100"
    );
    const r2 = resolveSupportedNotificationRoute("/categorize", "rem:200");
    assert.ok(r1 && r2);

    // Immediate routing when main app is ready, deduplicating same dedupeKey.
    assert.deepEqual(notifRouter.onNotificationResponse(r1, true), r1);
    assert.equal(notifRouter.hasPending(), false);
    assert.equal(notifRouter.onNotificationResponse(r1, true), null);

    // Defers during onboarding/boot; newer tap replaces older deferred tap.
    assert.equal(notifRouter.onNotificationResponse(r2, false), null);
    assert.equal(notifRouter.hasPending(), true);
    const r3 = resolveSupportedNotificationRoute(
      "/categories?tab=rules",
      "rem:300"
    );
    assert.ok(r3);
    assert.equal(notifRouter.onNotificationResponse(r3, false), null);
    assert.equal(notifRouter.flush(false), null);
    assert.equal(notifRouter.hasPending(), true);

    // Flushes exactly once when main app becomes ready, then ignores duplicate delivery.
    assert.deepEqual(notifRouter.flush(true), r3);
    assert.equal(notifRouter.hasPending(), false);
    assert.equal(notifRouter.flush(true), null);
    assert.equal(notifRouter.onNotificationResponse(r3, true), null);
  });
});
