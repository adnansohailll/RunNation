// Applies database migrations: every .sql file in server/migrations/ that has
// not been applied yet, in filename order. Each file runs in its own
// transaction, so a failing file changes nothing. Applied files are recorded
// in the app_migrations table and never run again.
//
// Runs automatically as part of the Vercel build (see the root package.json
// "build" script), so deploying code also updates the database:
//   - Production deploys: migrations run. If one fails, the build fails and
//     the new code is not deployed.
//   - Preview deploys: skipped, so a preview build can't change the
//     production database. Set RUN_MIGRATIONS=true on a preview to force it.
//
// Locally: `npm run migrate` (repo root) or `npm run migrate` (server/),
// which uses server/.env.
//
// After migrating, it also creates the super admin from SUPER_ADMIN_EMAIL /
// SUPER_ADMIN_PASSWORD / SUPER_ADMIN_NAME if those are set and that user
// doesn't exist yet.
//
// To change the schema: add a new file such as 0003_add_something.sql.
// Never edit a file that has already been deployed; add another one instead.
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import bcrypt from 'bcryptjs';
import { connectionConfig } from '../src/db.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.join(here, '..', 'migrations');

// Arbitrary constant: holding this lock means two builds deploying at the
// same time can't run migrations concurrently.
const LOCK_ID = 7262024;

async function loadLocalEnv() {
  if (process.env.VERCEL) return;
  try {
    const { config } = await import('dotenv');
    config({ path: path.join(here, '..', '.env'), quiet: true });
  } catch {
    // dotenv not installed (e.g. only root deps): rely on the real environment.
  }
}

// Migrations need one steady session (for the advisory lock and DDL). The
// Supabase integration injects POSTGRES_URL_NON_POOLING for exactly that;
// otherwise fall back to the pooled URL, moving Supabase's transaction pooler
// (port 6543) to its session pooler (port 5432) on the same host.
function migrationUrl() {
  const explicit = process.env.MIGRATION_DATABASE_URL || process.env.POSTGRES_URL_NON_POOLING;
  if (explicit) return explicit;
  const pooled = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!pooled) return undefined;
  const url = new URL(pooled);
  if (url.port === '6543') url.port = '5432';
  return url.toString();
}

function describe(config) {
  if (!config.connectionString) return `${config.host}:${config.port}/${config.database} (local)`;
  const url = new URL(config.connectionString);
  return `${url.hostname}:${url.port || 5432}${url.pathname}`;
}

async function seedSuperAdmin(client) {
  const email = process.env.SUPER_ADMIN_EMAIL;
  const password = process.env.SUPER_ADMIN_PASSWORD;
  if (!email || !password) return;
  const { rows } = await client.query('SELECT 1 FROM users WHERE email = $1', [email]);
  if (rows.length > 0) return;
  const passwordHash = await bcrypt.hash(password, 10);
  await client.query(
    'INSERT INTO users (email, password_hash, name, role) VALUES ($1, $2, $3, $4)',
    [email, passwordHash, process.env.SUPER_ADMIN_NAME || 'Super Admin', 'super_admin']
  );
  console.log(`[migrate] Created super admin ${email}.`);
}

async function main() {
  await loadLocalEnv();

  if (process.env.VERCEL && process.env.VERCEL_ENV !== 'production' && process.env.RUN_MIGRATIONS !== 'true') {
    console.log(`[migrate] Skipped: ${process.env.VERCEL_ENV} deployment (only production deploys migrate).`);
    return;
  }

  const url = migrationUrl();
  if (process.env.VERCEL && !url) {
    throw new Error('No database URL (POSTGRES_URL / DATABASE_URL) is available to the build.');
  }

  const config = { ...connectionConfig(url), connectionTimeoutMillis: 20000 };
  const client = new pg.Client(config);
  console.log(`[migrate] Connecting to ${describe(config)}`);
  await client.connect();

  try {
    await client.query('SELECT pg_advisory_lock($1)', [LOCK_ID]);

    await client.query(`
      CREATE TABLE IF NOT EXISTS app_migrations (
        name       TEXT PRIMARY KEY,
        checksum   TEXT NOT NULL,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);
    // Supabase exposes the public schema through its REST API; RLS with no
    // policies keeps this table private. The app's own role owns it and is
    // unaffected.
    await client.query('ALTER TABLE app_migrations ENABLE ROW LEVEL SECURITY');

    const { rows } = await client.query('SELECT name, checksum FROM app_migrations');
    const applied = new Map(rows.map((r) => [r.name, r.checksum]));

    const files = (await fs.readdir(migrationsDir)).filter((f) => f.endsWith('.sql')).sort();
    let ran = 0;

    for (const file of files) {
      const sql = await fs.readFile(path.join(migrationsDir, file), 'utf8');
      const checksum = crypto.createHash('sha256').update(sql).digest('hex');

      if (applied.has(file)) {
        if (applied.get(file) !== checksum) {
          console.warn(`[migrate] Warning: ${file} was edited after it was applied. The edit is ignored; add a new migration instead.`);
        }
        continue;
      }

      console.log(`[migrate] Applying ${file}`);
      try {
        await client.query('BEGIN');
        await client.query(sql);
        await client.query('INSERT INTO app_migrations (name, checksum) VALUES ($1, $2)', [file, checksum]);
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw new Error(`${file} failed, nothing in it was applied: ${err.message}`);
      }
      ran++;
    }

    console.log(ran ? `[migrate] Applied ${ran} migration(s).` : '[migrate] Database is up to date.');

    await seedSuperAdmin(client);
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [LOCK_ID]).catch(() => {});
    await client.end();
  }
}

main().catch((err) => {
  console.error(`[migrate] ${err.message}`);
  process.exit(1);
});
