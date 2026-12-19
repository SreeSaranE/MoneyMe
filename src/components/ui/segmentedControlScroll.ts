export type InitialScrollPosition = "start" | "end";

export interface SegmentedScrollConfig {
  initialScrollPosition: InitialScrollPosition;
  scrollable: boolean;
}

export interface SegmentedScrollController {
  onContainerLayout: (width: number) => number | null;
  onContentSizeChange: (width: number) => number | null;
  onUserInteract: () => void;
  onConfigChange: (config: SegmentedScrollConfig) => number | null;
  requestScrollToEnd: () => number | null;
  getPendingEndScrollOffset: () => number | null;
}

export function computeEndScrollOffset(
  contentWidth: number,
  containerWidth: number
): number | null {
  if (
    !Number.isFinite(contentWidth) ||
    !Number.isFinite(containerWidth) ||
    contentWidth <= 0 ||
    containerWidth <= 0
  ) {
    return null;
  }
  return Math.max(0, Math.ceil(contentWidth - containerWidth));
}

export function createSegmentedScrollController(
  initial: SegmentedScrollConfig
): SegmentedScrollController {
  let initialScrollPosition = initial.initialScrollPosition;
  let scrollable = initial.scrollable;
  let containerWidth = 0;
  let contentWidth = 0;
  let pinnedToEnd = initialScrollPosition === "end";

  function getPendingEndScrollOffset(): number | null {
    if (!scrollable || initialScrollPosition !== "end" || !pinnedToEnd) {
      return null;
    }
    return computeEndScrollOffset(contentWidth, containerWidth);
  }

  return {
    onContainerLayout(width) {
      containerWidth = Number.isFinite(width) && width > 0 ? width : 0;
      return getPendingEndScrollOffset();
    },

    onContentSizeChange(width) {
      contentWidth = Number.isFinite(width) && width > 0 ? width : 0;
      return getPendingEndScrollOffset();
    },

    onUserInteract() {
      pinnedToEnd = false;
    },

    onConfigChange(next) {
      const prevScrollable = scrollable;
      const prevPosition = initialScrollPosition;
      scrollable = next.scrollable;
      initialScrollPosition = next.initialScrollPosition;

      if (!scrollable) {
        containerWidth = 0;
        contentWidth = 0;
        pinnedToEnd = initialScrollPosition === "end";
        return null;
      }

      if (!prevScrollable || prevPosition !== initialScrollPosition) {
        pinnedToEnd = initialScrollPosition === "end";
      }

      return getPendingEndScrollOffset();
    },

    requestScrollToEnd() {
      pinnedToEnd = initialScrollPosition === "end";
      return getPendingEndScrollOffset();
    },

    getPendingEndScrollOffset,
  };
}
