import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { computeKeyboardOverlap } from "@/utils/keyboardAvoidance";

describe("keyboardAvoidance", () => {
  it("computes post-layout keyboard overlap without double-padding adjustResize screens", () => {
    // Window already resized above keyboard (adjustResize) -> 0 overlap.
    assert.equal(computeKeyboardOverlap(540, 540), 0);
    assert.equal(computeKeyboardOverlap(536, 540), 0);

    // 1-2 DIP rounding jitter is ignored.
    assert.equal(computeKeyboardOverlap(541, 540), 0);
    assert.equal(computeKeyboardOverlap(542.4, 540), 0);

    // Edge-to-edge unresized container extends beneath keyboard -> exact overlap.
    assert.equal(computeKeyboardOverlap(840, 540), 300);
    assert.equal(computeKeyboardOverlap(840.6, 540), 301);

    // Non-finite inputs fail safely to 0.
    assert.equal(computeKeyboardOverlap(Number.NaN, 540), 0);
    assert.equal(computeKeyboardOverlap(840, Number.POSITIVE_INFINITY), 0);
  });
});
