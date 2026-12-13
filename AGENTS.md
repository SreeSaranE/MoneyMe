# AGENTS.md

Engineering guide for AI coding agents working in the **MoneyMe** repository.

## Project Summary

MoneyMe is an **offline-first Android personal expense manager** built with React Native, Expo (`~58`), Expo Router, `expo-sqlite`, `expo-share-intent`, and Zustand.

Core product principles:
- **100% offline**: no backend servers, no cloud APIs, no telemetry, no accounts.
- **Filename-based GPay parsing**: extracts transaction metadata from shared Google Pay screenshot filenames (e.g. `1796369482 - 10.00 To K M STORES on Google Pay.png`). Do not introduce OCR or ML dependencies.
- **Android-first**: iOS share intent is intentionally disabled (`"disableIOS": true` in `app.json`).
- **Expo Development Build required**: `expo-share-intent` injects native Android intent filters (`image/*`), so Expo Go is unsupported.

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
app/                      Expo Router screens & root layout
src/components/           Presentational React Native components
src/store/                Zustand store (UI facade over SQLite)
src/data/db/              SqliteExecutor contract, expo-sqlite client, migrations, seed
src/data/repositories/    Synchronous typed SQLite repositories
src/features/parser/      Pure GPay filename parser & normalizer
src/features/share-intake/ShareIntent listener, intake pipeline, probe utils
src/features/categorization/ Recipient learning service & local notifications
src/features/analytics/   Pure monthly/category summary calculations
src/features/backup/      Pure JSON backup/restore service + Expo file/share IO
src/utils/                Deterministic currency & date formatters
tests/                    Node test suite + custom TS loader + in-memory SQLite helper
```

### Critical Boundary: Keep Core Logic Pure & Node-Testable

All repositories (`src/data/repositories/*`) and domain services (`src/features/parser/*`, `src/features/share-intake/processShareIntent.ts`, `src/features/categorization/categorizationService.ts`, `src/features/analytics/summaryService.ts`, `src/features/backup/backupService.ts`, `src/utils/formatters.ts`) **must not import `react-native`, `expo-sqlite`, or other Expo runtime modules** (type-only imports like `import type { ShareIntent } from "expo-share-intent"` are fine).

Instead, database functions accept `db: SqliteExecutor` (`src/data/db/types.ts`), which is implemented by:
- `src/data/db/client.ts` (`expo-sqlite`) at runtime on device
- `tests/sqliteTestHelper.ts` (`node:sqlite`) in tests

Platform IO belongs in thin adapters (`src/data/db/client.ts`, `src/features/backup/backupFiles.ts`, `src/features/categorization/notifications.ts`, `src/features/share-intake/ShareIntentListener.tsx`).

---

## Core Invariants & Conventions

### Money & Timestamps
- **Integer minor units only**: Store and compute all monetary values as positive safe integers in minor units (`amountMinor`, paise: `₹10.00` → `1000`). Parse strings via `parseAmountToMinorUnits()` (`src/features/parser/normalizer.ts`) without floating-point arithmetic.
- **Timestamps**: Stored in SQLite as Unix **milliseconds** (`occurred_at`, `created_at`, `last_seen_at`). Fingerprints truncate to Unix **seconds** (`v1:{epochSec}|{amountMinor}|{direction}|{normalizedRecipient}`).
- **Formatting**: Use `src/utils/formatters.ts` for deterministic Indian grouping (`₹1,25,000.50`) and dates so formatting is identical across Hermes and Node.

### SQLite & Migrations
- SQLite (`moneyme.db`) is the single source of truth; Zustand (`useTransactionStore`) is a synchronized snapshot refreshed via `readSnapshot()` after every mutation.
- Schema versions are tracked via `PRAGMA user_version` in `src/data/db/migrations.ts`.
- **Never edit existing migrations in place** once released; append a new `Migration` object with an incremented `version`.
- Always preserve `PRAGMA foreign_keys = ON;` and wrap multi-statement writes in `db.withTransactionSync(...)`.

### Deduplication & Categorization
- `recordTransaction()` atomically checks `fingerprint`, upserts the recipient by `normalized_name`, and inherits `recipient.categoryId` unless `categoryIdOverride` is explicitly provided.
- `categories` deletion cascades as `ON DELETE SET NULL` on both `recipients.category_id` and `transactions.category_id`.
- `learnRecipientCategory()` updates `recipients.category_id` and backfills **only** `transactions` where `category_id IS NULL` for that recipient.
- `forgetRecipientCategory()` clears `recipients.category_id` without modifying past transactions.

### Share Intent Handling
- `app/+native-intent.tsx` redirects incoming share deep links (`dataUrl=`, `ShareKey`) to `/` so Expo Router never shows an Unmatched Route screen.
- `ShareIntentListener` deduplicates repeated effect runs with a JSON signature ref and immediately calls `resetShareIntent()` after processing so reloads do not re-ingest shares.
- To support new GPay filename formats, add a new `ParserStrategy` function to `PARSER_STRATEGIES` in `src/features/parser/gpayParser.ts` and add unit tests in `tests/parser.test.ts`.

### Backup & Restore
- Backups (`BACKUP_SCHEMA_VERSION = 1`) serialize **natural keys** (`categoryName`, `normalizedName`, `fingerprint`) instead of SQLite autoincrement IDs so merge/replace restores are portable across devices.
- Always validate untrusted JSON via `parseAndValidateBackup()` before touching SQLite, and execute restores inside a single `withTransactionSync`.

### TypeScript & Imports
- `strict: true` is enabled. Keep types explicit and avoid `any`.
- Use the `@/*` path alias for imports from `src/*` (resolved by TypeScript, Metro, and `tests/ts-loader.mjs`).

### Native Dependencies & Git Hygiene
- Adding a native Expo module or modifying `app.json` plugins requires rebuilding the EAS Development APK (`eas build --profile development --platform android`).
- Do not commit `samples/`, `.agents/`, or generated `/android` and `/ios` directories (all gitignored).
