export type CategoryIconGroupKey =
  | "food"
  | "games"
  | "shopping"
  | "transport"
  | "home"
  | "health"
  | "finance";

export type CategoryIconKey =
  | "utensils"
  | "coffee"
  | "pizza"
  | "cake"
  | "wine"
  | "shopping-basket"
  | "gamepad-2"
  | "dice-5"
  | "trophy"
  | "puzzle"
  | "film"
  | "tv"
  | "music"
  | "ticket"
  | "shopping-bag"
  | "shirt"
  | "gift"
  | "scissors"
  | "sparkles"
  | "tag"
  | "car"
  | "fuel"
  | "bus"
  | "train"
  | "bike"
  | "plane"
  | "hotel"
  | "home"
  | "zap"
  | "droplet"
  | "flame"
  | "wifi"
  | "smartphone"
  | "wrench"
  | "sofa"
  | "heart-pulse"
  | "pill"
  | "stethoscope"
  | "dumbbell"
  | "paw-print"
  | "briefcase"
  | "laptop"
  | "graduation-cap"
  | "book-open"
  | "piggy-bank"
  | "landmark"
  | "trending-up"
  | "credit-card"
  | "arrow-left-right"
  | "shield"
  | "wallet";

export interface CategoryIconGroup {
  key: CategoryIconGroupKey;
  label: string;
}

export interface CategoryIconOption {
  key: CategoryIconKey;
  label: string;
  group: CategoryIconGroupKey;
  keywords: readonly string[];
}

export const DEFAULT_CATEGORY_ICON: CategoryIconKey = "tag";

export const CATEGORY_ICON_GROUPS: readonly CategoryIconGroup[] = [
  { key: "food", label: "Food & Drinks" },
  { key: "games", label: "Games & Entertainment" },
  { key: "shopping", label: "Shopping & Lifestyle" },
  { key: "transport", label: "Transport & Travel" },
  { key: "home", label: "Home & Utilities" },
  { key: "health", label: "Health & Wellness" },
  { key: "finance", label: "Work, Education & Finance" },
];

