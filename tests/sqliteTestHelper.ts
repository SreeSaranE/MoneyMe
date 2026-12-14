import { DatabaseSync } from "node:sqlite";

import { runMigrations } from "@/data/db/migrations";
import { seedDefaultCategories } from "@/data/db/seed";
import type {
  SqliteBindValue,
  SqliteExecutor,
  SqliteRunResult,
} from "@/data/db/types";

export interface TestDatabaseHandle {
  db: SqliteExecutor;
  close(): void;
}

export function createTestDatabase(options?: {
  seed?: boolean;
  nowMs?: number;
  migrate?: boolean;
}): TestDatabaseHandle {
  const raw = new DatabaseSync(":memory:");
  let txDepth = 0;

  const executor: SqliteExecutor = {
    execSync(source: string): void {
      raw.exec(source);
    },
    runSync(
      source: string,
      params: readonly SqliteBindValue[] = []
    ): SqliteRunResult {
      const stmt = raw.prepare(source);
      const res = stmt.run(...params);
      return {
        changes: Number(res.changes),
        lastInsertRowId: Number(res.lastInsertRowid),
      };
    },
    getFirstSync<T>(
      source: string,
      params: readonly SqliteBindValue[] = []
    ): T | null {
      const stmt = raw.prepare(source);
      const row = stmt.get(...params);
      return (row as T | undefined) ?? null;
    },
    getAllSync<T>(
      source: string,
      params: readonly SqliteBindValue[] = []
    ): T[] {
      const stmt = raw.prepare(source);
      return stmt.all(...params) as T[];
    },
    withTransactionSync<T>(fn: () => T): T {
      const isOuter = txDepth === 0;
      const savepoint = `sp_${txDepth}`;
      raw.exec(isOuter ? "BEGIN" : `SAVEPOINT ${savepoint}`);
      txDepth += 1;

      try {
        const result = fn();
        raw.exec(isOuter ? "COMMIT" : `RELEASE SAVEPOINT ${savepoint}`);
        return result;
      } catch (err) {
        try {
          raw.exec(
            isOuter
              ? "ROLLBACK"
              : `ROLLBACK TO SAVEPOINT ${savepoint}; RELEASE SAVEPOINT ${savepoint}`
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

  executor.execSync("PRAGMA foreign_keys = ON;");
  if (options?.migrate !== false) {
    runMigrations(executor);
    if (options?.seed !== false) {
      seedDefaultCategories(executor, options?.nowMs ?? 1796369482000);
    }
  }

  return {
    db: executor,
    close() {
      raw.close();
    },
  };
}
