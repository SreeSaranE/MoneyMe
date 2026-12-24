import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  computeDigitRollTransition,
  computeResponsiveFontScale,
  tokenizeFormattedNumber,
} from "@/utils/numberFlowTokens";

describe("numberFlowTokens", () => {
  it("tokenizes formatted INR amounts with stable place-value keys", () => {
    assert.deepEqual(tokenizeFormattedNumber("₹0"), [
      { kind: "symbol", key: "currency", char: "₹" },
      { kind: "digit", key: "int-0", digit: 0, char: "0" },
    ]);

    assert.deepEqual(tokenizeFormattedNumber("₹10"), [
      { kind: "symbol", key: "currency", char: "₹" },
      { kind: "digit", key: "int-1", digit: 1, char: "1" },
      { kind: "digit", key: "int-0", digit: 0, char: "0" },
    ]);

    const t950 = tokenizeFormattedNumber("₹950");
    const t1050 = tokenizeFormattedNumber("₹1,050");

    assert.deepEqual(t950.slice(-3), t1050.slice(-3).map((tok, idx) =>
      idx === 0 ? { kind: "digit", key: "int-2", digit: 9, char: "9" } : tok
    ));
    assert.deepEqual(
      t1050.map((t) => t.key),
      ["currency", "int-3", "comma-0", "int-2", "int-1", "int-0"]
    );

    assert.deepEqual(tokenizeFormattedNumber("₹1,25,000.50"), [
      { kind: "symbol", key: "currency", char: "₹" },
      { kind: "digit", key: "int-5", digit: 1, char: "1" },
      { kind: "symbol", key: "comma-1", char: "," },
      { kind: "digit", key: "int-4", digit: 2, char: "2" },
      { kind: "digit", key: "int-3", digit: 5, char: "5" },
      { kind: "symbol", key: "comma-0", char: "," },
      { kind: "digit", key: "int-2", digit: 0, char: "0" },
      { kind: "digit", key: "int-1", digit: 0, char: "0" },
      { kind: "digit", key: "int-0", digit: 0, char: "0" },
      { kind: "symbol", key: "decimal", char: "." },
      { kind: "digit", key: "frac-0", digit: 5, char: "5" },
      { kind: "digit", key: "frac-1", digit: 0, char: "0" },
    ]);

    assert.deepEqual(tokenizeFormattedNumber("-₹1,200"), [
      { kind: "symbol", key: "sign", char: "-" },
      { kind: "symbol", key: "currency", char: "₹" },
      { kind: "digit", key: "int-3", digit: 1, char: "1" },
      { kind: "symbol", key: "comma-0", char: "," },
      { kind: "digit", key: "int-2", digit: 2, char: "2" },
      { kind: "digit", key: "int-1", digit: 0, char: "0" },
      { kind: "digit", key: "int-0", digit: 0, char: "0" },
    ]);

    assert.deepEqual(tokenizeFormattedNumber("+₹500.25"), [
      { kind: "symbol", key: "sign", char: "+" },
      { kind: "symbol", key: "currency", char: "₹" },
      { kind: "digit", key: "int-2", digit: 5, char: "5" },
      { kind: "digit", key: "int-1", digit: 0, char: "0" },
      { kind: "digit", key: "int-0", digit: 0, char: "0" },
      { kind: "symbol", key: "decimal", char: "." },
      { kind: "digit", key: "frac-0", digit: 2, char: "2" },
      { kind: "digit", key: "frac-1", digit: 5, char: "5" },
    ]);
  });

  it("computes directional digit roll and wrap-around slots accurately", () => {
    // Unchanged
    assert.deepEqual(computeDigitRollTransition(4, 4, 1), {
      fromSlot: 4,
      toSlot: 4,
      settleSlot: 4,
    });

    // Increasing without wrap
    assert.deepEqual(computeDigitRollTransition(2, 7, 1), {
      fromSlot: 2,
      toSlot: 7,
      settleSlot: 7,
    });

    // Increasing with wrap (9 -> 0, 8 -> 2)
    assert.deepEqual(computeDigitRollTransition(9, 0, 1), {
      fromSlot: 9,
      toSlot: 10,
      settleSlot: 0,
    });
    assert.deepEqual(computeDigitRollTransition(8, 2, 0), {
      fromSlot: 8,
      toSlot: 12,
      settleSlot: 2,
    });

    // Decreasing without wrap
    assert.deepEqual(computeDigitRollTransition(7, 2, -1), {
      fromSlot: 7,
      toSlot: 2,
      settleSlot: 2,
    });

    // Decreasing with wrap (0 -> 9, 2 -> 8)
    assert.deepEqual(computeDigitRollTransition(0, 9, -1), {
      fromSlot: 10,
      toSlot: 9,
      settleSlot: 9,
    });
    assert.deepEqual(computeDigitRollTransition(2, 8, -1), {
      fromSlot: 12,
      toSlot: 8,
      settleSlot: 8,
    });
  });

  it("computes responsive font scale clamped to minScale", () => {
    assert.equal(computeResponsiveFontScale(5, 300, 38), 1);
    assert.equal(computeResponsiveFontScale(10, 0, 38), 1);
    assert.equal(computeResponsiveFontScale(0, 300, 38), 1);
    assert.equal(computeResponsiveFontScale(12, 200, 38), 200 / (12 * 38 * 0.58));
    assert.equal(computeResponsiveFontScale(24, 200, 38, 0.6), 0.6);
  });
});
