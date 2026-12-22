import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  MASKED_AMOUNT_TEXT,
  formatBackupRecency,
  formatCompactInr,
  formatDateKeyShort,
  formatIndianInteger,
  formatMaskedCurrency,
  formatMaskedHeroAmount,
  formatMinorCurrency,
  formatShortTransactionDate,
  formatSignedAmount,
  formatTransactionDate,
  formatTrimmedCurrency,
  getTimeOfDayGreeting,
  minorUnitsToEditableString,
  splitMinorCurrency,
} from "@/utils/formatters";

describe("formatters", () => {
  it("formats INR minor units with Indian grouping", () => {
    assert.equal(formatMinorCurrency(0), "₹0.00");
    assert.equal(formatMinorCurrency(1000), "₹10.00");
    assert.equal(formatMinorCurrency(125050), "₹1,250.50");
    assert.equal(formatMinorCurrency(12345675), "₹1,23,456.75");
  });

  it("formats signed debit and credit amounts without double signs (L9)", () => {
    assert.equal(formatSignedAmount(1000, "debit"), "-₹10.00");
    assert.equal(formatSignedAmount(125050, "credit"), "+₹1,250.50");
    assert.equal(formatSignedAmount(-1000, "debit"), "-₹10.00");
    assert.equal(formatSignedAmount(-1000, "credit"), "+₹10.00");
    assert.equal(formatIndianInteger("-100"), "-100");
    assert.equal(formatIndianInteger("-125000"), "-1,25,000");
  });

  it("formats minor units cleanly for editable input fields", () => {
    assert.equal(minorUnitsToEditableString(1000), "10.00");
    assert.equal(minorUnitsToEditableString(1999), "19.99");
    assert.equal(minorUnitsToEditableString(5), "0.05");
  });

  it("formats compact INR, split currency, short dates, and greetings", () => {
    assert.equal(formatCompactInr(428050), "₹4,281");
    assert.equal(formatCompactInr(428049), "₹4,280");
    assert.equal(formatCompactInr(9999), "₹100");
    assert.equal(formatCompactInr(999950), "₹10K");
    assert.equal(
      formatCompactInr(9_999_950, { compactThresholdRupees: 100000 }),
      "₹1L"
    );
    assert.equal(formatCompactInr(1250000), "₹12.5K");
    assert.equal(
      formatCompactInr(821950, { signed: true, compactThresholdRupees: 1000 }),
      "+₹8.2K"
    );
    assert.equal(formatCompactInr(15000000), "₹1.5L");
    assert.equal(formatCompactInr(1200000000), "₹1.2Cr");

    assert.deepEqual(splitMinorCurrency(428050), {
      wholePart: "₹4,280",
      decimalPart: ".50",
    });
    assert.deepEqual(splitMinorCurrency(428050, "INR", { signed: true }), {
      wholePart: "+₹4,280",
      decimalPart: ".50",
    });
    assert.deepEqual(splitMinorCurrency(-428050, "INR", { signed: true }), {
      wholePart: "-₹4,280",
      decimalPart: ".50",
    });
    assert.deepEqual(splitMinorCurrency(0, "INR", { signed: true }), {
      wholePart: "₹0",
      decimalPart: ".00",
    });
    assert.deepEqual(splitMinorCurrency(Number.NaN, "INR", { signed: true }), {
      wholePart: "₹0",
      decimalPart: ".00",
    });

    const morning = new Date(2026, 11, 4, 9, 5, 0).getTime();
    const afternoon = new Date(2026, 11, 4, 13, 1, 0).getTime();
    const evening = new Date(2026, 11, 4, 20, 0, 0).getTime();
    assert.equal(formatShortTransactionDate(afternoon), "4 Dec, 1:01 PM");
    assert.equal(formatDateKeyShort("2026-12-15"), "15 Dec");
    assert.equal(formatDateKeyShort("2026-01-04"), "4 Jan");
    assert.equal(formatDateKeyShort("2026-13-01"), "2026-13-01");
    assert.equal(formatDateKeyShort("2026-00-10"), "2026-00-10");
    assert.equal(formatDateKeyShort("2026-05-32"), "2026-05-32");
    assert.equal(formatDateKeyShort("invalid"), "invalid");
    assert.equal(getTimeOfDayGreeting(morning), "Good morning");
    assert.equal(getTimeOfDayGreeting(afternoon), "Good afternoon");
    assert.equal(getTimeOfDayGreeting(evening), "Good evening");
  });

  it("handles INR rollovers, sub-rupee/zero signs, non-INR tiers, and non-finite inputs", () => {
    // INR rounding rollovers and threshold preservation
    assert.equal(formatCompactInr(9_994_900), "₹99.9K");
    assert.equal(formatCompactInr(9_995_000), "₹1L");
    assert.equal(formatCompactInr(999_499_900), "₹99.9L");
    assert.equal(formatCompactInr(999_500_000), "₹1Cr");
    assert.equal(
      formatCompactInr(9_995_000, { compactThresholdRupees: 100000 }),
      "₹99,950"
    );

    // Zero & sub-rupee signs
    assert.equal(formatCompactInr(0, { signed: true }), "₹0");
    assert.equal(formatCompactInr(50), "₹0.50");
    assert.equal(formatCompactInr(50, { signed: true }), "+₹0.50");
    assert.equal(formatCompactInr(-50, { signed: true }), "-₹0.50");

    // Non-INR K / M / B tiers and rollovers
    assert.equal(formatCompactInr(150_000_000, { currency: "USD" }), "USD 1.5M");
    assert.equal(formatCompactInr(99_995_000, { currency: "USD" }), "USD 1M");
    assert.equal(
      formatCompactInr(120_000_000_000, { currency: "USD" }),
      "USD 1.2B"
    );

    // Non-finite / invalid-date guards
    assert.equal(formatMinorCurrency(Number.NaN), "₹0.00");
    assert.equal(minorUnitsToEditableString(Number.POSITIVE_INFINITY), "0.00");
    assert.equal(formatCompactInr(Number.NaN, { signed: true }), "₹0");
    assert.equal(formatTransactionDate(Number.NaN), "—");
    assert.equal(formatShortTransactionDate(Number.POSITIVE_INFINITY), "—");
    assert.ok(
      ["Good morning", "Good afternoon", "Good evening"].includes(
        getTimeOfDayGreeting(Number.NaN)
      )
    );
    assert.ok(
      ["Good morning", "Good afternoon", "Good evening"].includes(
        getTimeOfDayGreeting(1e20)
      )
    );
  });

  it("masks formatted currency and hero amounts when hidden", () => {
    assert.equal(formatMaskedCurrency("₹1,250.50", false), "₹1,250.50");
    assert.equal(formatMaskedCurrency("₹1,250.50", true), MASKED_AMOUNT_TEXT);
    assert.equal(formatMaskedCurrency("+₹8.2K", true), MASKED_AMOUNT_TEXT);
    assert.equal(
      formatMaskedCurrency("USD 150.00", true, "USD"),
      "USD ••••"
    );

    assert.deepEqual(formatMaskedHeroAmount(428050, false), {
      wholePart: "₹4,280",
      decimalPart: ".50",
    });
    assert.deepEqual(formatMaskedHeroAmount(428050, true), {
      wholePart: MASKED_AMOUNT_TEXT,
      decimalPart: "",
    });
    assert.deepEqual(formatMaskedHeroAmount(428050, true, "USD"), {
      wholePart: "USD ••••",
      decimalPart: "",
    });
    assert.deepEqual(
      formatMaskedHeroAmount(428050, false, "INR", { signed: true }),
      {
        wholePart: "+₹4,280",
        decimalPart: ".50",
      }
    );
    assert.deepEqual(
      formatMaskedHeroAmount(428050, true, "INR", { signed: true }),
      {
        wholePart: MASKED_AMOUNT_TEXT,
        decimalPart: "",
      }
    );
  });

  it("formats backup recency across unset, invalid, today, yesterday, days, and date", () => {
    const now = new Date(2026, 11, 20, 14, 0, 0).getTime();
    assert.equal(formatBackupRecency(null, now), "Not backed up yet");
    assert.equal(formatBackupRecency(0, now), "Not backed up yet");
    assert.equal(formatBackupRecency(-1000, now), "Not backed up yet");
    assert.equal(formatBackupRecency(Number.NaN, now), "Not backed up yet");
    assert.equal(formatBackupRecency(1e20, now), "Not backed up yet");

    // Same calendar day and future clock skew
    const earlierToday = new Date(2026, 11, 20, 1, 15, 0).getTime();
    const futureSkew = new Date(2026, 11, 22, 9, 0, 0).getTime();
    assert.equal(formatBackupRecency(earlierToday, now), "Last backed up today");
    assert.equal(formatBackupRecency(futureSkew, now), "Last backed up today");

    // Yesterday even if <24h elapsed
    const lateYesterday = new Date(2026, 11, 19, 23, 55, 0).getTime();
    assert.equal(
      formatBackupRecency(lateYesterday, now),
      "Last backed up yesterday"
    );

    // 5 days ago
    const fiveDaysAgo = new Date(2026, 11, 15, 10, 0, 0).getTime();
    assert.equal(
      formatBackupRecency(fiveDaysAgo, now),
      "Last backed up 5 days ago"
    );

    // 30+ days ago shows calendar date
    const thirtyDaysAgo = new Date(2026, 10, 20, 10, 0, 0).getTime();
    assert.equal(
      formatBackupRecency(thirtyDaysAgo, now),
      "Last backed up 20 Nov 2026"
    );
  });

  it("formats trimmed currency by stripping .00 and normalizing signs", () => {
    assert.equal(formatTrimmedCurrency(0), "₹0");
    assert.equal(formatTrimmedCurrency(-0), "₹0");
    assert.equal(formatTrimmedCurrency(1845000), "₹18,450");
    assert.equal(formatTrimmedCurrency(22542), "₹225.42");
    assert.equal(formatTrimmedCurrency(-120000), "-₹1,200");
    assert.equal(formatTrimmedCurrency(-120050), "-₹1,200.50");
    assert.equal(
      formatTrimmedCurrency(1845000, "INR", { signed: true }),
      "+₹18,450"
    );
    assert.equal(
      formatTrimmedCurrency(0, "INR", { signed: true }),
      "₹0"
    );
    assert.equal(
      formatTrimmedCurrency(125000, "USD", { signed: true }),
      "+USD 1,250"
    );
    assert.equal(formatTrimmedCurrency(125075, "USD"), "USD 1,250.75");
    assert.equal(formatTrimmedCurrency(Number.NaN), "₹0");
  });
});
