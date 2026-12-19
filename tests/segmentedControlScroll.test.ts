import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  computeEndScrollOffset,
  createSegmentedScrollController,
} from "@/components/ui/segmentedControlScroll";

describe("segmentedControlScroll", () => {
  it("computes end scroll offsets safely across invalid, fitting, and overflowing widths", () => {
    assert.equal(computeEndScrollOffset(0, 320), null);
    assert.equal(computeEndScrollOffset(480, 0), null);
    assert.equal(computeEndScrollOffset(-10, 320), null);
    assert.equal(computeEndScrollOffset(480, -20), null);
    assert.equal(computeEndScrollOffset(Number.NaN, 320), null);
    assert.equal(computeEndScrollOffset(480, Number.POSITIVE_INFINITY), null);

    assert.equal(computeEndScrollOffset(280, 320), 0);
    assert.equal(computeEndScrollOffset(320, 320), 0);
    assert.equal(computeEndScrollOffset(480.2, 320), 161);
  });

  it("scrolls to end whether content size fires before or after container layout", () => {
    const contentFirst = createSegmentedScrollController({
      initialScrollPosition: "end",
      scrollable: true,
    });
    assert.equal(contentFirst.onContentSizeChange(520), null);
    assert.equal(contentFirst.onContainerLayout(340), 180);

    const layoutFirst = createSegmentedScrollController({
      initialScrollPosition: "end",
      scrollable: true,
    });
    assert.equal(layoutFirst.onContainerLayout(340), null);
    assert.equal(layoutFirst.onContentSizeChange(520), 180);
  });

  it("keeps scrolling to end when months grow from fitting (4) to overflowing (5+)", () => {
    const controller = createSegmentedScrollController({
      initialScrollPosition: "end",
      scrollable: true,
    });

    assert.equal(controller.onContainerLayout(360), null);
    // 4 months fit cleanly without overflow.
    assert.equal(controller.onContentSizeChange(340), 0);
    // 5th month overflows; must NOT be locked out by the earlier non-overflow event.
    assert.equal(controller.onContentSizeChange(430), 70);
    // 6th month grows further while still pinned.
    assert.equal(controller.onContentSizeChange(515.4), 156);
  });

  it("unpins on user interaction and re-pins on requestScrollToEnd", () => {
    const controller = createSegmentedScrollController({
      initialScrollPosition: "end",
      scrollable: true,
    });

    controller.onContainerLayout(340);
    assert.equal(controller.onContentSizeChange(520), 180);

    controller.onUserInteract();
    assert.equal(controller.onContentSizeChange(600), null);
    assert.equal(controller.onContainerLayout(320), null);
    assert.equal(controller.getPendingEndScrollOffset(), null);

    // Re-entering Summary re-pins and immediately returns latest overflow offset.
    assert.equal(controller.requestScrollToEnd(), 280);

    // If widths are still unmeasured, requestScrollToEnd defers until both fire.
    const unmeasured = createSegmentedScrollController({
      initialScrollPosition: "end",
      scrollable: true,
    });
    unmeasured.onUserInteract();
    assert.equal(unmeasured.requestScrollToEnd(), null);
    assert.equal(unmeasured.onContentSizeChange(500), null);
    assert.equal(unmeasured.onContainerLayout(300), 200);
  });

  it("resets measured widths when scrollable toggles off and back on", () => {
    const controller = createSegmentedScrollController({
      initialScrollPosition: "end",
      scrollable: true,
    });

    controller.onContainerLayout(340);
    assert.equal(controller.onContentSizeChange(520), 180);
    controller.onUserInteract();

    // Toggling off clears cached widths and returns null.
    assert.equal(
      controller.onConfigChange({
        initialScrollPosition: "end",
        scrollable: false,
      }),
      null
    );
    assert.equal(controller.getPendingEndScrollOffset(), null);

    // Toggling back on re-pins and waits for fresh measurements.
    assert.equal(
      controller.onConfigChange({
        initialScrollPosition: "end",
        scrollable: true,
      }),
      null
    );
    assert.equal(controller.onContentSizeChange(480), null);
    assert.equal(controller.onContainerLayout(320), 160);
  });

  it("never returns an end scroll offset when initialScrollPosition is start", () => {
    const controller = createSegmentedScrollController({
      initialScrollPosition: "start",
      scrollable: true,
    });

    assert.equal(controller.onContainerLayout(320), null);
    assert.equal(controller.onContentSizeChange(640), null);
    assert.equal(controller.requestScrollToEnd(), null);
    assert.equal(controller.getPendingEndScrollOffset(), null);
  });
});
