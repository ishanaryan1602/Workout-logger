# Architecture decisions

## ADR-001: local-first browser storage
The browser is the fast working store: Dexie/IndexedDB caches user-scoped workouts and measurements and persists pending mutations. Supabase PostgreSQL remains authoritative. TanStack Query provides shared in-memory cache state, while a single per-user worker retries queued writes.

## ADR-002: snapshots for workout history
Sessions duplicate exercise names, prescribed sets, and template version so later revisions preserve what was actually prescribed.

## ADR-003: deterministic analysis first
Arithmetic and classifications are pure TypeScript and remain useful without AI. AI is an optional adapter layered after validated metrics.

## ADR-004: lightweight project map
Generated JSON/Markdown is easier to inspect and maintain than a graph database for this small repository.

## ADR-005: atomic workout synchronization
Workout session metadata and sets synchronize through the RLS-preserving `public.save_workout` `SECURITY INVOKER` RPC. This prevents a retry or network interruption from leaving a session partially persisted.
