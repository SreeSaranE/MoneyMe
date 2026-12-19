/**
 * Computes the vertical overlap (in DIPs) between a container's bottom edge
 * in window coordinates and the top edge of the visible software keyboard.
 * Returns 0 when Android's `adjustResize` has already shrunk the container
 * above the keyboard or when overlap is within 2 DIPs of rounding jitter.
 */
export function computeKeyboardOverlap(
  containerBottom: number,
  keyboardScreenY: number
): number {
  if (!Number.isFinite(containerBottom) || !Number.isFinite(keyboardScreenY)) {
    return 0;
  }
  const raw = Math.round(containerBottom - keyboardScreenY);
  return raw > 2 ? raw : 0;
}

/**
 * Computes the ToastBanner's `bottom` offset. When the keyboard is visible,
 * positions the toast 16 DIPs above the keyboard using only the measured
 * container overlap (so `adjustResize` screens don't double-count IME height).
 */
export function computeToastBottomOffset(params: {
  insetBottom: number;
  bottomOffset: number;
  keyboardVisible: boolean;
  keyboardOverlap: number;
}): number {
  if (!params.keyboardVisible) {
    return Math.max(params.insetBottom, 16) + params.bottomOffset;
  }
  const safeOverlap =
    Number.isFinite(params.keyboardOverlap) && params.keyboardOverlap > 0
      ? params.keyboardOverlap
      : 0;
  return safeOverlap + 16;
}
