# Academic workspace MVP

The user requested a useful end-to-end application, support for different
Indonesian university curricula, and a pull request with separate commits.
This extends the foundation plan with operational local workflows.

## Implemented boundaries

- Each browser workspace has a distinct profile, curriculum, plans, mission, goals,
  weekly time budget, study targets, and focus-session history. Users can remember
  and switch workspaces in the header.
- Onboarding at `/start` accepts pasted tables from Excel, Google Sheets, or PDFs
  (auto-detecting tab/comma/semicolon/spaces with EN & ID column aliases), lets users
  edit rows inline, marks passed courses in one request (`POST /workspace/import`),
  and optionally captures weekly hours and up to 12 goals. Drafts recover from
  `localStorage`. Curricula can be edited later via `PATCH /curriculum` under
  "Edit courses" on Profile.
- Modeled rules: prerequisites (all-of and "A or B"), corequisites, earned-credit
  thresholds, required versus elective courses toward a graduation credit total
  (default 144), odd/even offerings, a maximum study period, an IPS-based credit
  limit for the next semester, and an optional weekly time budget (`available_hours`
  minus active goal hours divided by `minutes_per_credit`, default 170 min/SKS).
  Exceptions, equivalent courses, and transfer credit need advisor review.
- Bilingual UI and backend messages: every backend finding, cap reason, diagnosis
  reason/suggestion, assumption, advisor question, and HTTP error includes a stable
  `code` and `params`, rendered in Indonesian or English from a persistent cookie.
- Study tasks can be linked to a course, a workspace goal, or both, either entered
  manually or extracted offline from a pasted class announcement and confirmed by the
  student with a planned `start_date`, a 10-minute `first_step`, and extracted
  requirement `details`. Focus sessions can target a course or workspace goal; tasks can launch a
  focus sprint directly with one click. Open tasks export to `.ics` with both a 09:00
  planned start-date event and a 19:00 day-before due-date reminder.
- The bundled S1 Informatika fixture (demo-3, 144 credits) is synthetic. Demo
  workspaces created before demo-3 keep the original 12-course fixture.
- Plans persist assignments, semester locks (`pinned`), primary flag (`is_primary`),
  and presentation coordinates separately. Cross-semester drag changes scheduling;
  same-semester drag changes presentation. Accessible select controls provide the same
  scheduling operation. Unsaved drafts display live client-side rule checks and edges for
  strict, any-of, and corequisite links; invalid exploratory drafts can be saved, and
  spare plans can be deleted or switched as the Overview primary plan.
- Optimistic revisions reject stale plan/profile/task updates. Browser draft recovery
  retains failed saves, and undo/redo handles unsaved changes.
- A failed/postponed course overrides completion only inside a scenario. A course
  failed this semester is retaken from the next offered semester, and a scenario IPS
  can lower next semester's limit. Recovery options then add nothing new to the current
  semester and keep the courses already being taken there. Dependency traversal explains downstream blockers.
  OR-Tools generates distinct options for earlier completion and lighter peak load while
  respecting locked semesters, each with a summary of how it differs. A separate checker
  validates each output. When no plan exists, the response names the blocking chain,
  locked courses, or credit shortfall and the smallest change that works.
- Comparison and the printable Decision Passport use saved snapshots, support optional
  advisor notes, and offer both WhatsApp/email copyable summaries and A4 print export.
  Export identifies profile/plan revisions, curriculum version, source, assumptions,
  findings, and advisor questions. Shareable curriculum templates (`.json` without
  personal records) can be exported in Profile and imported in `/start`.
- Learning targets, dates, completion flags, and finished course or goal focus sessions
  persist in PostgreSQL. Timers calculate elapsed time from timestamps and restore
  paused after reload.

## Storage and migration

The existing `postgres-local` instance on port 5434 hosts database `avenra`.
Revisions 0002–0008 add profiles/plans/tasks/sessions, personal curriculum JSON,
independent canvas coordinates, profile/scenario IPS values, profile mission,
goals, weekly time budget, goal-linked study tasks, task start plans (`start_date`,
`first_step`, `details`), plan course locks (`pinned`), `is_primary`, and goal-targeted
focus sessions using `batch_alter_table` for SQLite compatibility.
Existing tables in other databases are untouched.
Apply migrations before opening the app; with PostgreSQL no schema is auto-created
at API startup.

Local mode (`AVENRA_LOCAL=1`) is groundwork for a desktop build. The API then
ignores `DATABASE_URL`, keeps a SQLite file at `%APPDATA%\Avenra\avenra.db` on
Windows or `~/Library/Application Support/Avenra/avenra.db` on macOS
(`AVENRA_DATA_DIR` overrides it), and applies migrations itself on start.

## Graduation outlook and reminders

- `/map` shows every semester from the current one to the last planned course or
  activity: courses with what they unlock, credits against the limit, weekly hours
  against the budget, activities, certificate progress, and the nearest deadlines. It
  only reads the primary plan, goals, and targets. A certificate goal has an optional
  `target_count`; each certificate is a target under it and counts once marked done.
- `GET /api/v1/plans/{id}/outlook` compares the saved plan's completion semester with
  the curriculum's `target_terms` (default 8). When the plan still has rule findings
  it falls back to the earliest modeled finish and says so. It re-solves once per
  course planned this semester to flag courses whose failure would push the earliest
  modeled finish later, searching the full study period so a delay is a number of
  semesters. Only optimal solves count; a time-limited answer is reported as unknown
  and never flags a course. The Overview renders first and fills the outlook in.
- The Overview shows that outlook, the credits toward graduation, and a "Needs your
  attention" list: targets due within two days or overdue, open tasks whose planned
  `start_date` is today or earlier ("Start today" with their first step), critical
  courses without a study target, semester weekly-hour overloads, and rule checks in
  the first active plan.
- Study targets export to an `.ics` file with a 09:00 reminder on planned start dates
  and a 19:00 reminder the evening before due dates. Reminders inside Avenra appear
  only while it is open.
- Phones get a bottom tab bar, 44 px touch targets, 16 px inputs, and the semester
  board with the setback tools before it.

## Privacy and release boundary

This is a local prototype. Workspace identifiers scope queries but are not login
credentials or proof of identity. The public-deployment gate still requires genuine
authentication and authorization, account recovery, data-retention decisions,
institutional rule validation, and user evaluation. No claimed learning gains or
competition outcome follows from these automated tests.

## Review guide

Backend: `backend/app/models.py`, `schemas.py`, `validation.py`, `solver.py`, `routes.py`.
Frontend: `frontend/src/routes/plans/[id]`, curriculum import, study timer, and
`frontend/src/lib/api.ts`. The frontend calls FastAPI directly over HTTP; no web
API proxy remains. SSR and browser calls use the same workspace ID and public API
origin, with CORS configured in the backend.
Check migration application, invalid drafts, timeout handling, cross-workspace
queries, failed saves, timer restoration, and export freshness.