export const CATEGORY_ICON_OPTIONS: readonly CategoryIconOption[] = [
  // Food & Drinks
  {
    key: "utensils",
    label: "Food & Dining",
    group: "food",
    keywords: [
      "food",
      "dining",
      "restaurant",
      "meal",
      "meals",
      "lunch",
      "dinner",
      "breakfast",
      "eat",
      "tiffin",
      "swiggy",
      "zomato",
    ],
  },
  {
    key: "coffee",
    label: "Coffee & Tea",
    group: "food",
    keywords: [
      "food",
      "coffee",
      "tea",
      "chai",
      "cafe",
      "drink",
      "drinks",
      "beverage",
      "starbucks",
    ],
  },
  {
    key: "pizza",
    label: "Fast Food & Snacks",
    group: "food",
    keywords: [
      "food",
      "pizza",
      "snack",
      "snacks",
      "burger",
      "fast food",
      "junk",
      "takeout",
      "dominos",
    ],
  },
  {
    key: "cake",
    label: "Bakery & Desserts",
    group: "food",
    keywords: [
      "food",
      "cake",
      "bakery",
      "dessert",
      "sweet",
      "sweets",
      "ice cream",
      "pastry",
    ],
  },
  {
    key: "wine",
    label: "Drinks & Party",
    group: "food",
    keywords: ["food", "drinks", "bar", "pub", "wine", "beer", "party"],
  },
  {
    key: "shopping-basket",
    label: "Groceries",
    group: "food",
    keywords: [
      "food",
      "groceries",
      "grocery",
      "supermarket",
      "vegetables",
      "fruits",
      "milk",
      "kirana",
      "blinkit",
      "zepto",
      "instamart",
    ],
  },

  // Games & Entertainment
  {
    key: "gamepad-2",
    label: "Video Games",
    group: "games",
    keywords: [
      "game",
      "games",
      "gaming",
      "console",
      "playstation",
      "xbox",
      "steam",
      "nintendo",
      "pc",
      "arcade",
      "esports",
    ],
  },
  {
    key: "dice-5",
    label: "Board Games",
    group: "games",
    keywords: [
      "game",
      "games",
      "board",
      "dice",
      "ludo",
      "chess",
      "cards",
      "tabletop",
    ],
  },
  {
    key: "trophy",
    label: "Sports & Tournaments",
    group: "games",
    keywords: [
      "game",
      "games",
      "sport",
      "sports",
      "tournament",
      "esports",
      "match",
      "cricket",
      "football",
    ],
  },
  {
    key: "puzzle",
    label: "Puzzles & Toys",
    group: "games",
    keywords: ["game", "games", "puzzle", "toy", "toys", "hobby", "kids"],
  },
  {
    key: "film",
    label: "Movies & Cinema",
    group: "games",
    keywords: [
      "entertainment",
      "movie",
      "movies",
      "cinema",
      "theatre",
      "bookmyshow",
      "pvr",
    ],
  },
  {
    key: "tv",
    label: "Streaming & TV",
    group: "games",
    keywords: [
      "entertainment",
      "tv",
      "streaming",
      "ott",
      "netflix",
      "prime",
      "hotstar",
      "youtube",
      "cable",
    ],
  },
  {
    key: "music",
    label: "Music & Audio",
    group: "games",
    keywords: [
      "entertainment",
      "music",
      "song",
      "songs",
      "spotify",
      "apple music",
      "concert",
      "podcast",
    ],
  },
  {
    key: "ticket",
    label: "Events & Tickets",
    group: "games",
    keywords: [
      "entertainment",
      "ticket",
      "tickets",
      "event",
      "events",
      "show",
      "concert",
      "park",
    ],
  },

  // Shopping & Lifestyle
  {
    key: "shopping-bag",
    label: "Shopping",
    group: "shopping",
    keywords: [
      "shopping",
      "shop",
      "mall",
      "amazon",
      "flipkart",
      "online",
      "store",
      "retail",
    ],
  },
  {
    key: "shirt",
    label: "Clothes & Fashion",
    group: "shopping",
    keywords: [
      "shopping",
      "clothes",
      "clothing",
      "fashion",
      "apparel",
      "shirt",
      "shoes",
      "myntra",
      "ajio",
    ],
  },
  {
    key: "gift",
    label: "Gifts",
    group: "shopping",
    keywords: [
      "gift",
      "gifts",
      "present",
      "birthday",
      "anniversary",
      "wedding",
      "donation",
    ],
  },
  {
    key: "scissors",
    label: "Salon & Grooming",
    group: "shopping",
    keywords: ["salon", "haircut", "barber", "grooming", "spa", "personal care"],
  },
  {
    key: "sparkles",
    label: "Beauty & Skincare",
    group: "shopping",
    keywords: [
      "beauty",
      "cosmetics",
      "skincare",
      "makeup",
      "nykaa",
      "personal care",
    ],
  },
  {
    key: "tag",
    label: "General & Other",
    group: "shopping",
    keywords: ["other", "misc", "general", "tag", "custom"],
  },

  // Transport & Travel
  {
    key: "car",
    label: "Car & Cab",
    group: "transport",
    keywords: [
      "transport",
      "car",
      "cab",
      "taxi",
      "uber",
      "ola",
      "auto",
      "rapido",
      "ride",
      "parking",
      "toll",
    ],
  },
  {
    key: "fuel",
    label: "Fuel & Petrol",
    group: "transport",
    keywords: ["transport", "fuel", "petrol", "diesel", "gas", "ev", "charge"],
  },
  {
    key: "bus",
    label: "Bus & Metro",
    group: "transport",
    keywords: ["transport", "bus", "metro", "transit", "commute", "pass"],
  },
  {
    key: "train",
    label: "Train & Rail",
    group: "transport",
    keywords: ["transport", "travel", "train", "rail", "railway", "irctc"],
  },
  {
    key: "bike",
    label: "Bike & Scooter",
    group: "transport",
    keywords: ["transport", "bike", "scooter", "two wheeler", "bicycle"],
  },
  {
    key: "plane",
    label: "Flights & Travel",
    group: "transport",
    keywords: [
      "travel",
      "flight",
      "flights",
      "airport",
      "trip",
      "vacation",
      "holiday",
      "air",
    ],
  },
  {
    key: "hotel",
    label: "Hotel & Stay",
    group: "transport",
    keywords: ["travel", "hotel", "stay", "resort", "airbnb", "oyo", "room"],
  },

  // Home & Utilities
  {
    key: "home",
    label: "Home & Rent",
    group: "home",
    keywords: ["home", "rent", "house", "apartment", "flat", "society", "maid"],
  },
  {
    key: "zap",
    label: "Electricity & Bills",
    group: "home",
    keywords: [
      "bill",
      "bills",
      "electricity",
      "power",
      "utilities",
      "utility",
      "eb",
      "bescom",
    ],
  },
  {
    key: "droplet",
    label: "Water Bill",
    group: "home",
    keywords: ["bill", "bills", "water", "utilities", "utility"],
  },
  {
    key: "flame",
    label: "Cooking Gas",
    group: "home",
    keywords: ["bill", "gas", "lpg", "cylinder", "indane", "hp", "heating"],
  },
  {
    key: "wifi",
    label: "Internet & Wi-Fi",
    group: "home",
    keywords: [
      "internet",
      "wifi",
      "wi-fi",
      "broadband",
      "fiber",
      "jiofiber",
      "airtel",
      "subscription",
    ],
  },
  {
    key: "smartphone",
    label: "Mobile & Recharge",
    group: "home",
    keywords: [
      "mobile",
      "phone",
      "recharge",
      "sim",
      "jio",
      "airtel",
      "vi",
      "telecom",
    ],
  },
  {
    key: "wrench",
    label: "Repairs & Service",
    group: "home",
    keywords: [
      "repair",
      "repairs",
      "maintenance",
      "plumber",
      "electrician",
      "service",
      "urban company",
    ],
  },
  {
    key: "sofa",
    label: "Furniture & Appliances",
    group: "home",
    keywords: ["home", "furniture", "decor", "appliance", "ikea", "kitchen"],
  },

  // Health & Wellness
  {
    key: "heart-pulse",
    label: "Health & Medical",
    group: "health",
    keywords: [
      "health",
      "medical",
      "hospital",
      "doctor",
      "emergency",
      "healthcare",
    ],
  },
  {
    key: "pill",
    label: "Pharmacy & Medicine",
    group: "health",
    keywords: [
      "health",
      "medicine",
      "medicines",
      "pharmacy",
      "chemist",
      "tablets",
      "1mg",
      "pharmeasy",
    ],
  },
  {
    key: "stethoscope",
    label: "Doctor & Clinic",
    group: "health",
    keywords: [
      "health",
      "doctor",
      "clinic",
      "checkup",
      "dental",
      "dentist",
      "lab",
      "test",
    ],
  },
  {
    key: "dumbbell",
    label: "Fitness & Gym",
    group: "health",
    keywords: [
      "fitness",
      "gym",
      "workout",
      "exercise",
      "yoga",
      "cult",
      "protein",
    ],
  },
  {
    key: "paw-print",
    label: "Pets & Vet",
    group: "health",
    keywords: ["pet", "pets", "dog", "cat", "vet", "animal", "pet food"],
  },

  // Work, Education & Finance
  {
    key: "briefcase",
    label: "Work & Office",
    group: "finance",
    keywords: ["work", "office", "business", "freelance", "client", "tools"],
  },
  {
    key: "laptop",
    label: "Tech & Software",
    group: "finance",
    keywords: [
      "tech",
      "laptop",
      "computer",
      "software",
      "saas",
      "cloud",
      "ai",
      "electronics",
      "subscription",
    ],
  },
  {
    key: "graduation-cap",
    label: "Education & Tuition",
    group: "finance",
    keywords: [
      "education",
      "school",
      "college",
      "tuition",
      "course",
      "courses",
      "exam",
      "fee",
      "fees",
    ],
  },
  {
    key: "book-open",
    label: "Books & Stationery",
    group: "finance",
    keywords: [
      "books",
      "book",
      "reading",
      "stationery",
      "study",
      "kindle",
      "newspaper",
    ],
  },
  {
    key: "piggy-bank",
    label: "Savings",
    group: "finance",
    keywords: ["savings", "save", "deposit", "rd", "fd", "emergency fund"],
  },
  {
    key: "landmark",
    label: "Bank, Tax & EMI",
    group: "finance",
    keywords: ["bank", "tax", "taxes", "emi", "loan", "mortgage", "govt"],
  },
  {
    key: "trending-up",
    label: "Investments & Stocks",
    group: "finance",
    keywords: [
      "invest",
      "investment",
      "investments",
      "stocks",
      "mutual fund",
      "sip",
      "zerodha",
      "groww",
      "crypto",
    ],
  },
  {
    key: "credit-card",
    label: "Cards & Subscriptions",
    group: "finance",
    keywords: [
      "card",
      "credit card",
      "subscription",
      "subscriptions",
      "membership",
      "fee",
      "charges",
    ],
  },
  {
    key: "arrow-left-right",
    label: "Transfers & UPI",
    group: "finance",
    keywords: [
      "transfer",
      "transfers",
      "upi",
      "send",
      "split",
      "settlement",
      "friends",
    ],
  },
  {
    key: "shield",
    label: "Insurance",
    group: "finance",
    keywords: ["insurance", "policy", "lic", "term", "warranty", "protection"],
  },
  {
    key: "wallet",
    label: "Cash & Allowance",
    group: "finance",
    keywords: ["cash", "wallet", "pocket money", "allowance", "atm", "salary"],
  },
];

