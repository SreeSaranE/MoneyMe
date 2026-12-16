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
