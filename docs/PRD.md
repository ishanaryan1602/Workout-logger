# Product requirements

FORM helps one local user record training sessions and monthly measurements across a fixed 16-week program, then understand changes without unsupported claims.

Users need to start a prescribed workout, record weight/reps/RIR, review history, enter optional measurements, compare dated records, generate deterministic monthly reports, and export/restore data. The MVP requires responsive pages, Mongo persistence, versioned templates, safe validation, empty/loading/error states, structured logging, tests, and no external AI dependency.

Out of scope: authentication, social features, photos, cloud hosting, paid services, and automatic AI requests. Acceptance means the app starts locally, survives Mongo restarts, seeds exactly six prescribed days (Push 11 sets; Pull 13 sets; Legs 12 sets), preserves snapshots, supports measurements and reports, and passes unit/e2e/graph checks.

## Evening workout reminder

While the app is open and visible between 21:30 and 23:00 local time, a signed-in user with a scheduled workout that day and no completed session started that day is reminded once per page load (so again after each reload), except on workout pages. On phones the bottom navigation morphs into a card with Log now and Later; wider screens get a toast. It is not a push notification.

## Signing out

Every Sign out button asks for confirmation first: on phones the bottom navigation morphs into the confirmation card, wider screens show a dialog.

## Body check-in card

The dashboard check-in card is hidden for the rest of a day once a body weight is logged for that day.

## Dashboard progress cards

Two swipeable cards with dot indicators: Weekly progress (sessions) and Body check-in (body-weight graph from the last 7 check-ins).

The phone reminder's **Log now** turns on the dashboard's workout logger switch, going to the dashboard first if needed.
