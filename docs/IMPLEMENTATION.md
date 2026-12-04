# Implementation status

Milestone 1: foundation, TypeScript, Next routes, Tailwind tokens, Docker Compose, config, logging, initial docs, graph tooling — implemented.

Milestone 2: Mongoose models, idempotent seed, versioned workout template, measurement endpoint/form, workout session POST/GET, and pure workout logic — implemented. Measurements now use a reusable month calendar with date-entry modal. Progress analysis is intentionally deferred.

Milestones 3–6: measurement edit/delete, workout history edit/delete, restore validation, richer charts, full dashboard aggregation, responsive/accessibility polish, and complete Playwright execution — remaining.

Acceptance is only complete after Mongo-backed flows, unit tests, e2e tests, build, and graph consistency all pass.

UI milestone: the shared visual system now uses larger type, deliberate negative space, amber semantic accents, light/dark theme tokens, and a custom calendar field. Verified with TypeScript, unit tests, graph checks, and production build.

Measurement records mirror workout session records on mobile: viewing a saved check-in (`/measurements?view=<id>`) shows Edit measurement / Delete measurement / Back to history in the nav's quick menu, and edit mode shows Change date / Update measurement / Cancel (Cancel discards changes and returns to view mode; workout sessions use the same Cancel). The page publishes `form:measurement-record-mode` and handles `form:measurement-record-action`; the nav reuses the session delete-confirm and date-picker cards. A new check-in is prefilled from the most recent earlier check-in.

Workout session view/edit shows every exercise of the day's program, including ones skipped on the dashboard (dashboard sessions only store exercises with logged sets). Skipped exercises appear with "Not logged" sets and count toward the set target and the summary card; they are written on Update only if something is entered for them.
