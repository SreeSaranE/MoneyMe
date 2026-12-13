export type CategoryIconKey =
  | "utensils"
  | "shopping-basket"
  | "car"
  | "shopping-bag"
  | "zap"
  | "heart-pulse"
  | "film"
  | "arrow-left-right"
  | "tag"
  | "coffee"
  | "home"
  | "fuel"
  | "smartphone"
  | "wifi"
  | "graduation-cap"
  | "plane"
  | "gift"
  | "dumbbell"
  | "piggy-bank"
  | "briefcase"
  | "paw-print"
  | "music"
  | "book-open"
  | "wrench";

export interface CategoryIconOption {
  key: CategoryIconKey;
  label: string;
}

export const DEFAULT_CATEGORY_ICON: CategoryIconKey = "tag";

export const CATEGORY_ICON_OPTIONS: readonly CategoryIconOption[] = [
  { key: "utensils", label: "Food & Dining" },
  { key: "shopping-basket", label: "Groceries" },
  { key: "car", label: "Transport" },
  { key: "shopping-bag", label: "Shopping" },
  { key: "zap", label: "Bills & Utilities" },
  { key: "heart-pulse", label: "Health" },
  { key: "film", label: "Entertainment" },
  { key: "arrow-left-right", label: "Transfers" },
  { key: "tag", label: "General" },
  { key: "coffee", label: "Coffee & Snacks" },
  { key: "home", label: "Home & Rent" },
  { key: "fuel", label: "Fuel" },
  { key: "smartphone", label: "Mobile & Recharge" },
  { key: "wifi", label: "Internet & Subscriptions" },
  { key: "graduation-cap", label: "Education" },
  { key: "plane", label: "Travel" },
  { key: "gift", label: "Gifts" },
  { key: "dumbbell", label: "Fitness" },
  { key: "piggy-bank", label: "Savings" },
  { key: "briefcase", label: "Work" },
  { key: "paw-print", label: "Pets" },
  { key: "music", label: "Music" },
  { key: "book-open", label: "Books" },
  { key: "wrench", label: "Repairs" },
];

const VALID_ICON_KEYS = new Set<string>(
  CATEGORY_ICON_OPTIONS.map((option) => option.key)
);

export function isValidCategoryIconKey(
  icon: string | null | undefined
): icon is CategoryIconKey {
  if (typeof icon !== "string") {
    return false;
  }
  return VALID_ICON_KEYS.has(icon.trim().toLowerCase());
}

export function resolveCategoryIconKey(
  icon: string | null | undefined
): CategoryIconKey {
  if (typeof icon !== "string") {
    return DEFAULT_CATEGORY_ICON;
  }
  const normalized = icon.trim().toLowerCase();
  return VALID_ICON_KEYS.has(normalized)
    ? (normalized as CategoryIconKey)
    : DEFAULT_CATEGORY_ICON;
}
