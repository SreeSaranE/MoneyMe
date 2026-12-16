import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  parseGPayTitle,
  parseShareCandidates,
} from "@/features/parser/gpayParser";
import {
  buildTransactionFingerprint,
  cleanRecipientDisplayName,
  normalizeEpochToMs,
  normalizeRecipientName,
  parseAmountToMinorUnits,
} from "@/features/parser/normalizer";

describe("normalizer utilities", () => {
  it("normalizes recipient whitespace and casing idempotently without stripping merchant prefixes", () => {
    assert.equal(normalizeRecipientName("  K M   STORES "), "k m stores");
    assert.equal(normalizeRecipientName("To K M STORES"), "to k m stores");
    assert.equal(normalizeRecipientName("Paid to Zomato"), "paid to zomato");
    assert.equal(
      normalizeRecipientName("Received from Rahul"),
      "received from rahul"
    );

    const samples = [
      "From Scratch Bakery",
      "To Go Coffee",
      "Paid to Win",
      "Received from Nature",
      "  From   Scratch  Bakery ",
    ];
    for (const sample of samples) {
      const cleanedOnce = cleanRecipientDisplayName(sample);
      const cleanedTwice = cleanRecipientDisplayName(cleanedOnce);
      assert.equal(cleanedTwice, cleanedOnce);

      const normalizedOnce = normalizeRecipientName(sample);
      const normalizedTwice = normalizeRecipientName(cleanedOnce);
      assert.equal(normalizedTwice, normalizedOnce);
    }

    assert.equal(
      cleanRecipientDisplayName("  From   Scratch Bakery "),
      "From Scratch Bakery"
    );
    assert.equal(cleanRecipientDisplayName("To Go Coffee"), "To Go Coffee");
    assert.equal(cleanRecipientDisplayName("Paid to Win"), "Paid to Win");
    assert.equal(
      cleanRecipientDisplayName("Received from Nature"),
      "Received from Nature"
    );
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
    assert.equal(parseAmountToMinorUnits("Rs. 1,00,00,000"), 1000000000);
    assert.equal(parseAmountToMinorUnits("INR 1,250"), 125000);

    assert.equal(parseAmountToMinorUnits("0"), null);
    assert.equal(parseAmountToMinorUnits("0.00"), null);
    assert.equal(parseAmountToMinorUnits("-10.00"), null);
    assert.equal(parseAmountToMinorUnits("10.123"), null);
    assert.equal(parseAmountToMinorUnits("abc"), null);
    assert.equal(parseAmountToMinorUnits("1,,000"), null);
    assert.equal(parseAmountToMinorUnits(",50"), null);
    assert.equal(parseAmountToMinorUnits("1,2,3.45"), null);
    assert.equal(parseAmountToMinorUnits("10,"), null);
    assert.equal(parseAmountToMinorUnits(".50"), null);
    assert.equal(parseAmountToMinorUnits("10."), null);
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
      "1796369482 - 10.00 To on Google Pay.png",
      "1796369482 - 10.00 To .png",
      "1796369482 - 10.00 To on Google Pay (1).png",
    ]) {
      const result = parseGPayTitle(bad);
      assert.equal(result.ok, false, `Expected failure for "${bad}"`);
    }
  });

  it("handles slashes in merchant names, SAF %2F URIs, stray percent signs, and duplicate copy suffixes", () => {
    const msMerchant = parseGPayTitle(
      "1796369482 - 250.00 To M/S SHARMA TRADERS on Google Pay.png"
    );
    assert.equal(msMerchant.ok, true);
    if (!msMerchant.ok) return;
    assert.equal(msMerchant.data.recipientDisplayName, "M/S SHARMA TRADERS");

    const store247 = parseGPayTitle(
      "/storage/emulated/0/Download/1796369482 - 75.00 To 24/7 STORE on Google Pay.png"
    );
    assert.equal(store247.ok, true);
    if (!store247.ok) return;
    assert.equal(store247.data.recipientDisplayName, "24/7 STORE");

    const safUri = parseGPayTitle(
      "content://com.android.externalstorage.documents/document/primary%3ADownload%2F1796369482%20-%2010.00%20To%20K%20M%20STORES%20on%20Google%20Pay.png"
    );
    assert.equal(safUri.ok, true);
    if (!safUri.ok) return;
    assert.equal(safUri.data.recipientDisplayName, "K M STORES");

    const strayPercent = parseGPayTitle(
      "1796369482%20-%2010.00%20To%20100% FRESH%20MART%20on%20Google%20Pay.png"
    );
    assert.equal(strayPercent.ok, true);
    if (!strayPercent.ok) return;
    assert.equal(strayPercent.data.recipientDisplayName, "100% FRESH MART");

    const original = parseGPayTitle(
      "1796369482 - 10.00 To K M STORES on Google Pay.png"
    );
    const copySuffix = parseGPayTitle(
      "1796369482 - 10.00 To K M STORES on Google Pay (1).png"
    );
    assert.equal(original.ok && copySuffix.ok, true);
    if (!original.ok || !copySuffix.ok) return;
    assert.equal(copySuffix.data.recipientDisplayName, "K M STORES");
    assert.equal(copySuffix.data.fingerprint, original.data.fingerprint);

    const shopWithNumber = parseGPayTitle(
      "1796369482 - 10.00 To Shop (2) on Google Pay.png"
    );
    assert.equal(shopWithNumber.ok, true);
    if (!shopWithNumber.ok) return;
    assert.equal(shopWithNumber.data.recipientDisplayName, "Shop (2)");

    const epochAncestorDir = parseGPayTitle(
      "/storage/emulated/0/1700000000-exports/1796369482 - 10.00 To M/S K M STORES on Google Pay.png"
    );
    assert.equal(epochAncestorDir.ok, true);
    if (!epochAncestorDir.ok) return;
    assert.equal(epochAncestorDir.data.recipientDisplayName, "M/S K M STORES");

    const adjacentInvalidPct = parseGPayTitle(
      "1796369482%20-%2010.00%20To%2050%AF%20Store%20on%20Google%20Pay.png"
    );
    assert.equal(adjacentInvalidPct.ok, true);
    if (!adjacentInvalidPct.ok) return;
    assert.equal(adjacentInvalidPct.data.recipientDisplayName, "50%AF Store");

    const phoneColonMerchant = parseGPayTitle(
      "/storage/emulated/0/Download/1796369482 - 500.00 To Phone:1234567890 - 9 To 5 Store on Google Pay.png"
    );
    assert.equal(phoneColonMerchant.ok, true);
    if (!phoneColonMerchant.ok) return;
    assert.equal(phoneColonMerchant.data.occurredAt, 1796369482000);
    assert.equal(phoneColonMerchant.data.amountMinor, 50000);
    assert.equal(phoneColonMerchant.data.direction, "debit");
    assert.equal(
      phoneColonMerchant.data.recipientDisplayName,
      "Phone:1234567890 - 9 To 5 Store"
    );

    const phoneColonStopShop = parseGPayTitle(
      "/storage/emulated/0/Download/1796369482 - 10.00 To Phone:9876543210 - 1 Stop Shop on Google Pay.png"
    );
    assert.equal(phoneColonStopShop.ok, true);
    if (!phoneColonStopShop.ok) return;
    assert.equal(phoneColonStopShop.data.occurredAt, 1796369482000);
    assert.equal(phoneColonStopShop.data.amountMinor, 1000);
    assert.equal(
      phoneColonStopShop.data.recipientDisplayName,
      "Phone:9876543210 - 1 Stop Shop"
    );

    const refSlashMerchant = parseGPayTitle(
      "/storage/emulated/0/Download/1796369482 - 500.00 To Ref/1234567890 - 9 To 5 Store on Google Pay.png"
    );
    assert.equal(refSlashMerchant.ok, true);
    if (!refSlashMerchant.ok) return;
    assert.equal(refSlashMerchant.data.amountMinor, 50000);
    assert.equal(
      refSlashMerchant.data.recipientDisplayName,
      "Ref/1234567890 - 9 To 5 Store"
    );

    const safPhoneColon = parseGPayTitle(
      "content://com.android.externalstorage.documents/document/primary%3A1796369482%20-%2010.00%20To%20Phone%3A9876543210%20-%201%20Stop%20Shop%20on%20Google%20Pay.png"
    );
    assert.equal(safPhoneColon.ok, true);
    if (!safPhoneColon.ok) return;
    assert.equal(safPhoneColon.data.occurredAt, 1796369482000);
    assert.equal(safPhoneColon.data.amountMinor, 1000);
    assert.equal(
      safPhoneColon.data.recipientDisplayName,
      "Phone:9876543210 - 1 Stop Shop"
    );
  });

  it("rejects adversarial whitespace inputs in linear time without backtracking", () => {
    const start = Date.now();
    const res = parseGPayTitle(
      `1796369482 - 10.00 To a${" ".repeat(50000)}on Google Pay!`
    );
    const elapsedMs = Date.now() - start;
    assert.equal(res.ok, true);
    assert.ok(elapsedMs < 100, `Expected < 100ms, took ${elapsedMs}ms`);
  });

  it("parses requested money from you (debit) and you requested money from (credit) formats", () => {
    const sample = parseGPayTitle(
      "1796430745 - 900.00 Zerodha Broking Ltd requested money from you on Google Pay.png"
    );
    assert.equal(sample.ok, true);
    if (!sample.ok) return;
    assert.equal(sample.data.occurredAt, 1796430745000);
    assert.equal(sample.data.amountMinor, 90000);
    assert.equal(sample.data.direction, "debit");
    assert.equal(sample.data.recipientDisplayName, "Zerodha Broking Ltd");
    assert.equal(sample.data.recipientNormalizedName, "zerodha broking ltd");
    assert.equal(sample.data.strategy, "gpay_requested_v1");
    assert.equal(
      sample.data.fingerprint,
      "v1:1796430745|90000|debit|zerodha broking ltd"
    );

    const encodedPath = parseGPayTitle(
      "/storage/emulated/0/Download/1796430745%20-%20₹1,250.50%20M/S%20Zerodha%20requested%20money%20from%20you%20on%20Google%20Pay%20(1).png"
    );
    assert.equal(encodedPath.ok, true);
    if (!encodedPath.ok) return;
    assert.equal(encodedPath.data.amountMinor, 125050);
    assert.equal(encodedPath.data.direction, "debit");
    assert.equal(encodedPath.data.recipientDisplayName, "M/S Zerodha");

    const shortForm = parseGPayTitle(
      "1796430745 - 450 Zerodha Broking Ltd requested from you on Google Pay.jpg"
    );
    assert.equal(shortForm.ok, true);
    if (!shortForm.ok) return;
    assert.equal(shortForm.data.amountMinor, 45000);
    assert.equal(shortForm.data.direction, "debit");
    assert.equal(shortForm.data.recipientDisplayName, "Zerodha Broking Ltd");

    const outgoingReq = parseGPayTitle(
      "1796430745 - 900.00 You requested money from RAHUL SHARMA on Google Pay.png"
    );
    assert.equal(outgoingReq.ok, true);
    if (!outgoingReq.ok) return;
    assert.equal(outgoingReq.data.amountMinor, 90000);
    assert.equal(outgoingReq.data.direction, "credit");
    assert.equal(outgoingReq.data.recipientDisplayName, "RAHUL SHARMA");
    assert.equal(outgoingReq.data.strategy, "gpay_requested_v1");

    const bareTitle = parseGPayTitle(
      "1796430745 - 900.00 Zerodha Broking Ltd requested money from you"
    );
    assert.equal(bareTitle.ok, true);
    if (!bareTitle.ok) return;
    assert.equal(bareTitle.data.direction, "debit");
    assert.equal(bareTitle.data.recipientDisplayName, "Zerodha Broking Ltd");

    for (const bad of [
      "1796430745 - 900.00 requested money from you on Google Pay.png",
      "1796430745 - 900.00 You requested money from on Google Pay.png",
      "1796430745 - 900.00 You requested money from you on Google Pay.png",
    ]) {
      const res = parseGPayTitle(bad);
      assert.equal(res.ok, false, `Expected failure for "${bad}"`);
    }

    const start = Date.now();
    const adv = parseGPayTitle(
      `1796430745 - 900.00 a${" ".repeat(50000)}requested money from you!`
    );
    const elapsedMs = Date.now() - start;
    assert.equal(adv.ok, false);
    assert.ok(elapsedMs < 100, `Expected < 100ms, took ${elapsedMs}ms`);
  });

  it("preserves legitimate merchant names starting with To, From, Paid to, or Received from", () => {
    const debitFrom = parseGPayTitle(
      "1796369482 - 10.00 To From Scratch Bakery on Google Pay.png"
    );
    assert.equal(debitFrom.ok, true);
    if (!debitFrom.ok) return;
    assert.equal(debitFrom.data.direction, "debit");
    assert.equal(debitFrom.data.recipientDisplayName, "From Scratch Bakery");
    assert.equal(debitFrom.data.recipientNormalizedName, "from scratch bakery");

    const debitTo = parseGPayTitle(
      "1796369482 - 10.00 To To Go Coffee on Google Pay.png"
    );
    assert.equal(debitTo.ok, true);
    if (!debitTo.ok) return;
    assert.equal(debitTo.data.direction, "debit");
    assert.equal(debitTo.data.recipientDisplayName, "To Go Coffee");
    assert.equal(debitTo.data.recipientNormalizedName, "to go coffee");

    const creditFrom = parseGPayTitle(
      "1796369482 - 25.00 From From Farm Co on Google Pay.png"
    );
    assert.equal(creditFrom.ok, true);
    if (!creditFrom.ok) return;
    assert.equal(creditFrom.data.direction, "credit");
    assert.equal(creditFrom.data.recipientDisplayName, "From Farm Co");
    assert.equal(creditFrom.data.recipientNormalizedName, "from farm co");

    const requestedFrom = parseGPayTitle(
      "1796369482 - 50.00 You requested money from From Scratch Bakery on Google Pay.png"
    );
    assert.equal(requestedFrom.ok, true);
    if (!requestedFrom.ok) return;
    assert.equal(requestedFrom.data.direction, "credit");
    assert.equal(requestedFrom.data.recipientDisplayName, "From Scratch Bakery");
    assert.equal(
      requestedFrom.data.recipientNormalizedName,
      "from scratch bakery"
    );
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
