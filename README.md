# RunNation

Find run clubs and their weekly group runs, RSVP, and chat about each run.

## Structure

```
client/   # React + Tailwind CSS (Vite)
server/   # Node.js + Express + PostgreSQL
  migrations/  # numbered .sql files: the database schema
api/      # Vercel serverless entry point for the Express app
```

## Local setup

Needs Node.js 20+ and PostgreSQL running locally.

1. Create the database: `createdb run_nation`
2. Configure and migrate the server:

   ```bash
   cd server
   npm install
   cp .env.example .env   # then fill in your values
   npm run migrate        # creates the tables and the super admin
   npm run dev            # http://localhost:3001
   ```

3. Start the client:

   ```bash
   cd client
   npm install
   npm run dev            # http://localhost:5173
   ```

## Deploying to Vercel

The repo root has `vercel.json` and `api/index.js`, which expose the Express
app (`server/src/app.js`) as a Vercel serverless function, alongside the
`client/` Vite build served as static output.

1. Provision a hosted Postgres database (the Supabase integration on Vercel
   injects `POSTGRES_URL` and `POSTGRES_URL_NON_POOLING` for you).
2. If not using the integration, add `DATABASE_URL` in the Vercel project's
   **Settings → Environment Variables**.
3. Deploy. Vercel runs `npm run build`, which builds `client/` and then
   applies any pending database migrations (see below). `api/index.js` is
   bundled as a serverless function; `/api/*` requests are rewritten to it.

## Database migrations

Schema and data changes live in `server/migrations/` as numbered `.sql`
files (`0001_baseline.sql`, `0002_...sql`, ...). `server/scripts/migrate.js`
applies the ones not yet applied, in order, each in its own transaction, and
records them in the `app_migrations` table.

- **Production deploys** run migrations automatically as the last build
  step. If a migration fails, the build fails, nothing in that file is
  applied, and the new code is not deployed.
- **Preview deploys** skip migrations so they can't change the production
  database. Set `RUN_MIGRATIONS=true` on a preview to force them.
- **Locally**, run `npm run migrate` (uses `server/.env`).

To change the database, add a new file with the next number. Never edit a
file that has already been deployed.

Local `.env`/`.env.local` files are never deployed — they're git-ignored and
only used for `npm run dev`. Production credentials live in Vercel's
Environment Variables, not in the repo.
