# MoneyMe – Technical Feasibility & Architecture Report

## 1. Executive Summary

**Verdict: Highly feasible with React Native + Expo.**

MoneyMe is an offline-first Android personal money manager that eliminates manual expense entry by receiving shared Google Pay (GPay) receipt screenshots via Android's Share Sheet.

Because GPay encodes the core transaction metadata directly in the shared image filename (verified against `1796369482 - 10.00 To K M STORES on Google Pay.png`), MoneyMe can extract the timestamp, amount, direction, and recipient via lightweight filename parsing instead of on-device OCR. This removes heavy ML dependencies, keeps APK size low, avoids OCR accuracy pitfalls, and makes transaction intake nearly instantaneous.

> **Important Expo constraint:** Android Share Intent integration requires native `AndroidManifest.xml` intent filters and native code, so **Expo Go cannot be used**. Development requires an **Expo Development Build** (easily produced via **EAS Build** without installing the Android SDK locally).

---

## 2. Understanding of MoneyMe

- **Fully offline:** Zero backend servers, zero cloud APIs, zero subscription dependencies, and no mandatory internet access.
- **Core intake workflow:**
  1. User taps Share on a Google Pay transaction receipt and selects **MoneyMe** from the Android Share Sheet.
  2. MoneyMe reads the shared file metadata (`1796369482 - 10.00 To K M STORES on Google Pay.png`), extracts:
     - **Timestamp:** `1796369482` (Unix epoch seconds -> `4 Dec 2026, 1:01:22 PM IST`)
     - **Amount:** `10.00` (stored as `1000` paise / minor units)
     - **Direction:** `To` (debit) or `From` (credit)
     - **Recipient:** `K M STORES`
  3. MoneyMe deduplicates and persists the transaction in a local SQLite database.
- **Smart memory-based auto-categorization:**
  1. First time a recipient is seen, save the transaction without a category.
  2. Indicate to the user (badge/banner + optional local notification) that a recipient needs categorization.
  3. User assigns a category to that recipient.
  4. MoneyMe saves the `recipient -> category` mapping locally and backfills uncategorized transactions for that recipient.
  5. Future transactions from the same recipient are categorized automatically on arrival.

---

## 3. Recommended Technology Stack

- **Framework:** React Native + Expo (TypeScript) with `expo-router` and Continuous Native Generation (`app.json` config plugins).
- **Android Share Intent:** `expo-share-intent` + `expo-linking`
  - Configures `ACTION_SEND` for `image/*` via Expo config plugin.
  - Resolves Android `content://` URIs via `ContentResolver` (`OpenableColumns.DISPLAY_NAME`) and exposes `file.fileName` (plus `shareIntent.text` / `shareIntent.meta`) to JavaScript.
- **Data Extraction:** Pure TypeScript regex parser (no OCR/ML library required).
  - Eliminates ~10–15 MB of ML Kit binaries, OCR latency, currency symbol (`₹`) misreads, and GPay UI layout drift.
- **Local Database:** `expo-sqlite` (modern JSI API) with thin typed repositories and versioned SQL migrations.
  - Zero ORM bloat; fast, reliable, ACID-compliant local storage.
- **State Management:** `zustand` for lightweight UI state; SQLite acts as the single source of truth.
- **Local Notifications & Indicators:** In-app uncategorized queue badge/banner as primary UX, with optional local-only notifications via `expo-notifications`.
- **Offline Backup & Restore:** `expo-file-system` + `expo-sharing` + `expo-document-picker` to export/import versioned JSON or SQLite database snapshots via Android's Storage Access Framework (SAF).

---

## 4. Development Workflow (Arch Linux + EAS)

You can develop the entire application using **EAS Development Builds** without installing Android Studio or the Android SDK locally:

