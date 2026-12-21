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
  | "cup-soda"
  | "ice-cream"
  | "apple"
  | "soup"
  | "beer"
  | "milk"
  | "gamepad-2"
  | "dice-5"
  | "trophy"
  | "puzzle"
  | "film"
  | "tv"
  | "music"
  | "ticket"
  | "headphones"
  | "camera"
  | "palette"
  | "guitar"
  | "clapperboard"
  | "shopping-bag"
  | "shirt"
  | "gift"
  | "scissors"
  | "sparkles"
  | "tag"
  | "shopping-cart"
  | "watch"
  | "gem"
  | "footprints"
  | "package"
  | "glasses"
  | "washing-machine"
  | "car"
  | "fuel"
  | "bus"
  | "train"
  | "bike"
  | "plane"
  | "hotel"
  | "luggage"
  | "compass"
  | "ship"
  | "parking-circle"
  | "map-pin"
  | "home"
  | "zap"
  | "droplet"
  | "flame"
  | "wifi"
  | "smartphone"
  | "wrench"
  | "sofa"
  | "key"
  | "lamp"
  | "plug"
  | "trash-2"
  | "flower-2"
  | "heart-pulse"
  | "pill"
  | "stethoscope"
  | "dumbbell"
  | "paw-print"
  | "hospital"
  | "activity"
  | "smile"
  | "baby"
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
  | "wallet"
  | "banknote"
  | "coins"
  | "receipt"
  | "repeat"
  | "hand-heart"
  | "users"
  | "cloud";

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
  {
    key: "cup-soda",
    label: "Cold Drinks & Juice",
    group: "food",
    keywords: [
      "juice",
      "soda",
      "cola",
      "cold drink",
      "smoothie",
      "shake",
      "milkshake",
      "beverage",
      "lassi",
      "coconut",
    ],
  },
  {
    key: "ice-cream",
    label: "Ice Cream & Cold Treats",
    group: "food",
    keywords: [
      "ice cream",
      "gelato",
      "dessert",
      "sundae",
      "cone",
      "kulfi",
      "frozen",
      "treat",
      "baskin",
    ],
  },
  {
    key: "apple",
    label: "Fruits & Produce",
    group: "food",
    keywords: [
      "fruit",
      "fruits",
      "produce",
      "fresh",
      "organic",
      "salad",
      "healthy",
      "vegetables",
      "market",
    ],
  },
  {
    key: "soup",
    label: "Street Food & Meals",
    group: "food",
    keywords: [
      "biryani",
      "chaat",
      "street food",
      "soup",
      "noodles",
      "ramen",
      "dosa",
      "idli",
      "curry",
      "thali",
      "lunch",
      "dinner",
    ],
  },
  {
    key: "beer",
    label: "Beer & Pub",
    group: "food",
    keywords: [
      "beer",
      "pub",
      "bar",
      "brewery",
      "alcohol",
      "cocktail",
      "nightlife",
      "drinks",
    ],
  },
  {
    key: "milk",
    label: "Dairy & Milk",
    group: "food",
    keywords: [
      "milk",
      "dairy",
      "curd",
      "paneer",
      "butter",
      "cheese",
      "ghee",
      "amul",
      "nandini",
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
  {
    key: "headphones",
    label: "Audio & Podcasts",
    group: "games",
    keywords: [
      "headphones",
      "earphones",
      "audio",
      "podcast",
      "podcasts",
      "audiobook",
      "audible",
      "music",
      "sound",
    ],
  },
  {
    key: "camera",
    label: "Photography & Media",
    group: "games",
    keywords: [
      "camera",
      "photo",
      "photography",
      "video",
      "editing",
      "lens",
      "shoot",
      "media",
    ],
  },
  {
    key: "palette",
    label: "Art & Crafts",
    group: "games",
    keywords: [
      "art",
      "craft",
      "crafts",
      "painting",
      "drawing",
      "design",
      "hobby",
      "creative",
      "diy",
    ],
  },
  {
    key: "guitar",
    label: "Instruments & Lessons",
    group: "games",
    keywords: [
      "guitar",
      "instrument",
      "piano",
      "violin",
      "drums",
      "band",
      "lesson",
      "music class",
    ],
  },
  {
    key: "clapperboard",
    label: "Shows & Theatre",
    group: "games",
    keywords: [
      "show",
      "theatre",
      "theater",
      "drama",
      "standup",
      "comedy",
      "stage",
      "cinema",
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
  {
    key: "shopping-cart",
    label: "Supermarket & Bulk",
    group: "shopping",
    keywords: [
      "supermarket",
      "cart",
      "bulk",
      "dmart",
      "reliance",
      "hypermarket",
      "costco",
      "wholesale",
      "store",
    ],
  },
  {
    key: "watch",
    label: "Watches & Accessories",
    group: "shopping",
    keywords: [
      "watch",
      "watches",
      "smartwatch",
      "accessories",
      "bag",
      "belt",
      "titan",
      "fossil",
    ],
  },
  {
    key: "gem",
    label: "Jewelry & Gold",
    group: "shopping",
    keywords: [
      "jewelry",
      "jewellery",
      "gold",
      "silver",
      "diamond",
      "ring",
      "necklace",
      "tanishq",
      "gem",
    ],
  },
  {
    key: "footprints",
    label: "Footwear & Shoes",
    group: "shopping",
    keywords: [
      "shoes",
      "shoe",
      "footwear",
      "sneakers",
      "sandals",
      "slippers",
      "nike",
      "adidas",
      "bata",
    ],
  },
  {
    key: "package",
    label: "Deliveries & Parcels",
    group: "shopping",
    keywords: [
      "delivery",
      "parcel",
      "package",
      "courier",
      "shipping",
      "post",
      "amazon",
      "dunzo",
      "porter",
    ],
  },
  {
    key: "glasses",
    label: "Eyewear & Optics",
    group: "shopping",
    keywords: [
      "glasses",
      "spectacles",
      "eyewear",
      "optics",
      "optical",
      "sunglasses",
      "lenses",
      "lenskart",
    ],
  },
  {
    key: "washing-machine",
    label: "Laundry & Dry Clean",
    group: "shopping",
    keywords: [
      "laundry",
      "dry clean",
      "dryclean",
      "ironing",
      "wash",
      "washing",
      "dhobi",
      "clothes care",
    ],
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
  {
    key: "luggage",
    label: "Trips & Luggage",
    group: "transport",
    keywords: [
      "luggage",
      "suitcase",
      "trip",
      "trips",
      "tour",
      "vacation",
      "baggage",
      "weekend",
      "travel",
    ],
  },
  {
    key: "compass",
    label: "Adventures & Outings",
    group: "transport",
    keywords: [
      "adventure",
      "trek",
      "hiking",
      "camping",
      "outing",
      "explore",
      "roadtrip",
      "outdoor",
    ],
  },
  {
    key: "ship",
    label: "Ferry & Cruise",
    group: "transport",
    keywords: ["ferry", "boat", "cruise", "ship", "port", "water transport"],
  },
  {
    key: "parking-circle",
    label: "Parking & Tolls",
    group: "transport",
    keywords: [
      "parking",
      "toll",
      "tolls",
      "fastag",
      "valet",
      "highway",
      "pass",
      "garage",
    ],
  },
  {
    key: "map-pin",
    label: "Local Commute & Maps",
    group: "transport",
    keywords: [
      "commute",
      "local",
      "route",
      "drop",
      "pickup",
      "location",
      "city",
      "rickshaw",
    ],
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
  {
    key: "key",
    label: "Rent & Deposit",
    group: "home",
    keywords: [
      "rent",
      "deposit",
      "lease",
      "pg",
      "hostel",
      "landlord",
      "key",
      "brokerage",
      "housing",
    ],
  },
  {
    key: "lamp",
    label: "Lighting & Decor",
    group: "home",
    keywords: [
      "lamp",
      "light",
      "lighting",
      "decor",
      "interior",
      "bulb",
      "curtain",
      "room",
    ],
  },
  {
    key: "plug",
    label: "Appliances & Power",
    group: "home",
    keywords: [
      "plug",
      "appliance",
      "charger",
      "inverter",
      "ups",
      "battery",
      "adapter",
      "electronics",
    ],
  },
  {
    key: "trash-2",
    label: "Cleaning & Waste",
    group: "home",
    keywords: [
      "cleaning",
      "clean",
      "housekeeping",
      "garbage",
      "waste",
      "trash",
      "maid",
      "detergent",
      "pest control",
    ],
  },
  {
    key: "flower-2",
    label: "Garden & Plants",
    group: "home",
    keywords: [
      "garden",
      "plant",
      "plants",
      "flower",
      "flowers",
      "nursery",
      "pot",
      "balcony",
      "pooja",
    ],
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
  {
    key: "hospital",
    label: "Hospital & Surgery",
    group: "health",
    keywords: [
      "hospital",
      "surgery",
      "admission",
      "ward",
      "emergency",
      "ambulance",
      "apollo",
      "manipal",
      "medical",
    ],
  },
  {
    key: "activity",
    label: "Sports & Running",
    group: "health",
    keywords: [
      "running",
      "run",
      "marathon",
      "cardio",
      "activity",
      "tracker",
      "cycling",
      "swimming",
      "health",
    ],
  },
  {
    key: "smile",
    label: "Dental & Wellness",
    group: "health",
    keywords: [
      "dental",
      "dentist",
      "teeth",
      "therapy",
      "mental health",
      "wellness",
      "checkup",
      "counseling",
    ],
  },
  {
    key: "baby",
    label: "Baby & Kids Care",
    group: "health",
    keywords: [
      "baby",
      "kids",
      "child",
      "diaper",
      "diapers",
      "formula",
      "daycare",
      "pediatric",
      "parenting",
    ],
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
  {
    key: "banknote",
    label: "Salary & Cash Income",
    group: "finance",
    keywords: [
      "salary",
      "stipend",
      "wages",
      "payroll",
      "bonus",
      "income",
      "paycheck",
      "banknote",
      "cash",
    ],
  },
  {
    key: "coins",
    label: "Cashback & Dividends",
    group: "finance",
    keywords: [
      "cashback",
      "reward",
      "rewards",
      "dividend",
      "dividends",
      "interest",
      "coins",
      "refund",
      "rebate",
    ],
  },
  {
    key: "receipt",
    label: "Bills & Invoices",
    group: "finance",
    keywords: [
      "receipt",
      "invoice",
      "bill",
      "gst",
      "challan",
      "fine",
      "fee",
      "payment",
    ],
  },
  {
    key: "repeat",
    label: "Subscriptions & AutoPay",
    group: "finance",
    keywords: [
      "autopay",
      "auto pay",
      "recurring",
      "subscription",
      "mandate",
      "sip",
      "renewal",
      "monthly",
    ],
  },
  {
    key: "hand-heart",
    label: "Charity & Donations",
    group: "finance",
    keywords: [
      "charity",
      "donation",
      "donate",
      "temple",
      "church",
      "mosque",
      "ngo",
      "giving",
      "fundraiser",
      "help",
    ],
  },
  {
    key: "users",
    label: "Family & Friends",
    group: "finance",
    keywords: [
      "family",
      "friends",
      "parents",
      "mom",
      "dad",
      "brother",
      "sister",
      "shared",
      "split",
      "group",
    ],
  },
  {
    key: "cloud",
    label: "Cloud & Digital Services",
    group: "finance",
    keywords: [
      "cloud",
      "icloud",
      "google one",
      "drive",
      "storage",
      "hosting",
      "domain",
      "aws",
      "vercel",
      "saas",
    ],
  },
];

const VALID_ICON_KEYS = new Set<string>(
  CATEGORY_ICON_OPTIONS.map((option) => option.key)
);

const ICON_OPTION_BY_KEY = new Map<CategoryIconKey, CategoryIconOption>(
  CATEGORY_ICON_OPTIONS.map((option) => [option.key, option])
);

export function getCategoryIconOption(
  key: CategoryIconKey
): CategoryIconOption | undefined {
  return ICON_OPTION_BY_KEY.get(key);
}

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

interface IndexedKeyword {
  readonly raw: string;
  readonly words: readonly string[];
}

interface IndexedCategoryIcon {
  readonly option: CategoryIconOption;
  readonly index: number;
  readonly key: string;
  readonly keyBase: string;
  readonly labelWords: readonly string[];
  readonly keywords: readonly IndexedKeyword[];
  readonly groupWords: readonly string[];
}

const INDEXED_CATEGORY_ICONS: readonly IndexedCategoryIcon[] =
  CATEGORY_ICON_OPTIONS.map((option, index) => ({
    option,
    index,
    key: option.key,
    keyBase: option.key.replace(/[-0-9]+/g, " ").trim(),
    labelWords: option.label
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 0),
    keywords: option.keywords.map((raw) => ({
      raw,
      words: raw.split(/[^a-z0-9]+/),
    })),
    groupWords: GROUP_WORDS_BY_KEY.get(option.group) ?? [],
  }));

function tokenizeQuery(raw: string): string[] {
  return raw
    .trim()
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 2);
}

function scoreIconOption(
  indexed: IndexedCategoryIcon,
  tokens: readonly string[]
): number {
  let total = 0;

  for (let t = 0; t < tokens.length; t += 1) {
    const token = tokens[t];
    const allowSubstring = token.length >= 3;
    let tokenBest = 0;

    if (indexed.key === token || indexed.keyBase === token) {
      tokenBest = 90;
    } else if (
      indexed.key.startsWith(token) ||
      indexed.keyBase.startsWith(token)
    ) {
      tokenBest = 55;
    }

    const labelWords = indexed.labelWords;
    for (let w = 0; w < labelWords.length; w += 1) {
      const word = labelWords[w];
      if (word === token) {
        if (85 > tokenBest) tokenBest = 85;
      } else if (word.startsWith(token)) {
        if (60 > tokenBest) tokenBest = 60;
      } else if (allowSubstring && word.includes(token)) {
        if (20 > tokenBest) tokenBest = 20;
      }
    }

    const keywords = indexed.keywords;
    for (let k = 0; k < keywords.length; k += 1) {
      const kw = keywords[k];
      if (kw.raw === token) {
        tokenBest = 100;
        break;
      }
      if (kw.raw.startsWith(token)) {
        if (70 > tokenBest) tokenBest = 70;
      } else {
        const kwWords = kw.words;
        for (let kwIdx = 0; kwIdx < kwWords.length; kwIdx += 1) {
          const kwWord = kwWords[kwIdx];
          if (kwWord === token) {
            if (80 > tokenBest) tokenBest = 80;
          } else if (kwWord.startsWith(token)) {
            if (55 > tokenBest) tokenBest = 55;
          }
        }
        if (allowSubstring && kw.raw.includes(token)) {
          if (20 > tokenBest) tokenBest = 20;
        }
      }
    }

    if (tokenBest < 45) {
      const groupWords = indexed.groupWords;
      for (let g = 0; g < groupWords.length; g += 1) {
        const gw = groupWords[g];
        if (gw === token) {
          if (45 > tokenBest) tokenBest = 45;
        } else if (gw.startsWith(token)) {
          if (30 > tokenBest) tokenBest = 30;
        }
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

  for (let i = 0; i < INDEXED_CATEGORY_ICONS.length; i += 1) {
    const indexed = INDEXED_CATEGORY_ICONS[i];
    const score = scoreIconOption(indexed, tokens);
    if (score > 0) {
      scored.push({ option: indexed.option, score, index: indexed.index });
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

export function parseHexRgb(
  hex: string | null | undefined
): [number, number, number] | null {
  if (typeof hex !== "string") {
    return null;
  }
  const cleaned = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{3}$|^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return null;
  }
  const full =
    cleaned.length === 3
      ? cleaned
          .split("")
          .map((ch) => ch + ch)
          .join("")
      : cleaned;
  return [
    Number.parseInt(full.slice(0, 2), 16),
    Number.parseInt(full.slice(2, 4), 16),
    Number.parseInt(full.slice(4, 6), 16),
  ];
}

function toHexByte(value: number): string {
  return Math.max(0, Math.min(255, Math.round(value)))
    .toString(16)
    .padStart(2, "0")
    .toUpperCase();
}

/**
 * Returns a theme-tuned high-contrast foreground color for category icons:
 * lightened toward white in dark mode and deepened toward black in light mode.
 */
export function getContrastingIconColor(
  hex: string | null | undefined,
  isDark: boolean,
  fallback: string
): string {
  const rgb = parseHexRgb(hex);
  if (!rgb) {
    return fallback;
  }
  const [r, g, b] = rgb;
  if (isDark) {
    return `#${toHexByte(r + (255 - r) * 0.42)}${toHexByte(g + (255 - g) * 0.42)}${toHexByte(b + (255 - b) * 0.42)}`;
  }
  return `#${toHexByte(r * 0.76)}${toHexByte(g * 0.76)}${toHexByte(b * 0.76)}`;
}

/**
 * Computes foreground icon color, tinted badge background, and crisp border
 * ring for CategoryBadge across light and dark themes.
 */
export function getCategoryBadgePalette(
  hex: string | null | undefined,
  isDark: boolean,
  fallbackFg: string,
  fallbackBg: string
): { fg: string; bg: string; borderColor: string } {
  const rgb = parseHexRgb(hex);
  if (!rgb) {
    return {
      fg: fallbackFg,
      bg: fallbackBg,
      borderColor: "transparent",
    };
  }
  const [r, g, b] = rgb;
  return {
    fg: getContrastingIconColor(hex, isDark, fallbackFg),
    bg: `rgba(${r}, ${g}, ${b}, ${isDark ? 0.24 : 0.16})`,
    borderColor: `rgba(${r}, ${g}, ${b}, ${isDark ? 0.46 : 0.3})`,
  };
}
