export const MAX_USER_NAME_LENGTH = 40;

/**
 * Normalizes a user-entered display name by collapsing whitespace,
 * trimming edges, and capping length to MAX_USER_NAME_LENGTH.
 */
export function sanitizeUserName(raw: string | null | undefined): string {
  if (!raw) {
    return "";
  }
  return raw.replace(/\s+/g, " ").trim().slice(0, MAX_USER_NAME_LENGTH).trim();
}

/**
 * Formats the Home screen top bar greeting when a user name is set,
 * or returns null when unset so the UI falls back to the app brand.
 */
export function formatHomeGreeting(
  userName: string | null | undefined
): string | null {
  const clean = sanitizeUserName(userName);
  return clean.length > 0 ? `Hi! ${clean}` : null;
}
