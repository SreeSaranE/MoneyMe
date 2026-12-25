# MoneyMe

An offline-first Android personal expense manager built with **React Native + Expo**. Share a Google Pay receipt screenshot directly from Android's Share Sheet and MoneyMe logs the transaction silently in the background from its filename—no OCR, no cloud APIs, no accounts, and no backend server.

---

## Features

- **Zero-OCR Background GPay Share Intake** — Custom headless Android receiver (`plugins/withBackgroundShareIntake.js`) parses timestamp, exact integer paise amount, direction, and recipient from shared Google Pay receipt filenames (e.g. `1796369482 - 10.00 To K M STORES on Google Pay.png`), supporting both completed (`gpay_filename_v1`) and requested-payment (`gpay_requested_v1`) formats, batch shares, and a manual fallback queue.
- **Swipeable 3-Pane Home** — **Overview** (rolling `NumberFlowText` Net Flow hero, obsidian Income/Spending pod, quick actions, `Recurring` next-due bar, expandable Accounts, and recent transactions), **Insights** (monthly cash flow, 7-day spend chart, category breakdowns), and **Categories** (pending queue, learned rules, direction-scoped CRUD).
- **Recurring Payments** — Track daily, weekly, monthly, and yearly bills or income with a `flowPod` monthly summary, `countdown` badges (`Paid` / `Today` / `Tomorrow` / `In Nd` / `Paused`), 1-tap **Mark paid & log now**, offline due-date **Auto-log** on open/resume, local due-date reminder notifications, linked Account & Category, and **Pause / Resume**.
- **Built-In 4×4 Calculator & Fast Entry** — Exact `BigInt` rational calculator (`+`, `-`, `*`, `/` with standard precedence and zero float drift) in Add Transaction, Self Transfer, and the Edit Amount modal, paired with inline frequently used account and recipient ordering.
- **Self Transfers & Accounts** — Account-to-account transfers tracked on both accounts and excluded from monthly Income/Spending totals, plus per-account summaries and dedicated **Manage Accounts** setup.
- **Smart Auto-Categorization** — Direction-scoped categories (`debit` / `credit`) and independent learned per-recipient rules that backfill uncategorized history, auto-categorize future shares, and notify when new recipients need review.
- **Privacy, Theme & Custom Dialogs** — One-tap **Hide Amounts** masking with **Hide balance on startup**, **System / Light / Dark** monochrome Geist themes, and a dedicated theme-aware `ConfirmDialog` for destructive actions.
- **Offline Backup & Restore** — Portable natural-key JSON export/import via Android's Share Sheet and Document Picker (including recurring payments) with atomic **Merge** and **Replace** restore modes.
- **Deterministic Deduplication** — Second-precision transaction fingerprints prevent duplicate entries across repeated shares and restores.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Framework | React Native `0.88.2`, Expo `~58.1.5`, TypeScript `~6.0.3` (`strict: true`) |
| Navigation | `expo-router` `~58.1.2` (`Stack.Protected` onboarding + single-tab Home pager) |
| Storage | `expo-sqlite` `~58.0.20` (SQLite schema v7 migrations, `PRAGMA foreign_keys = ON`) |
| State | `zustand` `^5.1.0` (synchronized snapshot facade over SQLite) |
| UI & Motion | `react-native-reanimated` `4.7.1`, `react-native-keyboard-controller` `1.22.7`, `react-native-svg` `15.16.0`, `@expo-google-fonts/geist` |
| Share & Files | `expo-share-intent` `^9.0.0`, `plugins/withBackgroundShareIntake.js`, `expo-file-system`, `expo-sharing`, `expo-document-picker` |
| Notifications | `expo-notifications` `~58.1.12` (local only: 3 Android channels) |
| Testing | Node.js `node:test` + `node:sqlite` (`165` tests across `40` suites) |

---

## Getting Started

### Prerequisites

- **Node.js 22.5+** and **npm** (required for `node:sqlite` in the test suite)
- **EAS CLI** (`npm install -g eas-cli`) or a local Android SDK

> **Note:** MoneyMe injects native Android Share Intent components via `plugins/withBackgroundShareIntake.js` (and disables `expo-share-intent`'s default Android/iOS filters), so **Expo Go is unsupported**. Run MoneyMe with an **Expo Development Build** on Android.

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
│   ├── (onboarding)/         # First-run setup flow (welcome, setup-accounts, name, finish)
│   ├── (tabs)/               # Single-tab root hosting swipeable Overview / Insights / Categories
│   ├── accounts.tsx          # Per-account summaries & historical breakdown
│   ├── manage-accounts.tsx   # Account selection & custom accounts
│   ├── recurring.tsx         # Recurring payments summary, countdown list & action sheet
│   ├── recurring-form.tsx    # Add / edit recurring payment page
│   ├── self-transfer.tsx     # Self-transfer wizard & editor
│   ├── settings.tsx          # Display name, theme, privacy, backup & restore
│   ├── transaction-form.tsx  # Add / edit transaction wizard (4×4 calculator) & share fallback
│   ├── transactions.tsx      # Full searchable/filterable transaction history
│   ├── +native-intent.tsx    # Redirects share deep links to "/"
│   └── _layout.tsx           # Root Stack, portals, ConfirmDialogHost & ToastBanner
├── plugins/
│   ├── withBackgroundShareIntake.js  # Translucent Android ShareReceiverActivity + HeadlessJs service
│   └── withAndroidArchitectures.js   # Android ABI filter config plugin
├── src/
│   ├── components/           # Home panes, transaction-form steps, pickers, modals & ui primitives
│   ├── data/                 # SQLite client, migrations (v1–v7), seeds & repositories
│   ├── features/             # Parser, share-intake, recurring, categorization, analytics, backup, onboarding
│   ├── hooks/                # Custom hooks (e.g. useReduceMotion)
│   ├── store/                # Pure Zustand store core + runtime wiring
│   ├── theme/                # High-contrast monochrome Light/Dark tokens & Geist typography
│   └── utils/                # Pure formatters, BigInt calculator, NumberFlow, clock & wizard helpers
└── tests/                    # 16 Node unit & SQLite integration test files (165 tests)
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
