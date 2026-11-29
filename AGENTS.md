# FORM agent guide

FORM is a Next.js + Supabase (BaaS) fitness tracker for a fixed, versioned 16-week PPL hypertrophy program deployed on Vercel. The frontend calls Supabase directly via `@supabase/supabase-js` with Supabase Auth (email + password) and PostgreSQL Row Level Security (`auth.uid() = user_id`).

Important directories: `src/app` routes, `src/features` domain logic & Supabase repositories, `src/lib` Supabase client/config/logging, `supabase/migrations` SQL schema & RLS policies, `scripts` map tooling, `tests` for browser coverage, and `docs` for decisions and product context.

For changes: read this file and `.project-map/architecture.md`; identify the feature; consult `.project-map/modules.json`; traverse only relevant imports; inspect affected source and tests; implement; run targeted tests; run `npm run graph:generate` and `npm run graph:check`.

Commands: `npm run dev`, `npm run build`, `npm test`, `npm run e2e`, `npm run graph:generate`, `npm run graph:check`, `npm run graph:impact -- --feature measurements`.

Conventions: strict TypeScript, Zod at input boundaries, Supabase/database access inside `src/features/*/repository.ts` (outside presentation), pure calculations for progress, never expose `SUPABASE_SERVICE_ROLE_KEY` on the client, and preserve historical workout snapshots. Update docs when behavior or architecture changes. The graph is an index, not a substitute for reading source.
