import * as SQLite from "expo-sqlite";

import { runMigrations } from "./migrations";
import { seedDefaultCategories } from "./seed";
import type { SqliteBindValue, SqliteExecutor, SqliteRunResult } from "./types";

const DB_NAME = "moneyme.db";

let cachedExecutor: SqliteExecutor | null = null;

function createExpoSqliteExecutor(db: SQLite.SQLiteDatabase): SqliteExecutor {
  let txDepth = 0;

  return {
    execSync(source: string): void {
      db.execSync(source);
    },
    runSync(
      source: string,
      params: readonly SqliteBindValue[] = []
    ): SqliteRunResult {
      const result = db.runSync(source, [...params]);
      return {
        changes: result.changes,
        lastInsertRowId: result.lastInsertRowId,
      };
    },
    getFirstSync<T>(
      source: string,
      params: readonly SqliteBindValue[] = []
    ): T | null {
      return db.getFirstSync<T>(source, [...params]);
    },
    getAllSync<T>(
      source: string,
      params: readonly SqliteBindValue[] = []
    ): T[] {
      return db.getAllSync<T>(source, [...params]);
    },
    withTransactionSync<T>(fn: () => T): T {
      const isOuter = txDepth === 0;
      const savepoint = `moneyme_sp_${txDepth}`;
      db.execSync(isOuter ? "BEGIN IMMEDIATE;" : `SAVEPOINT ${savepoint};`);
      txDepth += 1;

      try {
        const result = fn();
        db.execSync(isOuter ? "COMMIT;" : `RELEASE SAVEPOINT ${savepoint};`);
        return result;
      } catch (err) {
        try {
          db.execSync(
            isOuter
              ? "ROLLBACK;"
              : `ROLLBACK TO SAVEPOINT ${savepoint}; RELEASE SAVEPOINT ${savepoint};`
          );
        } catch {
          // Preserve original error if SQLite already rolled back.
        }
        throw err;
      } finally {
        txDepth -= 1;
      }
    },
  };
}

/**
 * Runs WAL setup, versioned migrations, and initial category seeding on any
 * SqliteExecutor (mobile or test in-memory DB).
 */
export function initializeDatabase(
  db: SqliteExecutor,
  options?: { enableWal?: boolean; nowMs?: number }
): void {
  if (options?.enableWal !== false) {
    db.execSync("PRAGMA journal_mode = WAL;");
  }
  db.execSync("PRAGMA foreign_keys = ON;");
  runMigrations(db);
  seedDefaultCategories(db, options?.nowMs);
}

/**
 * Returns the lazily initialized application SQLite database singleton.
 */
export function getDatabase(): SqliteExecutor {
  if (!cachedExecutor) {
    const rawDb = SQLite.openDatabaseSync(DB_NAME);
    const executor = createExpoSqliteExecutor(rawDb);
    try {
      initializeDatabase(executor);
    } catch (err) {
      try {
        rawDb.closeSync();
      } catch {
        // Ignore close errors after failed init.
      }
      throw err;
    }
    cachedExecutor = executor;
  }
  return cachedExecutor;
}
