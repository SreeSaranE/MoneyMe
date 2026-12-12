/**
 * Redirects incoming share-intent deep links so Expo Router never displays an
 * "Unmatched Route" screen when Android launches MoneyMe from the Share Sheet.
 */
export function redirectSystemPath({
  path,
  initial,
}: {
  path: string;
  initial: boolean;
}): string | null {
  try {
    if (!path) {
      return initial ? "/" : null;
    }

    const lower = path.toLowerCase();
    const isShareIntentPath =
      path.includes("dataUrl=") ||
      path.includes("ShareKey") ||
      lower.startsWith("content://") ||
      lower.startsWith("file://");

    if (isShareIntentPath) {
      return initial ? "/" : null;
    }

    return path;
  } catch {
    return initial ? "/" : null;
  }
}
