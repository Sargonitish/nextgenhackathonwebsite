import fs from 'node:fs';
import path from 'node:path';
import { Client } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { normalizeDatabaseUrlSsl } from '../db/index';

function loadLocalEnvFile(filename: string) {
  const filePath = path.resolve(process.cwd(), filename);
  if (!fs.existsSync(filePath)) return;
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

function shouldRunInDeployMode(): { run: boolean; reason: string } {
  const vercelEnv = process.env.VERCEL_ENV || '';
  const runFlag = process.env.RUN_MIGRATIONS === 'true';

  if (vercelEnv === 'production') {
    return { run: true, reason: 'VERCEL_ENV=production' };
  }
  if (vercelEnv === 'preview' && runFlag) {
    return { run: true, reason: 'VERCEL_ENV=preview with RUN_MIGRATIONS=true' };
  }
  return {
    run: false,
    reason: `VERCEL_ENV=${vercelEnv || 'local'}, RUN_MIGRATIONS=${process.env.RUN_MIGRATIONS || 'unset'}`,
  };
}

async function runMigrations() {
  const isDeployMode = process.argv.includes('--deploy');

  if (isDeployMode) {
    const decision = shouldRunInDeployMode();
    if (!decision.run) {
      console.log(`[migrate] Skipping deploy-time migrations (${decision.reason}).`);
      return;
    }
    console.log(`[migrate] Running deploy-time migrations (${decision.reason})...`);
  } else {
    loadLocalEnvFile('.env.local');
    loadLocalEnvFile('.env');
    console.log('[migrate] Running database migrations...');
  }

  const unpooledUrl = process.env.DATABASE_URL_UNPOOLED?.trim();
  if (!unpooledUrl) {
    throw new Error(
      'DATABASE_URL_UNPOOLED is required to run database migrations. Never run migrations over a pooled connection.'
    );
  }

  let parsedHost = '';
  try {
    parsedHost = new URL(unpooledUrl).hostname;
  } catch {
    throw new Error('DATABASE_URL_UNPOOLED is not a valid connection URL.');
  }

  if (parsedHost.includes('-pooler')) {
    throw new Error(
      'DATABASE_URL_UNPOOLED appears to point to a Neon pooler endpoint (-pooler). Use the direct unpooled connection string.'
    );
  }

  const migrationsFolder = path.resolve(process.cwd(), 'drizzle');
  const client = new Client({
    connectionString: normalizeDatabaseUrlSsl(unpooledUrl),
    connectionTimeoutMillis: 15_000,
  });

  await client.connect();
  try {
    const db = drizzle(client);
    await migrate(db, { migrationsFolder });
    console.log('[migrate] All pending Drizzle migrations applied successfully.');
  } finally {
    await client.end().catch(() => {});
  }
}

runMigrations().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error(`[migrate] Migration failed: ${message}`);
  process.exit(1);
});
