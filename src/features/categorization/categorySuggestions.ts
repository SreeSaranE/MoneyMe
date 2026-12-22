import type { CategoryRecord, TransactionWithDetails } from "@/data/db/types";
import {
  DEFAULT_CATEGORY_ICON,
  getCategoryIconOption,
  resolveCategoryIconKey,
} from "@/features/categorization/categoryIcons";
import type { CashflowDirection } from "@/features/parser/types";

export interface RankedCategorySuggestion {
  category: CategoryRecord;
  matchScore: number;
  usageCount: number;
}

function tokenize(raw: string | null | undefined): string[] {
  if (!raw) {
    return [];
  }
  return raw
    .trim()
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 2);
}

function tokenizeWords(raw: string): string[] {
  return raw
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 0);
}

/**
 * Counts how many transactions use each category id.
 * Skips uncategorized rows and self-transfers.
 */
export function buildCategoryUsageMap(
  transactions: readonly Pick<
    TransactionWithDetails,
    "categoryId" | "direction"
  >[],
  direction?: CashflowDirection
): Map<number, number> {
  const usage = new Map<number, number>();
  for (const tx of transactions) {
    if (tx.categoryId === null || tx.direction === "transfer") {
      continue;
    }
    if (direction !== undefined && tx.direction !== direction) {
      continue;
    }
    usage.set(tx.categoryId, (usage.get(tx.categoryId) ?? 0) + 1);
  }
  return usage;
}

function scoreCategoryForTokens(
  category: CategoryRecord,
  tokens: readonly string[]
): number {
  if (tokens.length === 0) {
    return 0;
  }

  const nameWords = tokenizeWords(category.name);
  const iconKey = resolveCategoryIconKey(category.icon);
  const iconOption =
    iconKey !== DEFAULT_CATEGORY_ICON ? getCategoryIconOption(iconKey) : undefined;
  const iconLabelWords = iconOption ? tokenizeWords(iconOption.label) : [];
  const iconKeywords = iconOption
    ? iconOption.keywords.map((raw) => {
        const lower = raw.toLowerCase();
        return { raw: lower, words: tokenizeWords(lower) };
      })
    : [];

  let total = 0;

  for (const token of tokens) {
    const allowSubstring = token.length >= 3;
    let best = 0;

    for (const word of nameWords) {
      if (word === token) {
        if (100 > best) best = 100;
      } else if (word.startsWith(token)) {
        if (65 > best) best = 65;
      } else if (allowSubstring && word.includes(token)) {
        if (25 > best) best = 25;
      }
    }

    if (iconOption && best < 85) {
      for (const kw of iconKeywords) {
        if (kw.raw === token) {
          if (85 > best) best = 85;
          break;
        }
        if (kw.raw.startsWith(token)) {
          if (55 > best) best = 55;
        } else {
          for (const kwWord of kw.words) {
            if (kwWord === token) {
              if (85 > best) best = 85;
            } else if (kwWord.startsWith(token)) {
              if (55 > best) best = 55;
            }
          }
          if (allowSubstring && kw.raw.includes(token)) {
            if (20 > best) best = 20;
          }
        }
      }

      if (best < 85) {
        for (const labelWord of iconLabelWords) {
          if (labelWord === token) {
            if (85 > best) best = 85;
          } else if (labelWord.startsWith(token)) {
            if (55 > best) best = 55;
          } else if (allowSubstring && labelWord.includes(token)) {
            if (20 > best) best = 20;
          }
        }
      }
    }

    total += best;
  }

  return total;
}

/**
 * Ranks categories for a merchant offline using name/icon keyword matching,
 * breaking ties by usage frequency, category name, and id.
 */
export function rankCategoriesForMerchant(params: {
  categories: readonly CategoryRecord[];
  merchantName?: string | null;
  usageByCategoryId?: ReadonlyMap<number, number>;
}): RankedCategorySuggestion[] {
  const tokens = tokenize(params.merchantName);
  const ranked: RankedCategorySuggestion[] = params.categories.map(
    (category) => ({
      category,
      matchScore: scoreCategoryForTokens(category, tokens),
      usageCount: params.usageByCategoryId?.get(category.id) ?? 0,
    })
  );

  ranked.sort(
    (a, b) =>
      b.matchScore - a.matchScore ||
      b.usageCount - a.usageCount ||
      a.category.name.localeCompare(b.category.name) ||
      a.category.id - b.category.id
  );

  return ranked;
}

/**
 * Returns up to `limit` categories that actually matched keywords in `merchantName`.
 */
export function getSuggestedCategoriesForMerchant(params: {
  categories: readonly CategoryRecord[];
  merchantName?: string | null;
  usageByCategoryId?: ReadonlyMap<number, number>;
  limit?: number;
}): CategoryRecord[] {
  const limit = params.limit ?? 2;
  if (limit <= 0) {
    return [];
  }
  return rankCategoriesForMerchant(params)
    .filter((entry) => entry.matchScore > 0)
    .slice(0, limit)
    .map((entry) => entry.category);
}

/**
 * Case-insensitive substring filter preserving the input category order.
 */
export function filterCategoriesByQuery(
  categories: readonly CategoryRecord[],
  query: string
): CategoryRecord[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) {
    return [...categories];
  }
  return categories.filter((category) =>
    category.name.toLowerCase().includes(trimmed)
  );
}

/**
 * Formats a concise usage subtitle for category management rows.
 */
export function formatCategoryUsageSubtitle(
  entryCount: number,
  ruleCount: number
): string {
  if (entryCount <= 0 && ruleCount <= 0) {
    return "Unused";
  }
  const parts: string[] = [];
  if (entryCount > 0) {
    parts.push(`${entryCount} ${entryCount === 1 ? "entry" : "entries"}`);
  }
  if (ruleCount > 0) {
    parts.push(`${ruleCount} ${ruleCount === 1 ? "rule" : "rules"}`);
  }
  return parts.join(" · ");
}

/**
 * Formats an exact impact message for the category delete confirmation dialog.
 */
export function formatCategoryDeleteMessage(
  entryCount: number,
  ruleCount: number
): string {
  if (entryCount <= 0 && ruleCount <= 0) {
    return "This category is not used by any transactions or learned rules.";
  }
  if (entryCount > 0 && ruleCount > 0) {
    return `${entryCount} ${entryCount === 1 ? "transaction" : "transactions"} and ${ruleCount} learned ${ruleCount === 1 ? "rule" : "rules"} will become Uncategorized.`;
  }
  if (entryCount > 0) {
    return `${entryCount} ${entryCount === 1 ? "transaction" : "transactions"} will become Uncategorized.`;
  }
  return `${ruleCount} learned ${ruleCount === 1 ? "rule" : "rules"} will be cleared.`;
}

/**
 * Formats an inline warning shown when flipping an existing category's direction.
 */
export function formatDirectionFlipWarning(
  nextDirection: CashflowDirection,
  entryCount: number,
  ruleCount: number
): string | null {
  if (entryCount <= 0 && ruleCount <= 0) {
    return null;
  }
  const nextLabel = nextDirection === "credit" ? "Income" : "Expense";
  const prevWord = nextDirection === "credit" ? "expense" : "income";
  const parts: string[] = [];
  if (ruleCount > 0) {
    parts.push(`${ruleCount} learned ${ruleCount === 1 ? "rule" : "rules"}`);
  }
  if (entryCount > 0) {
    parts.push(
      `${entryCount} ${prevWord} ${entryCount === 1 ? "entry" : "entries"}`
    );
  }
  return `Switching to ${nextLabel} will unassign ${parts.join(" and ")}.`;
}
