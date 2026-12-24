import type { SqliteExecutor } from "./types";

export interface Migration {
  version: number;
  name: string;
  disableForeignKeys?: boolean;
  up(db: SqliteExecutor): void;
}

export const MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    name: "initial_schema",
    up(db) {
      db.execSync(`
        CREATE TABLE IF NOT EXISTS categories (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL UNIQUE,
          color TEXT,
          icon TEXT,
          is_default INTEGER NOT NULL DEFAULT 0,
          created_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS recipients (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          normalized_name TEXT NOT NULL UNIQUE,
          display_name TEXT NOT NULL,
          category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
          last_seen_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS transactions (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
          currency TEXT NOT NULL DEFAULT 'INR',
          direction TEXT NOT NULL DEFAULT 'debit' CHECK (direction IN ('debit', 'credit')),
          recipient_id INTEGER NOT NULL REFERENCES recipients(id),
          category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
          occurred_at INTEGER NOT NULL,
          fingerprint TEXT NOT NULL UNIQUE,
          raw_share_title TEXT,
          source TEXT NOT NULL DEFAULT 'gpay_share' CHECK (source IN ('gpay_share', 'manual')),
          created_at INTEGER NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_transactions_occurred_at
          ON transactions (occurred_at DESC);

        CREATE INDEX IF NOT EXISTS idx_transactions_recipient_id
          ON transactions (recipient_id);

        CREATE INDEX IF NOT EXISTS idx_transactions_category_id
          ON transactions (category_id);

        CREATE INDEX IF NOT EXISTS idx_recipients_category_id
          ON recipients (category_id);
      `);
    },
  },
  {
    version: 2,
    name: "transaction_details_and_app_settings",
    up(db) {
      db.execSync(`
        ALTER TABLE transactions ADD COLUMN account TEXT NOT NULL DEFAULT 'GPay';
        ALTER TABLE transactions ADD COLUMN description TEXT;

        CREATE TABLE IF NOT EXISTS app_settings (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL
        );
      `);
    },
  },
  {
    version: 3,
    name: "transaction_products",
    up(db) {
      db.execSync(`
        ALTER TABLE transactions ADD COLUMN products TEXT;
      `);
    },
  },
  {
    version: 4,
    name: "indexes_and_category_uniqueness",
    up(db) {
      // Collapse any legacy case-insensitive duplicate categories before adding unique index.
      const rows = db.getAllSync<{ id: number; name: string }>(
        "SELECT id, name FROM categories ORDER BY id ASC"
      );
      const canonicalByLower = new Map<string, number>();
      for (const row of rows) {
        const key = row.name.trim().toLowerCase();
        const canonicalId = canonicalByLower.get(key);
        if (canonicalId !== undefined) {
          db.runSync(
            "UPDATE transactions SET category_id = ? WHERE category_id = ?",
            [canonicalId, row.id]
          );
          db.runSync(
            "UPDATE recipients SET category_id = ? WHERE category_id = ?",
            [canonicalId, row.id]
          );
          db.runSync("DELETE FROM categories WHERE id = ?", [row.id]);
        } else {
          canonicalByLower.set(key, row.id);
        }
      }

      db.execSync(`
        CREATE UNIQUE INDEX IF NOT EXISTS idx_categories_name_nocase
          ON categories (lower(name));

        CREATE INDEX IF NOT EXISTS idx_transactions_occurred_at_id
          ON transactions (occurred_at DESC, id DESC);

        CREATE INDEX IF NOT EXISTS idx_transactions_category_occurred
          ON transactions (category_id, occurred_at DESC, id DESC);

        CREATE INDEX IF NOT EXISTS idx_recipients_last_seen_at
          ON recipients (last_seen_at DESC);
      `);

      // Mark already-populated databases as seeded so deleting all categories does not resurrect defaults.
      const existingCount = db.getFirstSync<{ count: number }>(
        "SELECT COUNT(*) AS count FROM categories"
      );
      if ((existingCount?.count ?? 0) > 0) {
        db.runSync(
          `INSERT INTO app_settings (key, value)
           VALUES ('default_categories_seeded', '1')
           ON CONFLICT(key) DO UPDATE SET value = '1'`
        );
      }
    },
  },
  {
    version: 5,
    name: "direction_scoped_categories",
    disableForeignKeys: true,
    up(db) {
      db.execSync(`
        CREATE TABLE categories_v5 (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          direction TEXT NOT NULL DEFAULT 'debit' CHECK (direction IN ('debit', 'credit')),
          color TEXT,
          icon TEXT,
          is_default INTEGER NOT NULL DEFAULT 0,
          created_at INTEGER NOT NULL
        );

        INSERT INTO categories_v5 (id, name, direction, color, icon, is_default, created_at)
        SELECT id, name, 'debit', color, icon, is_default, created_at
        FROM categories;

        DROP TABLE categories;
        ALTER TABLE categories_v5 RENAME TO categories;

        CREATE UNIQUE INDEX IF NOT EXISTS idx_categories_direction_name_nocase
          ON categories (direction, lower(name));

        ALTER TABLE recipients
          ADD COLUMN credit_category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL;

        CREATE INDEX IF NOT EXISTS idx_recipients_credit_category_id
          ON recipients (credit_category_id);

        UPDATE transactions
        SET category_id = NULL
        WHERE direction = 'credit'
          AND category_id IN (SELECT id FROM categories WHERE direction = 'debit');
      `);
    },
  },
  {
    version: 6,
    name: "self_transfers",
    disableForeignKeys: true,
    up(db) {
      db.execSync(`
        CREATE TABLE transactions_v6 (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
          currency TEXT NOT NULL DEFAULT 'INR',
          direction TEXT NOT NULL DEFAULT 'debit' CHECK (direction IN ('debit', 'credit', 'transfer')),
          recipient_id INTEGER REFERENCES recipients(id),
          category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
          occurred_at INTEGER NOT NULL,
          fingerprint TEXT NOT NULL UNIQUE,
          raw_share_title TEXT,
          source TEXT NOT NULL DEFAULT 'gpay_share' CHECK (source IN ('gpay_share', 'manual')),
          account TEXT NOT NULL DEFAULT 'GPay',
          to_account TEXT,
          description TEXT,
          products TEXT,
          created_at INTEGER NOT NULL,
          CHECK (
            (direction = 'transfer' AND recipient_id IS NULL AND category_id IS NULL AND to_account IS NOT NULL AND length(trim(to_account)) > 0)
            OR
            (direction IN ('debit', 'credit') AND recipient_id IS NOT NULL AND to_account IS NULL)
          )
        );

        INSERT INTO transactions_v6 (
          id,
          amount_minor,
          currency,
          direction,
          recipient_id,
          category_id,
          occurred_at,
          fingerprint,
          raw_share_title,
          source,
          account,
          to_account,
          description,
          products,
          created_at
        )
        SELECT
          id,
          amount_minor,
          currency,
          direction,
          recipient_id,
          category_id,
          occurred_at,
          fingerprint,
          raw_share_title,
          source,
          account,
          NULL,
          description,
          products,
          created_at
        FROM transactions;

        DROP TABLE transactions;
        ALTER TABLE transactions_v6 RENAME TO transactions;

        CREATE INDEX IF NOT EXISTS idx_transactions_occurred_at
          ON transactions (occurred_at DESC);

        CREATE INDEX IF NOT EXISTS idx_transactions_recipient_id
          ON transactions (recipient_id);

        CREATE INDEX IF NOT EXISTS idx_transactions_category_id
          ON transactions (category_id);

        CREATE INDEX IF NOT EXISTS idx_transactions_occurred_at_id
          ON transactions (occurred_at DESC, id DESC);

        CREATE INDEX IF NOT EXISTS idx_transactions_category_occurred
          ON transactions (category_id, occurred_at DESC, id DESC);
      `);
    },
  },
  {
    version: 7,
    name: "recurring_payments",
    up(db) {
      db.execSync(`
        CREATE TABLE IF NOT EXISTS recurring_payments (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          normalized_name TEXT NOT NULL,
          amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
          currency TEXT NOT NULL DEFAULT 'INR',
          direction TEXT NOT NULL DEFAULT 'debit' CHECK (direction IN ('debit', 'credit')),
          interval TEXT NOT NULL CHECK (interval IN ('daily', 'weekly', 'monthly', 'yearly')),
          day_of_month INTEGER CHECK (day_of_month IS NULL OR (day_of_month BETWEEN 1 AND 31)),
          day_of_week INTEGER CHECK (day_of_week IS NULL OR (day_of_week BETWEEN 0 AND 6)),
          month_of_year INTEGER CHECK (month_of_year IS NULL OR (month_of_year BETWEEN 0 AND 11)),
          start_date INTEGER NOT NULL,
          account TEXT NOT NULL DEFAULT 'GPay',
          category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
          note TEXT,
          auto_log INTEGER NOT NULL DEFAULT 0 CHECK (auto_log IN (0, 1)),
          reminder_days_before INTEGER CHECK (reminder_days_before IS NULL OR reminder_days_before IN (0, 1, 3)),
          is_paused INTEGER NOT NULL DEFAULT 0 CHECK (is_paused IN (0, 1)),
          last_logged_cycle TEXT,
          last_logged_at INTEGER,
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_recurring_payments_active
          ON recurring_payments (is_paused, created_at DESC);

        CREATE INDEX IF NOT EXISTS idx_recurring_payments_category_id
          ON recurring_payments (category_id);
      `);
    },
  },
];

export function getSchemaVersion(db: SqliteExecutor): number {
  const row = db.getFirstSync<{ user_version: number }>("PRAGMA user_version");
  return row?.user_version ?? 0;
}

export function runMigrations(db: SqliteExecutor): number {
  db.execSync("PRAGMA foreign_keys = ON;");
  let currentVersion = getSchemaVersion(db);

  for (const migration of MIGRATIONS) {
    if (migration.version <= currentVersion) {
      continue;
    }

    if (migration.disableForeignKeys) {
      db.execSync("PRAGMA foreign_keys = OFF;");
    }
    try {
      db.withTransactionSync(() => {
        migration.up(db);
        db.execSync(`PRAGMA user_version = ${migration.version};`);
        if (migration.disableForeignKeys) {
          const fkViolations = db.getAllSync<Record<string, unknown>>(
            "PRAGMA foreign_key_check;"
          );
          if (fkViolations.length > 0) {
            throw new Error(
              `Foreign key violation after migration v${migration.version}`
            );
          }
        }
      });
    } finally {
      if (migration.disableForeignKeys) {
        db.execSync("PRAGMA foreign_keys = ON;");
      }
    }

    currentVersion = migration.version;
  }

  return currentVersion;
}
