# RunNation

Find run clubs and their weekly group runs, RSVP, and chat about each run.

## Structure

```
client/   # React + Tailwind CSS (Vite)
server/   # Node.js + Express + PostgreSQL
  schema.sql   # the database tables, as they are in production
api/      # Vercel serverless entry point for the Express app
```

## Local setup

Needs Node.js 20+ and PostgreSQL running locally.

1. Create the database: `createdb run_nation`
2. Create the tables: `psql -d run_nation -f server/schema.sql`
3. Configure and start the server:

   ```bash
   cd server
   npm install
   cp .env.example .env   # then fill in your values
   npm run dev            # http://localhost:3001
   ```

4. Start the client:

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
   injects `POSTGRES_URL` for you).
2. If not using the integration, add `DATABASE_URL` in the Vercel project's
   **Settings → Environment Variables**.
3. For the captcha on login, signup, forgot password and contact, create a Cloudflare Turnstile widget for your
   domain and add its secret key as `TURNSTILE_SECRET_KEY`. The public site key
   is in `client/src/auth/turnstile.js` (`VITE_TURNSTILE_SITE_KEY` overrides it).
4. Deploy. Vercel runs `npm run build`, which builds `client/`.
   `api/index.js` is bundled as a serverless function; `/api/*` requests are
   rewritten to it.

## Changing the database

Deploying does not change the database. To change the schema, run the SQL in
the Supabase **SQL Editor** (and locally with `psql`), and update
`server/schema.sql` in the same commit so it keeps matching production.

Local `.env`/`.env.local` files are never deployed — they're git-ignored and
only used for `npm run dev`. Production credentials live in Vercel's
Environment Variables, not in the repo.
