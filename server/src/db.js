import pg from 'pg';

const { Pool } = pg;

// Builds pg connection options. With a connection string (hosted Postgres in
// production) SSL is on; without one, the discrete DB_* vars are used for
// local development. Env is read at call time, so scripts can load .env first.
//
// pg-connection-string parses `sslmode=require` (which Supabase URLs include)
// into an empty `ssl: {}` object, which then overwrites our explicit
// `rejectUnauthorized: false` below during pg's internal config merge —
// causing "self-signed certificate in certificate chain". Strip it so our
// explicit ssl option is the only one pg sees.
export function connectionConfig(rawConnectionString) {
  if (rawConnectionString) {
    const url = new URL(rawConnectionString);
    url.searchParams.delete('sslmode');
    return { connectionString: url.toString(), ssl: { rejectUnauthorized: false } };
  }
  return {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 5432,
    database: process.env.DB_NAME || 'hello_world',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || '',
  };
}

// DATABASE_URL is the generic name; POSTGRES_URL is what Vercel's
// Supabase/Neon marketplace integrations inject.
const pool = new Pool(connectionConfig(process.env.DATABASE_URL || process.env.POSTGRES_URL));

export default pool;