1. **Front-load native dependencies in Milestone 1:** Install all native Expo packages upfront (`expo-share-intent`, `expo-linking`, `expo-sqlite`, `expo-file-system`, `expo-sharing`, `expo-document-picker`, `expo-notifications`, `expo-dev-client`).
2. **Build once on EAS:** Run `eas build --profile development --platform android` to generate a custom development APK containing all native modules and Share Intent filters.
3. **Install on a physical Android phone:** A real phone is preferable to an emulator because testing requires real Google Pay shares.
4. **Iterate instantly over Metro:** Run `npx expo start --dev-client` on Arch Linux. All TypeScript, UI, parser, SQLite query, and categorization edits reload immediately via Fast Refresh without triggering new EAS builds.
5. **Rebuild only on native changes:** Only run `eas build` again when adding native libraries or editing `app.json` native config (typically 2–4 builds total for the project, well within EAS's free tier).
6. **Optional lightweight Arch tooling:** Installing `android-tools` (`sudo pacman -S android-tools`, ~5 MB) gives you `adb reverse` for reliable USB Metro connections and `adb logcat` for native debugging without needing the full Android SDK.

*(Local native builds via `jdk17-openjdk` + Android cmdline-tools remain an optional upgrade later if you ever want fully offline native compilation.)*

---

## 5. Architecture & Implementation Approach

### 5.1 Modular Directory Structure

- `src/features/share-intake/`: Root `useShareIntent` listener, payload extraction, and intent reset handling.
- `src/features/parser/`: Pure TypeScript GPay filename/title parser (100% unit-testable with Jest/Vitest).
- `src/features/categorization/`: Recipient normalization, lookup, learning, and backfill logic.
- `src/data/db/`: `expo-sqlite` setup, schema migrations, and typed repositories (`categories`, `recipients`, `transactions`).
- `src/store/`: Lightweight Zustand store for UI state and uncategorized counts.
- `app/`: Expo Router screens (Transaction History, Uncategorized Queue, Manual Add/Edit Sheet, Category Management, Backup/Settings).

### 5.2 Database Schema (SQLite)

```sql
CREATE TABLE categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  color TEXT,
  icon TEXT,
  is_default INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE recipients (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  normalized_name TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  last_seen_at INTEGER NOT NULL
);

CREATE TABLE transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  amount_minor INTEGER NOT NULL,          -- Stored in paise/cents to prevent float drift
  currency TEXT NOT NULL DEFAULT 'INR',
  direction TEXT NOT NULL DEFAULT 'debit', -- 'debit' ('To') | 'credit' ('From')
  recipient_id INTEGER NOT NULL REFERENCES recipients(id),
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  occurred_at INTEGER NOT NULL,           -- Unix timestamp in milliseconds
  fingerprint TEXT NOT NULL UNIQUE,       -- Deterministic deduplication key
  raw_share_title TEXT,                   -- Original shared filename/title for audit/debugging
  source TEXT NOT NULL DEFAULT 'gpay_share',
  created_at INTEGER NOT NULL
);
```

Storing `category_id` on both `recipients` (learned default) and `transactions` (actual assigned category) lets users override individual transactions without breaking the learned mapping for that recipient.

### 5.3 Extraction & Parsing Pipeline

Primary filename pattern observed from GPay:

```text
1796369482 - 10.00 To K M STORES on Google Pay.png
```

Regex parser specification:

```ts
const GPAY_TITLE_REGEX =
  /^(\d{10,13})\s*-\s*([\d,]+(?:\.\d{1,2})?)\s+(To|From)\s+(.+?)(?:\s+on\s+Google\s+Pay)?(?:\.\w+)?$/i;
```

Pipeline steps:
1. Receive `shareIntent` via `useShareIntent()`.
2. Inspect candidate strings in order: `shareIntent.files?.[0]?.fileName`, `shareIntent.meta?.title`, `shareIntent.text`.
3. Parse:
   - Epoch timestamp: normalize 10-digit seconds (`* 1000`) or 13-digit milliseconds to Unix ms.
   - Amount: strip commas, convert cleanly to integer minor units (`Math.round(parseFloat(raw) * 100)` or string-based decimal scaling to avoid float precision issues).
   - Direction: `To` -> `debit`, `From` -> `credit`.
   - Recipient display name: trimmed match group 4.
4. Immediately reset the share intent (`resetShareIntent()`) so app reloads do not re-process it.

### 5.4 Transaction Creation, Deduplication & Categorization Workflow

1. **Normalize recipient:** `displayName.trim().toLowerCase().replace(/\s+/g, ' ')`.
2. **Compute deduplication fingerprint:** `sha256` or canonical key of `${occurred_at_sec}|${amount_minor}|${direction}|${normalized_name}`.
   - Because the GPay filename carries second-level epoch precision, duplicate shares of the same screenshot are reliably blocked with an `"Already recorded"` toast.
3. **Lookup recipient in `recipients`:**
   - **Known with `category_id`:** Insert transaction with that `category_id`, update `recipients.last_seen_at`, show brief confirmation.
   - **New or `category_id IS NULL`:** Upsert recipient, insert transaction with `category_id = NULL`, update uncategorized count badge (and optionally fire local notification).
4. **Learning step:** When the user assigns a category to an uncategorized recipient:
   - Update `recipients.category_id`.
   - Update all transactions for that `recipient_id` where `category_id IS NULL`.

### 5.5 Error Handling & Fallbacks

- **Unmatched filename format** (e.g., manual phone screenshot or renamed image): Open the manual Transaction Entry sheet (pre-filling timestamp = now) so the user can enter details in seconds.
- **Duplicate share:** Skip insert cleanly and notify user.
- **Invalid/empty share payload:** Display a concise error toast and return to the dashboard.

### 5.6 Offline Backup & Restore Strategy

- **Export:** Serialize `categories`, `recipients`, and `transactions` into a versioned JSON file (`moneyme-backup-v1-YYYY-MM-DD.json`) in app cache via `expo-file-system` and share/save using `expo-sharing` (or SAF directory picker). Also support raw SQLite DB file export.
- **Import:** Pick a backup JSON via `expo-document-picker`, validate schema version, and restore inside a single SQLite transaction (supporting merge-by-fingerprint or full replace).

---

## 6. Technical Limitations & Risks

1. **Direct Share Sheet payload verification (Highest priority):** We verified the filename format on a saved GPay image. In Milestone 1, we must confirm on a physical Android device whether GPay's direct **Share screenshot** button passes that exact string in `file.fileName`, `shareIntent.meta.title`, or `shareIntent.text`.
2. **GPay filename format changes:** If Google Pay changes its exported filename template in a future update, the regex parser will need an update. Isolating the parser behind a versioned strategy array makes adding new patterns trivial.
3. **Omitted secondary fields:** Skipping OCR means optional payment notes (e.g., `"curd"`) and payment rail labels (`"UPI Lite - Canara Bank"`) are not captured automatically. Users can still add notes manually if desired, and on-device OCR remains a clean future add-on if ever needed.
4. **Recipient name variance:** Merchants with slightly different UPI names (e.g., `"Zomato"` vs `"Zomato Limited"`) will initially appear as separate recipients. Exact normalized matching handles the majority of cases cleanly; recipient alias merging can be added later without ML complexity.
5. **Foreground activity launch:** Android Share Intents launch MoneyMe into the foreground. Keep the intake handler fast (<100 ms) with immediate feedback so the flow feels effortless.

---

## 7. Phased Implementation Roadmap

### Milestone 1 – Project Setup, Native Dependencies & Share Payload Probe
- Initialize Expo TypeScript project (`expo-router`, `expo-sqlite`, `expo-share-intent`, `expo-linking`, `expo-file-system`, `expo-sharing`, `expo-document-picker`, `expo-notifications`, `expo-dev-client`, `zustand`).
- Configure `app.json` plugins (`image/*` Android intent filter, app scheme) and `eas.json` (`development` and `preview` APK profiles).
- Build first EAS Development APK, install on Android phone, share a real GPay receipt, and verify the exact `shareIntent` payload fields.

### Milestone 2 – Parser & Local Database Layer
- Implement pure TypeScript GPay filename parser (`To`/`From`, commas, decimals, 10/13-digit timestamps) with comprehensive unit tests.
- Implement SQLite initialization, versioned migrations, default categories seed, repositories, and duplicate fingerprint checks.

### Milestone 3 – Core End-to-End Share-to-History Flow
- Wire Share Intent -> Parser -> SQLite insert -> Toast/Confirmation -> Transaction History screen.
- Build manual transaction add/edit sheet and unmatched-share fallback.

### Milestone 4 – Smart Recipient Auto-Categorization
- Build recipient normalization, uncategorized indicator banner/badge, and optional local notification.
- Build quick-categorize queue that saves `recipient -> category` mappings and backfills uncategorized transactions.
- Verify automatic categorization on repeat shares from the same recipient.

### Milestone 5 – Categories, Summaries & Offline Backup
- Add category management (create/edit/delete) and basic monthly/category spending summaries.
- Implement offline JSON backup export and restore with conflict-safe deduplication.
- Build release/preview APK via EAS and validate cold-start speed and APK size.
