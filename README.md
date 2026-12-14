# MoneyMe

An offline-first Android personal expense manager built with **React Native + Expo** that eliminates manual expense entry by capturing shared **Google Pay (GPay)** transaction receipt screenshots directly from the Android Share Sheet.

MoneyMe parses transaction metadata directly from the shared GPay filename—no OCR, no cloud APIs, no backend server, and no mandatory internet connection.

---

## Features

- **Zero-OCR Google Pay Share Intake**
  - Share any GPay receipt screenshot to MoneyMe via Android's Share Sheet (`ACTION_SEND` for `image/*`).
  - Extracts timestamp, amount (in exact integer paise), direction (`To` = debit, `From` = credit), and recipient from filenames such as:
    ```text
    1796369482 - 10.00 To K M STORES on Google Pay.png
    ```
  - Evaluates `fileName`, `meta.title`, and `text` in priority order and falls back to a pre-filled manual entry sheet with image preview for non-GPay screenshots.
- **Deterministic Deduplication**
  - Computes a canonical second-precision fingerprint (`v1:{epochSec}|{amountMinor}|{direction}|{normalizedRecipient}`) to block duplicate shares cleanly.
- **Smart Memory-Based Auto-Categorization**
  - First-time recipients are saved uncategorized and surfaced via an in-app banner/badge and an optional local notification.
  - Assigning a category saves a local `recipient → category` rule, backfills existing uncategorized transactions for that recipient, and auto-categorizes all future payments from that recipient offline.
  - Individual transactions can still be overridden without breaking the learned rule, and learned rules can be edited or forgotten anytime.
- **Manual Entry & Editing**
  - Add, edit, or delete transactions with debit/credit toggle, category picker, and a *"Remember for future payments"* switch.
- **Categories & Monthly Summaries**
  - Seeded with 9 default categories (`Food & Dining`, `Groceries`, `Transport`, `Shopping`, `Bills & Utilities`, `Health`, `Entertainment`, `Transfers`, `Other`) with full create/edit/delete support.
  - Monthly overview showing total spent, total received, net cash flow, and a sorted per-category spending breakdown.
- **Offline JSON Backup & Restore**
  - Export all local categories, learned recipient rules, and transactions to a versioned portable JSON file (`moneyme-backup-v1-YYYY-MM-DD.json`) via the native Share Sheet.
  - Import backups via Android's Document Picker with strict schema validation and atomic SQLite restore in **Merge** (skip duplicates by fingerprint) or **Replace** mode.
- **Share Payload Probe (`/probe`)**
  - Built-in diagnostics screen displaying SQLite status, raw `ShareIntent` payloads, pattern match status, and one-tap simulated GPay/unmatched shares for development.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Framework | React Native `0.88`, Expo `~58`, TypeScript `~6` |
| Routing | `expo-router` (file-based navigation) |
| Share Intake | `expo-share-intent`, `expo-linking` |
| Local Storage | `expo-sqlite` (synchronous JSI API, WAL mode, versioned SQL migrations) |
| State Management | `zustand` (UI state facade over SQLite) |
| Notifications | `expo-notifications` (local-only, best-effort) |
| Backup / Files | `expo-file-system`, `expo-sharing`, `expo-document-picker` |
| Testing | Node.js built-in test runner (`node:test`) + in-memory `node:sqlite` |

---

## Project Structure

