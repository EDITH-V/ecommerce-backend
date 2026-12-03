import { DatabaseSync } from 'node:sqlite';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { InventoryCoordinatorDO } from '../src/durable-objects/InventoryCoordinatorDO.js';
import type { Env } from '../src/env.js';

/**
 * Lightweight Cloudflare D1 + DurableObject shim backed by Node's built-in node:sqlite
 * so tests execute real SQLite queries and real InventoryCoordinatorDO serialization.
 */
export function createTestD1(): D1Database {
  const db = new DatabaseSync(':memory:');

  const migrationsDir = resolve(import.meta.dirname, '../migrations');
  const migrationFiles = readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  for (const file of migrationFiles) {
    db.exec(readFileSync(resolve(migrationsDir, file), 'utf-8'));
  }

  function makeStatement(sql: string, params: unknown[] = []): D1PreparedStatement {
    return {
      bind(...values: unknown[]) {
        return makeStatement(sql, values);
      },
      async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
        const stmt = db.prepare(sql);
        const row = stmt.get(...(params as never[])) as Record<string, unknown> | undefined;
        if (!row) return null;
        if (colName) return (row[colName] as T) ?? null;
        return row as T;
      },
      async all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
        const stmt = db.prepare(sql);
        const rows = stmt.all(...(params as never[])) as T[];
        return {
          results: rows,
          success: true,
          meta: {
            duration: 0,
            changes: 0,
            last_row_id: 0,
            changed_db: false,
            size_after: 0,
            rows_read: rows.length,
            rows_written: 0,
          },
        };
      },
      async run(): Promise<D1Result> {
        const stmt = db.prepare(sql);
        const info = stmt.run(...(params as never[]));
        return {
          results: [],
          success: true,
          meta: {
            duration: 0,
            changes: Number(info.changes),
            last_row_id: Number(info.lastInsertRowid),
            changed_db: Number(info.changes) > 0,
            size_after: 0,
            rows_read: 0,
            rows_written: Number(info.changes),
          },
        };
      },
      async raw<T = unknown[]>(): Promise<T[]> {
        return [] as T[];
      },
    } as unknown as D1PreparedStatement;
  }

  let batchQueue: Promise<unknown> = Promise.resolve();

  return {
    prepare(sql: string) {
      return makeStatement(sql);
    },
    batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
      const runBatch = async () => {
        db.exec('BEGIN IMMEDIATE');
        try {
          const results: D1Result<T>[] = [];
          for (const stmt of statements) {
            results.push((await stmt.run()) as D1Result<T>);
          }
          db.exec('COMMIT');
          return results;
        } catch (err) {
          db.exec('ROLLBACK');
          throw err;
        }
      };
      const next = batchQueue.then(runBatch, runBatch);
      batchQueue = next.catch(() => {});
      return next;
    },
    async exec(sql: string) {
      db.exec(sql);
      return { count: 1, duration: 0 };
    },
    async dump() {
      return new ArrayBuffer(0);
    },
  } as unknown as D1Database;
}

export function createTestDurableObjectNamespace(): DurableObjectNamespace {
  const instances = new Map<string, InventoryCoordinatorDO>();

  return {
    idFromName(name: string) {
      return { toString: () => name, name } as unknown as DurableObjectId;
    },
    get(id: DurableObjectId) {
      const key = id.toString();
      let instance = instances.get(key);
      if (!instance) {
        instance = new InventoryCoordinatorDO({} as DurableObjectState);
        instances.set(key, instance);
      }
      return {
        fetch: (input: RequestInfo | URL, init?: RequestInit) => {
          const req = input instanceof Request ? input : new Request(input, init);
          return instance!.fetch(req);
        },
      } as unknown as DurableObjectStub;
    },
  } as unknown as DurableObjectNamespace;
}

export function createTestEnv(): Env {
  return {
    DB: createTestD1(),
    INVENTORY_DO: createTestDurableObjectNamespace(),
    ENVIRONMENT: 'test',
    ENCRYPTION_KEY_BASE64: 'MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=',
    JWT_SECRET: 'test-jwt-secret-minimum-32-characters-long',
    WEBHOOK_SECRET: 'test-webhook-secret-12345',
  };
}
