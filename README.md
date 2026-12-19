# Hello World — React + Tailwind CSS + Node.js + PostgreSQL

A full-stack Hello World app.

## Structure

```
runs/
├── client/   # React + Tailwind CSS (Vite)
└── server/   # Node.js + Express + PostgreSQL
```

## Prerequisites

- Node.js 18+
- PostgreSQL running locally

## Setup

### 1. Database

Create a PostgreSQL database:

```sql
CREATE DATABASE hello_world;
```

### 2. Backend

```bash
cd server
cp .env.example .env
# Edit .env with your PostgreSQL credentials
npm start
```

The server runs on **http://localhost:3001**.

### 3. Frontend

```bash
cd client
npm run dev
```

The app runs on **http://localhost:5173**.

## API Endpoints

| Method | Path          | Description                     |
|--------|---------------|---------------------------------|
| GET    | /api/hello    | Returns a message from PostgreSQL |
| GET    | /api/health   | Health check                    |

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
