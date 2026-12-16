import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  computeKeyboardOverlap,
  computeToastBottomOffset,
} from "@/utils/keyboardAvoidance";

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

  it("computes ToastBanner bottom offset cleanly across adjustResize and edge-to-edge keyboards", () => {
    // Keyboard closed -> respects safe-area inset and bottomOffset.
    assert.equal(
      computeToastBottomOffset({
        insetBottom: 24,
        bottomOffset: 84,
        keyboardVisible: false,
        keyboardOverlap: 0,
      }),
      108
    );
    assert.equal(
      computeToastBottomOffset({
        insetBottom: 0,
        bottomOffset: 84,
        keyboardVisible: false,
        keyboardOverlap: 0,
      }),
      100
    );

    // Keyboard open under adjustResize (overlap === 0) -> sits 16 DIPs above resized root bottom.
    assert.equal(
      computeToastBottomOffset({
        insetBottom: 24,
        bottomOffset: 84,
        keyboardVisible: true,
        keyboardOverlap: 0,
      }),
      16
    );

    // Keyboard open under edge-to-edge / iOS -> sits overlap + 16 DIPs above bottom edge.
    assert.equal(
      computeToastBottomOffset({
        insetBottom: 24,
        bottomOffset: 84,
        keyboardVisible: true,
        keyboardOverlap: 300,
      }),
      316
    );

    // Negative / non-finite overlap clamps safely to 16.
    assert.equal(
      computeToastBottomOffset({
        insetBottom: 24,
        bottomOffset: 84,
        keyboardVisible: true,
        keyboardOverlap: Number.NaN,
      }),
      16
    );
    assert.equal(
      computeToastBottomOffset({
        insetBottom: 24,
        bottomOffset: 84,
        keyboardVisible: true,
        keyboardOverlap: -50,
      }),
      16
    );
  });
});
