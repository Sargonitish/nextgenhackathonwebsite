import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from './schema';

/**
 * Normalizes `sslmode=require` (without `uselibpqcompat`) to `sslmode=verify-full`
 * so pg-connection-string preserves strict verification without emitting deprecation warnings.
 */
export function normalizeDatabaseUrlSsl(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return trimmed;
  try {
    const parsed = new URL(trimmed);
    const sslmode = parsed.searchParams.get('sslmode');
    const compat = parsed.searchParams.get('uselibpqcompat');
    if (!compat && (sslmode === 'require' || sslmode === 'prefer' || sslmode === 'verify-ca')) {
      parsed.searchParams.set('sslmode', 'verify-full');
      return parsed.toString();
    }
    return trimmed;
  } catch {
    return trimmed;
  }
}

function getDatabaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL environment variable is not set');
  }
  return normalizeDatabaseUrlSsl(url);
}

type GlobalWithDb = typeof globalThis & {
  __pgPool?: Pool;
  __pgDb?: ReturnType<typeof drizzle<typeof schema>>;
};

const globalForDb = globalThis as GlobalWithDb;

export function getPool(): Pool {
  if (!globalForDb.__pgPool) {
    const pool = new Pool({
      connectionString: getDatabaseUrl(),
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    });
    pool.on('error', (err) => {
      console.error('[pg-pool] idle client error:', err.message);
    });
    globalForDb.__pgPool = pool;
  }
  return globalForDb.__pgPool;
}

export function getDb() {
  if (!globalForDb.__pgDb) {
    globalForDb.__pgDb = drizzle(getPool(), { schema });
  }
  return globalForDb.__pgDb;
}

export function getPoolDb() {
  return getDb();
}

export const db = new Proxy({} as ReturnType<typeof drizzle<typeof schema>>, {
  get(_target, prop) {
    return (getDb() as any)[prop];
  },
});

export * from './schema';
