import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  parseGPayTitle,
  parseShareCandidates,
} from "@/features/parser/gpayParser";
import {
  buildTransactionFingerprint,
  normalizeEpochToMs,
  normalizeRecipientName,
  parseAmountToMinorUnits,
} from "@/features/parser/normalizer";

describe("normalizer utilities", () => {
  it("normalizes recipient names consistently", () => {
    assert.equal(normalizeRecipientName("  K M   STORES "), "k m stores");
    assert.equal(normalizeRecipientName("To K M STORES"), "k m stores");
    assert.equal(normalizeRecipientName("Paid to Zomato"), "zomato");
    assert.equal(normalizeRecipientName("Received from Rahul"), "rahul");
  });

  it("parses currency amounts to exact integer minor units without float drift", () => {
    assert.equal(parseAmountToMinorUnits("10.00"), 1000);
    assert.equal(parseAmountToMinorUnits("19.99"), 1999);
    assert.equal(parseAmountToMinorUnits("0.10"), 10);
    assert.equal(parseAmountToMinorUnits("500"), 50000);
    assert.equal(parseAmountToMinorUnits("99.5"), 9950);
    assert.equal(parseAmountToMinorUnits("1,250.50"), 125050);
    assert.equal(parseAmountToMinorUnits("1,23,456.75"), 12345675);
    assert.equal(parseAmountToMinorUnits("₹450.25"), 45025);

    assert.equal(parseAmountToMinorUnits("0"), null);
    assert.equal(parseAmountToMinorUnits("0.00"), null);
    assert.equal(parseAmountToMinorUnits("-10.00"), null);
    assert.equal(parseAmountToMinorUnits("10.123"), null);
    assert.equal(parseAmountToMinorUnits("abc"), null);
  });

  it("normalizes 10-digit and 13-digit epochs and rejects invalid ranges", () => {
    assert.equal(normalizeEpochToMs("1796369482"), 1796369482000);
    assert.equal(normalizeEpochToMs("1796369482000"), 1796369482000);
    assert.equal(normalizeEpochToMs("12345"), null);
    assert.equal(normalizeEpochToMs("0000000000"), null);
    assert.equal(normalizeEpochToMs("9999999999"), null);
  });

  it("builds deterministic fingerprints at second precision", () => {
    const fp1 = buildTransactionFingerprint({
      occurredAtMs: 1796369482000,
      amountMinor: 1000,
      direction: "debit",
      normalizedRecipient: "k m stores",
    });
    const fp2 = buildTransactionFingerprint({
      occurredAtMs: 1796369482999,
      amountMinor: 1000,
      direction: "debit",
      normalizedRecipient: "k m stores",
    });
    assert.equal(fp1, fp2);
    assert.equal(fp1, "v1:1796369482|1000|debit|k m stores");
  });
});

describe("parseGPayTitle", () => {
  it("parses the real Google Pay sample filename accurately", () => {
    const result = parseGPayTitle(
      "1796369482 - 10.00 To K M STORES on Google Pay.png"
    );
    assert.equal(result.ok, true);
    if (!result.ok) return;

    assert.equal(result.data.occurredAt, 1796369482000);
    assert.equal(result.data.amountMinor, 1000);
    assert.equal(result.data.currency, "INR");
    assert.equal(result.data.direction, "debit");
    assert.equal(result.data.recipientDisplayName, "K M STORES");
    assert.equal(result.data.recipientNormalizedName, "k m stores");
    assert.equal(result.data.strategy, "gpay_filename_v1");
    assert.equal(
      result.data.fingerprint,
      "v1:1796369482|1000|debit|k m stores"
    );
  });

  it("parses incoming (From) transactions with commas and jpg extension", () => {
    const result = parseGPayTitle(
      "1796369482 - 1,250.50 From RAHUL SHARMA on Google Pay.jpg"
    );
    assert.equal(result.ok, true);
    if (!result.ok) return;

    assert.equal(result.data.direction, "credit");
    assert.equal(result.data.amountMinor, 125050);
    assert.equal(result.data.recipientDisplayName, "RAHUL SHARMA");
    assert.equal(result.data.recipientNormalizedName, "rahul sharma");
  });

  it("parses 13-digit ms epoch, integer amount, and title without suffix", () => {
    const result = parseGPayTitle("1796369482000 - 500 To Zomato");
    assert.equal(result.ok, true);
    if (!result.ok) return;

    assert.equal(result.data.occurredAt, 1796369482000);
    assert.equal(result.data.amountMinor, 50000);
    assert.equal(result.data.recipientDisplayName, "Zomato");
  });

  it("handles hyphens inside recipient name, 1-decimal amounts, and URL encoding", () => {
    const result = parseGPayTitle(
      "/storage/emulated/0/Download/1796369482%20-%2099.5%20To%20Chai%20Point%20-%20Koramangala%20on%20Google%20Pay.png"
    );
    assert.equal(result.ok, true);
    if (!result.ok) return;

    assert.equal(result.data.amountMinor, 9950);
    assert.equal(result.data.recipientDisplayName, "Chai Point - Koramangala");
  });

  it("handles optional rupee symbol in filename", () => {
    const result = parseGPayTitle(
      "1796369482 - ₹19.99 To Coffee Day on Google Pay.webp"
    );
    assert.equal(result.ok, true);
    if (!result.ok) return;

    assert.equal(result.data.amountMinor, 1999);
    assert.equal(result.data.recipientDisplayName, "Coffee Day");
  });

  it("rejects non-GPay screenshots and malformed inputs cleanly", () => {
    for (const bad of [
      "",
      "   ",
      "Screenshot_20261204_130122.png",
      "IMG_20261204.jpg",
      "1796369482 - 0.00 To K M STORES on Google Pay.png",
      "123 - 10.00 To K M STORES on Google Pay.png",
    ]) {
      const result = parseGPayTitle(bad);
      assert.equal(result.ok, false, `Expected failure for "${bad}"`);
    }
  });
});

describe("parseShareCandidates", () => {
  it("falls back to meta.title or text when fileName is generic", () => {
    const result = parseShareCandidates([
      "shared_image.png",
      "1796369482 - 10.00 To K M STORES on Google Pay",
      null,
    ]);
    assert.equal(result.ok, true);
    if (!result.ok) return;

    assert.equal(result.data.amountMinor, 1000);
    assert.equal(result.data.recipientDisplayName, "K M STORES");
  });

  it("returns structured failure when no candidate matches", () => {
    const result = parseShareCandidates(["IMG_001.png", null, ""]);
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.rawTitle, "IMG_001.png");
  });
});
