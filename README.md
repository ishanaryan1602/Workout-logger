# FORM

FORM is a Next.js + Supabase fitness and physique tracker for a 16-week PPL hypertrophy program, designed for frontend hosting on Vercel with Supabase as the managed backend (Auth, PostgreSQL, PostgREST, and Row Level Security).

## Setup & Run Locally

Prerequisites: Node.js 20+, npm, and a Supabase project.

1. Create a Supabase project and run [0001_initial_schema.sql](file:///d:/LiftLog/LiftLog/supabase/migrations/0001_initial_schema.sql) in the Supabase SQL Editor.
2. Enable **Email** provider under Authentication -> Providers in Supabase. (After creating your account on `/login`, you can disable public sign-ups in Supabase Auth settings if you want it strictly single-user.)
3. Copy `.env.example` to `.env.local` and fill in your project URL and public publishable key:

```bash
cp .env.example .env.local
npm install
npm run dev
```

Open http://localhost:3000.

## Environment Variables

- `NEXT_PUBLIC_APP_NAME=FORM`
- `NEXT_PUBLIC_SUPABASE_URL` — your Supabase project URL
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` — your Supabase public publishable/anon key (never put a service-role/secret key in client env vars)

## Commands

`npm test` runs Vitest. `npm run build` compiles the app. `npm run e2e` runs Playwright. `npm run graph:generate`, `npm run graph:check`, and `npm run graph:impact -- --feature measurements` maintain the codebase map.

## Backup and restore

Use **Settings -> Backup & restore** to export JSON or CSV directly from your Supabase tables, or restore a previously exported JSON backup.
