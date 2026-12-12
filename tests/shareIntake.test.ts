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
