# MoneyMe

An offline-first Android personal expense manager built with **React Native + Expo**. Share a Google Pay receipt screenshot directly from Android's Share Sheet and MoneyMe logs the transaction automatically from its filename—no OCR, no cloud APIs, no accounts, and no backend server.

---

## Features

- **Zero-OCR GPay Share Intake** — Parses timestamp, amount (in exact integer paise), direction, and recipient from shared Google Pay receipt filenames (e.g. `1796369482 - 10.00 To K M STORES on Google Pay.png`), with a fallback manual entry sheet when a share does not match.
- **Quick Actions & Self Transfers** — Radial `+` action menu for **Income**, **Expense**, and **Self Transfer**; account-to-account transfers are tracked on both accounts and excluded from monthly Spend/Income totals.
- **Smart Auto-Categorization** — Direction-scoped categories and learned per-recipient rules that backfill uncategorized history, auto-categorize future shares, and optionally notify when new recipients need review.
- **Accounts & Analytics** — Per-account summaries with active/historical grouping, dedicated **Manage Accounts** setup, 7-day spend chart, and monthly cash flow & category breakdowns.
- **Privacy & Design** — One-tap **Hide Amounts** masking toggle and automatic Light/Dark monochrome themes.
- **Offline Backup & Restore** — Portable JSON export/import via Android's Share Sheet and Document Picker with **Merge** or **Replace** restore modes.
- **Deterministic Deduplication** — Second-precision transaction fingerprints prevent duplicate entries across repeated shares and restores.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Framework | React Native `0.88`, Expo `~58`, TypeScript `~6` |
| Navigation | `expo-router` |
| Storage | `expo-sqlite` (SQLite v6 migrations, `PRAGMA foreign_keys = ON`) |
| State | `zustand` |
| Share & Files | `expo-share-intent`, `expo-file-system`, `expo-sharing`, `expo-document-picker` |
| Notifications | `expo-notifications` (local only) |
| Testing | `node:test` + `node:sqlite` |

---

## Getting Started

### Prerequisites

- **Node.js 22.5+** and **npm** (required for `node:sqlite` in the test suite)
- **EAS CLI** (`npm install -g eas-cli`) or a local Android SDK

> **Note:** Android Share Intent filters (`expo-share-intent`) require native `AndroidManifest.xml` configuration, so **Expo Go is unsupported**. Run MoneyMe with an **Expo Development Build** on Android.

### Install & Verify

```bash
npm install
npm run typecheck
npm test
```

### Build & Run on Android

```bash
# Build a development APK via EAS
eas build --profile development --platform android

# Start Metro for the installed development client
npm run start:dev
```

Or build and launch directly with a local Android SDK:

```bash
npm run android
```

---

## Project Structure

```text
MoneyMe/
├── app/
│   ├── (tabs)/               # Bottom-tab screens (Home, Accounts, Summary, Settings)
│   ├── (onboarding)/         # First-run setup flow
│   ├── transactions.tsx      # Full transaction history & filtering
│   ├── transaction-form.tsx  # Add / edit income & expense transactions + fallback intake
│   ├── self-transfer.tsx     # 4-step self-transfer wizard & editor
│   ├── manage-accounts.tsx   # Account selection & custom accounts
│   ├── categories.tsx        # Category CRUD, review queue & learned rules
│   └── probe.tsx             # Share intent diagnostics & simulator
├── src/
│   ├── components/           # Reusable UI primitives, charts, numpad & Floating BottomNav
│   ├── data/                 # SQLite client, migrations (v1–v6), seeds & repositories
│   ├── features/             # Pure parser, share intake, categorization, analytics & backup
│   ├── hooks/                # Custom hooks (e.g. reduce-motion preference)
│   ├── store/                # Zustand store over SQLite
│   ├── theme/                # Monochrome Light/Dark color tokens & typography
│   └── utils/                # Deterministic currency & date formatters
└── tests/                    # Unit & SQLite integration tests
```

---

## Scripts

| Command | Description |
| --- | --- |
| `npm start` | Start Expo Metro bundler |
| `npm run start:dev` | Start Metro for Expo Development Client |
| `npm run android` | Build and run locally on Android |
| `npm run typecheck` | Typecheck app (`tsconfig.json`) and tests (`tsconfig.test.json`) |
| `npm test` | Run all unit & SQLite integration tests |