const VALID_ICON_KEYS = new Set<string>(
  CATEGORY_ICON_OPTIONS.map((option) => option.key)
);

export interface GroupedCategoryIcons {
  group: CategoryIconGroup;
  icons: readonly CategoryIconOption[];
}

const GROUP_WORDS_BY_KEY = new Map<CategoryIconGroupKey, readonly string[]>(
  CATEGORY_ICON_GROUPS.map((group) => [
    group.key,
    group.label
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((word) => word.length > 0),
  ])
);

const GROUPED_CATEGORY_ICONS: readonly GroupedCategoryIcons[] =
  CATEGORY_ICON_GROUPS.map((group) => ({
    group,
    icons: CATEGORY_ICON_OPTIONS.filter((opt) => opt.group === group.key),
  }));

export function getGroupedCategoryIcons(): readonly GroupedCategoryIcons[] {
  return GROUPED_CATEGORY_ICONS;
}

function tokenizeQuery(raw: string): string[] {
  return raw
    .trim()
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 2);
}

function scoreIconOption(
  option: CategoryIconOption,
  tokens: readonly string[]
): number {
  const keyBase = option.key.replace(/[-0-9]+/g, " ").trim();
  const labelWords = option.label
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 0);
  const groupWords = GROUP_WORDS_BY_KEY.get(option.group) ?? [];

  let total = 0;

  for (const token of tokens) {
    let tokenBest = 0;

    if (option.key === token || keyBase === token) {
      tokenBest = Math.max(tokenBest, 90);
    } else if (option.key.startsWith(token) || keyBase.startsWith(token)) {
      tokenBest = Math.max(tokenBest, 55);
    }

    for (const word of labelWords) {
      if (word === token) {
        tokenBest = Math.max(tokenBest, 85);
      } else if (word.startsWith(token)) {
        tokenBest = Math.max(tokenBest, 60);
      } else if (token.length >= 3 && word.includes(token)) {
        tokenBest = Math.max(tokenBest, 20);
      }
    }

    for (const kw of option.keywords) {
      if (kw === token) {
        tokenBest = Math.max(tokenBest, 100);
      } else if (kw.startsWith(token)) {
        tokenBest = Math.max(tokenBest, 70);
      } else {
        const kwWords = kw.split(/[^a-z0-9]+/);
        for (const kwWord of kwWords) {
          if (kwWord === token) {
            tokenBest = Math.max(tokenBest, 80);
          } else if (kwWord.startsWith(token)) {
            tokenBest = Math.max(tokenBest, 55);
          }
        }
        if (token.length >= 3 && kw.includes(token)) {
          tokenBest = Math.max(tokenBest, 20);
        }
      }
    }

    for (const gw of groupWords) {
      if (gw === token) {
        tokenBest = Math.max(tokenBest, 45);
      } else if (gw.startsWith(token)) {
        tokenBest = Math.max(tokenBest, 30);
      }
    }

    total += tokenBest;
  }

  return total;
}

export function getSuggestedCategoryIcons(
  categoryName: string,
  limit: number = 12
): readonly CategoryIconOption[] {
  if (limit <= 0) {
    return [];
  }
  const tokens = tokenizeQuery(categoryName);
  if (tokens.length === 0) {
    return [];
  }

  const scored: { option: CategoryIconOption; score: number; index: number }[] =
    [];

  for (let i = 0; i < CATEGORY_ICON_OPTIONS.length; i += 1) {
    const option = CATEGORY_ICON_OPTIONS[i];
    const score = scoreIconOption(option, tokens);
    if (score > 0) {
      scored.push({ option, score, index: i });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  return scored.slice(0, limit).map((entry) => entry.option);
}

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
