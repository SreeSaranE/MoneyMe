# AGENTS.md

Engineering guide for AI coding agents working in the **MoneyMe** repository.

## Project Summary

MoneyMe is an **offline-first Android personal expense manager** built with React Native (`0.88.2`), Expo (`~58.1.5`), Expo Router, `expo-sqlite`, `expo-share-intent`, Reanimated `4`, and Zustand.

Core product principles:
- **100% offline**: no backend servers, no cloud APIs, no telemetry, no accounts.
- **Filename-based GPay parsing**: extracts transaction metadata from shared Google Pay screenshot filenames (e.g. `1796369482 - 10.00 To K M STORES on Google Pay.png`). Do not introduce OCR or ML dependencies.
- **Android-first**: iOS share intent is intentionally disabled (`"disableIOS": true` in `app.json`). Default Android `expo-share-intent` filters are replaced by the headless receiver in `plugins/withBackgroundShareIntake.js`.
- **Expo Development Build required**: `plugins/withBackgroundShareIntake.js` injects native Android `ShareReceiverActivity` and `ShareHeadlessTaskService` components (`image/*`), so Expo Go is unsupported.

---

## Verification Commands

Always run both commands after making code changes:

```bash
npm run typecheck
npm test
```

- `npm run typecheck` checks both `tsconfig.json` (app/src) and `tsconfig.test.json` (tests + src with Node types).
- `npm test` runs `node --import ./tests/ts-loader.mjs --test 'tests/*.test.ts'` using Node's native test runner and `node:sqlite` (`DatabaseSync(":memory:")`). There is no Jest or Vitest in this repo.

---

## Phase Completion Logging

After each successful phase completion (once `npm run typecheck` and `npm test` pass), append a concise entry to `docs/log.md` recording:
- Date and phase/milestone name
- Summary of completed changes and key files touched
- Verification results (`typecheck` and test suite status)

---

## Architecture & Module Boundaries

```text
app/                          Expo Router screens, root layout & onboarding flow
plugins/                      Custom Expo config plugins (background share intake, Android ABIs)
src/components/               Presentational RN components, home panes, form steps & ui primitives
src/hooks/                    Custom hooks (useReduceMotion)
src/theme/                    Light/Dark monochrome tokens, ThemeProvider & Geist font constants
src/store/                    Pure Zustand store core (transactionStoreCore.ts) + runtime facade
src/data/db/                  SqliteExecutor contract, expo-sqlite client, migrations (v1–v7), seed
src/data/repositories/        Synchronous typed SQLite repositories
src/features/parser/          Pure GPay filename parser & normalizer
src/features/share-intake/    Headless background runner, ShareIntent listener & routing helpers
src/features/recurring/       Pure recurring schedule/auto-log service + local reminder adapter
src/features/categorization/  Recipient learning service, icon catalog & notification controller
src/features/analytics/       Pure monthly/category/account summary & filter calculations
src/features/backup/          Pure JSON backup/restore service + Expo file/share IO
src/features/onboarding/      Onboarding catalog, state context & step UI helpers
src/utils/                    Pure formatters, BigInt calculator, NumberFlow, clock & wizard helpers
tests/                        16 Node test files + custom TS loader + in-memory SQLite helper
```

### Critical Boundary: Keep Core Logic Pure & Node-Testable

All repositories (`src/data/repositories/*`), store core (`src/store/transactionStoreCore.ts`), and domain/utility modules (`src/features/parser/*`, `src/features/share-intake/processShareIntent.ts`, `src/features/share-intake/backgroundSharePayload.ts`, `src/features/share-intake/backgroundShareRunner.ts`, `src/features/share-intake/shareDeduplicator.ts`, `src/features/share-intake/shareRouting.ts`, `src/features/recurring/recurringService.ts`, `src/features/categorization/categorizationService.ts`, `src/features/categorization/categoryIcons.ts`, `src/features/categorization/categorySuggestions.ts`, `src/features/categorization/notificationController.ts`, `src/features/analytics/*`, `src/features/backup/backupService.ts`, `src/utils/*`) **must not import `react-native`, `expo-sqlite`, or other Expo runtime modules** (type-only imports like `import type { ShareIntent }` are fine).

Instead, database functions accept `db: SqliteExecutor` (`src/data/db/types.ts`), which is implemented by:
- `src/data/db/client.ts` (`expo-sqlite`) at runtime on device
- `tests/sqliteTestHelper.ts` (`node:sqlite`) in tests

Platform IO belongs in thin adapters (`src/data/db/client.ts`, `src/features/backup/backupFiles.ts`, `src/features/categorization/notifications.ts`, `src/features/recurring/recurringNotifications.ts`, `src/features/share-intake/ShareIntentListener.tsx`, `src/features/share-intake/registerBackgroundShareTask.ts`).

---

## Core Invariants & Conventions

