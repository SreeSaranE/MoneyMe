import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  formatMinorCurrency,
  formatSignedAmount,
  minorUnitsToEditableString,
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
});