```text
MoneyMe/
├── app/                          # Expo Router screens
│   ├── _layout.tsx               # Root Stack, ShareIntentProvider, ShareIntentListener, ToastBanner
│   ├── +native-intent.tsx        # Redirects Android share-intent deep links to "/"
│   ├── index.tsx                 # Transaction history dashboard & totals
│   ├── transaction-form.tsx      # Modal form for manual add, edit, and unmatched share fallback
│   ├── categorize.tsx            # Uncategorized recipient queue & learned rules manager
│   ├── summary.tsx               # Monthly cash flow & category breakdown
│   ├── categories.tsx            # Category CRUD with color swatches
│   ├── settings.tsx              # Navigation hub, offline JSON backup/restore, diagnostics link
│   └── probe.tsx                 # Native health check, raw ShareIntent inspector & simulator
├── src/
│   ├── components/               # Shared UI components (TransactionRow, ToastBanner)
│   ├── data/
│   │   ├── db/                   # SQLite client, SqliteExecutor interface, migrations, default seed
│   │   └── repositories/         # Typed synchronous repositories (categories, recipients, transactions)
│   ├── features/
│   │   ├── analytics/            # Pure monthly & category summary aggregation
│   │   ├── backup/               # Pure JSON backup/restore service + Expo file/share IO
│   │   ├── categorization/       # Recipient queue/learning service + local notifications
│   │   ├── parser/               # Pure TypeScript GPay filename parser & normalizer
│   │   └── share-intake/         # ShareIntentListener, intake pipeline, probe helpers
│   ├── store/                    # Zustand store (useTransactionStore)
│   └── utils/                    # Deterministic INR currency & date formatters
├── tests/                        # Unit & integration tests using node:test + node:sqlite
├── docs/
│   ├── feasibility-report.md     # Architecture, constraints, and milestone roadmap
│   └── ui-redesign-preview.html  # Interactive HTML preview for planned UI redesign
├── app.json                      # Expo config & native plugins (Android image/* intent filter)
├── eas.json                      # EAS Build profiles (development, preview, production)
└── package.json
```

---

## Prerequisites

- **Node.js 22.5+** (required for `node:sqlite` when running the test suite) and **npm**
- **EAS CLI** (`npm install -g eas-cli`) or a local Android SDK for building native binaries

> **Important:** Because Android Share Intent integration requires native `AndroidManifest.xml` intent filters (`expo-share-intent`), **Expo Go cannot be used**. You must run MoneyMe in an **Expo Development Build** on a physical Android device or emulator.

---

## Getting Started

### 1. Install dependencies

```bash
npm install
```

### 2. Run typechecking and unit tests

```bash
npm run typecheck
npm test
```

### 3. Build an Android Development APK (via EAS)

```bash
eas build --profile development --platform android
```

Install the resulting APK on your Android device, then start Metro for fast-refresh iteration:

```bash
npm run start:dev
```

*(Alternatively, if you have the Android SDK installed locally, run `npm run android`.)*

---

## Available Scripts

| Command | Description |
| --- | --- |
| `npm start` | Start Expo Metro bundler |
| `npm run start:dev` | Start Metro for Expo Development Client |
| `npm run android` | Build and run locally on Android |
| `npm run ios` | Build and run locally on iOS |
| `npm run web` | Start Expo web target |
| `npm run typecheck` | Run TypeScript checks across both app (`tsconfig.json`) and tests (`tsconfig.test.json`) |
| `npm test` | Run all unit & SQLite integration tests via Node's native test runner |

---

## Database Schema

MoneyMe stores all data locally in `moneyme.db` with `PRAGMA foreign_keys = ON` and WAL journaling enabled:

- **`categories`** — `id`, `name` (unique), `color`, `icon`, `is_default`, `created_at`
- **`recipients`** — `id`, `normalized_name` (unique), `display_name`, `category_id` (`ON DELETE SET NULL`), `last_seen_at`
- **`transactions`** — `id`, `amount_minor` (`> 0`, paise), `currency` (`'INR'`), `direction` (`'debit' | 'credit'`), `recipient_id`, `category_id` (`ON DELETE SET NULL`), `occurred_at` (Unix ms), `fingerprint` (unique), `raw_share_title`, `source` (`'gpay_share' | 'manual'`), `created_at`

---

## Documentation

- [Technical Feasibility & Architecture Report](docs/feasibility-report.md)
- [UI Redesign Preview](docs/ui-redesign-preview.html)
- [Agent Engineering Guide](AGENTS.md)
