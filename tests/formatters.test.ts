import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  formatCompactInr,
  formatMinorCurrency,
  formatShortTransactionDate,
  formatSignedAmount,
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

  it("formats signed debit and credit amounts", () => {
    assert.equal(formatSignedAmount(1000, "debit"), "-₹10.00");
    assert.equal(formatSignedAmount(125050, "credit"), "+₹1,250.50");
  });

  it("formats minor units cleanly for editable input fields", () => {
    assert.equal(minorUnitsToEditableString(1000), "10.00");
    assert.equal(minorUnitsToEditableString(1999), "19.99");
    assert.equal(minorUnitsToEditableString(5), "0.05");
  });

  it("formats compact INR, split currency, short dates, and greetings", () => {
    assert.equal(formatCompactInr(428050), "₹4,280");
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

    const morning = new Date(2026, 11, 4, 9, 5, 0).getTime();
    const afternoon = new Date(2026, 11, 4, 13, 1, 0).getTime();
    const evening = new Date(2026, 11, 4, 20, 0, 0).getTime();
    assert.equal(formatShortTransactionDate(afternoon), "4 Dec, 1:01 PM");
    assert.equal(getTimeOfDayGreeting(morning), "Good morning");
    assert.equal(getTimeOfDayGreeting(afternoon), "Good afternoon");
    assert.equal(getTimeOfDayGreeting(evening), "Good evening");
  });
});
