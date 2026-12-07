/**
 * Redirects incoming share-intent deep links to the root route so Expo Router
 * never displays an "Unmatched Route" screen when Android launches MoneyMe
 * from the Share Sheet.
 */
export function redirectSystemPath({
  path,
}: {
  path: string;
  initial: boolean;
}): string {
  if (path.includes("dataUrl=") || path.includes("ShareKey")) {
    return "/";
  }
  return path;
}