### Money, Calculator & Timestamps
- **Integer minor units only**: Store and compute all monetary values as positive safe integers in minor units (`amountMinor`, paise: `₹10.00` → `1000`). Parse strings via `parseAmountToMinorUnits()` (`src/features/parser/normalizer.ts`) without floating-point arithmetic.
- **Calculator arithmetic**: `src/utils/numpadUtils.ts` evaluates expressions (`+`, `-`, `*`, `/`) with exact `BigInt` rational arithmetic and half-up rounding to paise.
- **Timestamps**: Stored in SQLite as Unix **milliseconds** (`occurred_at`, `created_at`, `last_seen_at`, `start_date`, `updated_at`). Fingerprints truncate to Unix **seconds** (`v1:{epochSec}|{amountMinor}|{direction}|{normalizedRecipient}`). Calendar day differences in recurring schedules use `Date.UTC(y, m, d)` to stay DST-safe.
- **Formatting**: Use `src/utils/formatters.ts` for deterministic Indian grouping (`₹1,25,000.50`) and dates so formatting is identical across Hermes and Node.

### SQLite & Migrations
- SQLite (`moneyme.db`) is the single source of truth; Zustand (`useTransactionStore`) is a synchronized snapshot refreshed after every mutation.
- Schema versions are tracked via `PRAGMA user_version` in `src/data/db/migrations.ts` (currently **v7**: `categories`, `recipients`, `transactions`, `app_settings`, `recurring_payments`).
- **Never edit existing migrations in place** once released; append a new `Migration` object with an incremented `version`.
- Always preserve `PRAGMA foreign_keys = ON;` and wrap multi-statement writes in `db.withTransactionSync(...)`.

### Deduplication, Categorization & Recurring Payments
- `recordTransaction()` atomically checks `fingerprint`, upserts the recipient by `normalized_name`, and inherits the direction-specific learned category unless `categoryIdOverride` is explicitly provided.
- Categories are direction-scoped (`debit` / `credit`). `recipients` tracks independent `category_id` (debit) and `credit_category_id` (credit) rules. Deleting a category cascades as `ON DELETE SET NULL` on `recipients`, `transactions`, and `recurring_payments`.
- `learnRecipientCategory()` updates the direction-specific rule on `recipients` and backfills **only** `transactions` where `category_id IS NULL` for that recipient and direction.
- `forgetRecipientCategory()` clears the direction-specific rule without modifying past transactions.
- Self transfers (`direction = 'transfer'`) require `recipient_id IS NULL`, `category_id IS NULL`, and non-empty `to_account`.
- Recurring payments track `last_logged_cycle` for idempotent offline auto-logging (`processDueAutoLogRecurring()`) on bootstrap and app resume.

### Share Intent Handling
- `plugins/withBackgroundShareIntake.js` routes Android `ACTION_SEND`/`ACTION_SEND_MULTIPLE` (`image/*`) to a translucent `ShareReceiverActivity` that starts `ShareHeadlessTaskService` (`MoneyMeBackgroundShare`), logging receipts silently without foregrounding the app.
- `app/+native-intent.tsx` redirects incoming share deep links (`dataUrl=`, `ShareKey`) to `/` so Expo Router never shows an Unmatched Route screen.
- `ShareIntentListener` deduplicates repeated effect runs and immediately calls `resetShareIntent()` after processing so reloads do not re-ingest shares.
- To support new GPay filename formats, add a new `ParserStrategy` function to `PARSER_STRATEGIES` in `src/features/parser/gpayParser.ts` (currently `parseGPayRequestedV1`, `parseGPayFilenameV1`) and add unit tests in `tests/parser.test.ts`.

### UI, Overlays & Typography
- Always use `FONT_FAMILY.*` Geist tokens (`src/theme/tokens.ts`) **without** `fontWeight` so Android renders custom faces accurately.
- Use `useConfirmDialog()` (`src/components/ui/ConfirmDialog.tsx`) for confirmation prompts instead of native `Alert.alert`. `ConfirmDialogHost` renders above `BottomSheetPortalHost` (`zIndex: 950` vs `900`).

### Backup & Restore
- Backups (`BACKUP_SCHEMA_VERSION = 1`) serialize **natural keys** (`categoryName`, `normalizedName`, `fingerprint`, and optional `recurringPayments`) instead of SQLite autoincrement IDs so merge/replace restores are portable and backwards-compatible across devices.
- Always validate untrusted JSON via `parseAndValidateBackup()` before touching SQLite, and execute restores inside a single `withTransactionSync`.

### TypeScript & Imports
- `strict: true` is enabled. Keep types explicit and avoid `any`.
- Use the `@/*` path alias for imports from `src/*` (resolved by TypeScript, Metro, and `tests/ts-loader.mjs`).

### Native Dependencies & Git Hygiene
- Adding a native Expo module or modifying `app.json` plugins requires rebuilding the EAS Development APK (`eas build --profile development --platform android`).
- Do not commit `samples/`, `.agents/`, `ideas/`, `docs/`, or generated `/android` and `/ios` directories (all gitignored).
