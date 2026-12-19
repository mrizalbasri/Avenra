# Implementation Plan: Avenra ready for real students

## Problem Statement

Avenra already plans graduation correctly: it has academic rules, a CP-SAT solver, recovery alternatives, the graduation outlook, a phone layout, `.ics` reminders, and local SQLite mode. Students still cannot use it without help, and their life outside classes is not part of the plan:

- A curriculum only enters through a rigid comma-separated CSV with exact English headers.
- Passed courses must be ticked on a separate Profile page after import.
- Organisation work, jobs, internships, and the student's personal mission are not modeled.
- The whole UI and every backend message is English only.

Scope is product readiness. There is no competition or proposal deadline. Desktop packaging (Tauri) is out of scope here.

## Requirements (from the user)

1. Students map their own curriculum. They paste a table from Excel, Google Sheets or a PDF, then review and fix it in an editable form. Graduation credits default to 144 and are editable. Prerequisites and IPS rules are optional at start and can be completed later.
2. Weekly time budget. The student enters weekly hours available and hours for organisations, work or internship, and other activities. Avenra converts the remaining hours into a suggested maximum SKS per semester, and the plan, validator, solver and outlook respect it.
3. Mission plus 1 to 3 goals. A goal can carry a semester range and weekly hours, for example "internship in semester 6, 20 h/week", which lowers that semester's SKS cap. Study tasks can be tagged to a goal.
4. Two languages, Indonesian and English. The user chooses, and the choice persists.
5. Keep the existing boundaries: Avenra is decision support. It never guarantees graduation and never labels stress, burnout or health risk (BRD 5.3, PRD non-goals). Synthetic and user-supplied rules stay labelled.

Research decisions (user-approved defaults):

- No extra sources. Assume 1 SKS = 170 minutes per week (50 face-to-face + 60 structured + 60 independent). Show it as an assumption, and let the user edit it.
- Use Paraglide (`npx sv add paraglide`, official SvelteKit add-on) with a cookie strategy. If it is not compatible with SvelteKit `^3.0.0` and Vite 8, use a small in-house typed dictionary module instead.

## Background (verified in the codebase)

- Per-term credit caps are computed in one place, `term_caps` in `backend/app/rules.py` (lines ~30-50). It takes the min of the IPS rule (current term only), `curriculum.credit_cap` and `plan.credit_cap`, and returns `{term: {"cap", "reason"}}`.
  - Consumers: `validate_plan` (`CREDIT_CAP` finding, `caps` and `cap_reasons`), `_solve` (hard constraint `load <= cap`), `diagnose` (`largest_cap`, `capacity`, and the `credit_cap` suggestion search from `plan.credit_cap + 1` to `curriculum.credit_cap`, which must not exceed a budget cap), and `outlook`.
  - `variant()` in `solver.py` copies only `assignments, failed, horizon, credit_cap, revision, expected_gpa`. Any new plan field read by `term_caps` must be added there. Profile-level fields are read from `profile` directly.
- `POST /workspace/import` (`routes.py`) creates the profile with `completed=[]`, and `WorkspaceImport` has no `completed` field. The import page then sends the user to `/profile`. `PATCH /profile` already validates completed courses with `progress_issues`.
- `frontend/src/lib/curriculum-import.ts`:
  - It is comma-only, with a quote-aware parser.
  - Required lowercase headers: `code, name, credits, recommended_term, prerequisites`. Optional headers: `corequisites, min_credits, offered_terms` (odd/ganjil, even/genap, both/semua) and `category` (required/wajib, elective/pilihan). List values are `;`-separated, and `A|B` means any-of.
  - It accepts 1-100 rows and stops at the first error. A tab-separated Excel paste fails.
- No i18n library is installed. SvelteKit config lives inline in `frontend/vite.config.ts`, and there is no `svelte.config.*`. `app.html` hardcodes `<html lang="en">`. The workspace cookie is set in `routes/+layout.server.ts`.
- There are roughly 350-450 user-facing frontend strings, and about 40% are built in TypeScript: the Overview headline, subline and attention items, `lib/rules.ts`, `lib/calendar.ts`, `lib/curriculum-import.ts`, and page notices. `methodology` is long prose. The marketing `dusk/` components only render on the landing hero.
- Backend user-facing text:
  - `validation.py` finding messages, `assumptions()` and `advisor_questions()`.
  - `rules.py` cap reasons.
  - `solver.py` diagnosis reasons and suggestions, `_explain` summaries, solve messages, and alternative names.
  - `routes.py` `HTTPException` details and seeded names.
  - `outlook` already returns structured values only.
- Tests assert exact English text in several places, including `backend/tests/test_workspace.py` and all Playwright specs. Keep English as the default locale so they keep passing.
- The latest Alembic revision is `0005`, so the next is `0006` with `down_revision = "0005"`. SQLite (local mode) needs `op.batch_alter_table` for column changes such as nullability.
- `Input` schemas use `extra="forbid"`, so every new field must be declared.

## Proposed Solution

```mermaid
flowchart LR
  A[/start step 1: name, semester, IPS, language, mission/] --> B[step 2: paste curriculum table, review and edit rows, graduation credits default 144]
  B --> C[step 3: tick passed courses, grouped by semester]
  C --> D[step 4: weekly time and goals, optional]
  D --> E[POST /workspace/import with completed, mission, goals, time_budget]
  E --> F[Overview: outlook, mission, current goals, needs attention]
```

```text
term_caps(term) = min(
  IPS rule (current term only),
  curriculum maximum,
  plan limit,
  floor((available_hours - sum(hours of goals active in term)) * 60 / minutes_per_credit)   # new, only when a budget is set
)
minutes_per_credit default 170, editable; shown in assumptions and the Decision Passport
```

- **Data.** `profiles` gets JSON columns:
  - `mission` (text, at most 500 characters)
  - `time_budget`: `{available_hours, minutes_per_credit}`
  - `goals`: a list of `{id, title, kind: internship|work|organisation|graduation|other, start_term, end_term, weekly_hours}`, at most 3 goals

  These follow the `completed` JSON pattern and the profile revision check. `study_tasks` gets a nullable `goal_id`, and `course_code` becomes nullable. A task requires a course or a goal. All of this lands in one migration, `0006`, using `batch_alter_table`.

- **Translatable backend messages.** Every finding, diagnosis reason, suggestion, alternative summary, cap reason, advisor question and HTTP error gains `code` and `params` next to the existing English `message`. HTTP `detail` becomes `{code, message, params}`, and `frontend/src/lib/api.ts` accepts a string, a validation array or this object. The frontend renders text from `code` and `params`.
- **Language.** A cookie-based locale with `en` as the default, plus a switcher in the sidebar, mobile top bar and onboarding step 1. `<html lang>` follows the locale. Marketing `dusk/` components are translated last.
- **Wording.** Neutral, non-clinical copy, for example "semester 6 needs 52 h of 45 h available". Never "risk", "burnout" or a guarantee.

## Task Breakdown

Each task is test-driven, ends in a working demo, and is wired into the app before the next one starts. Run `uv --directory backend run pytest`, Ruff, `pnpm check`, Prettier and `pnpm test:e2e` before closing each task. Docker and `postgres-local:5434` must be running for e2e; start them with `docker start postgres-local`. Stop any dev API on port 18080 before e2e, or Playwright reuses stale code. Keep commits atomic Conventional Commits on a semantic branch. Commit, push and merge only when the user asks.

**Task 1: Bilingual foundation**

- Objective: users choose Indonesian or English, and the choice persists across reloads.
- Guidance:
  - Spike Paraglide (`npx sv add paraglide`, languageTags `en,id`) against SvelteKit 3 and Vite 8, with a cookie strategy rather than URL prefixes.
  - If it fails, add `frontend/src/lib/i18n/` with typed `en.ts` and `id.ts` dictionaries, a `t(key, params)` helper with plural support, and the locale read from a cookie in `+layout.server.ts` and passed through layout data.
  - Add the switcher to the sidebar and the mobile top bar. Set `<html lang>`.
  - Translate the layout and navigation (labels and short labels), the topbar, and the Overview, including the TS-built headline, subline, attention items and plurals.
- Tests: a Playwright test that switches to `id`, reloads, and checks the navigation and Overview headline are still Indonesian. All existing specs pass unchanged with the default `en`.
- Demo: switch to Indonesian; navigation and Overview change and stay after reload.

**Task 2: Translatable backend messages, plus the plan editor, Passport and Compare**

- Objective: rule findings and solver output appear in the chosen language.
- Guidance:
  - Add `code` and `params` to `validation.py` findings, `assumptions` and `advisor_questions`, to `rules.py` cap reasons (return a reason code and params), to `solver.py` diagnosis reasons and suggestions, `_explain` summaries, solve messages and alternative names, and to `routes.py` `HTTPException` details as `{code, message, params}`.
  - Update `frontend/src/lib/api.ts` error parsing.
  - Translate `plans/[id]/+page.svelte`, the passport, compare, `CourseNode`, `SemesterNode` and `lib/rules.ts` text.
- Tests:
  - pytest asserts the `code` and `params` for every finding rule (UNSCHEDULED, STUDY_PERIOD, TERM_RANGE, RETAKE, OFFERING, PREREQUISITE, ANY_PREREQUISITE, COREQUISITE, CREDITS_EARNED, CREDIT_CAP, GRADUATION_CREDITS), every diagnosis reason and suggestion, and the HTTP error objects. Existing English-message assertions stay.
  - A Playwright test in `id` covers a prerequisite finding, the "why no plan fits" panel, and alternatives.
- Demo: in Indonesian, fail a course and see findings, diagnosis and alternatives in Indonesian.

**Task 3: Translate the remaining pages**

- Objective: the whole app works in both languages.
- Guidance: translate Plans, Study (including the `.ics` summary and description in `lib/calendar.ts`), Profile, Curriculum, Methodology, `+error` and `<svelte:head>` titles, plus the error strings in `lib/curriculum-import.ts`.
- Tests: a Playwright pass through every page in `id`, asserting key Indonesian strings and no missing keys. If the library supports it, add a missing-key check in development.
- Demo: the app is fully usable in Indonesian.

**Task 4: Paste-a-table curriculum parser**

- Objective: a table copied from Excel, Sheets or a PDF can be pasted directly.
- Guidance:
  - Detect the delimiter automatically (tab, comma or semicolon), keeping quote handling.
  - Recognise English and Indonesian header aliases, for example Kode/Kode MK, Nama/Nama Mata Kuliah, SKS/Kredit, Semester/Smt, Prasyarat, Korequisit, Sifat (wajib/pilihan), Ditawarkan (ganjil/genap/semua), and Min SKS.
  - Unknown columns can be mapped manually.
  - Return all row errors at once instead of throwing on the first, and keep the 1-100 row and value limits.
  - Add Vitest as a dev dependency for `frontend/src/lib` unit tests and wire it into a `pnpm` script.
- Tests: Vitest covers an Excel TSV paste, a comma CSV, semicolon separators, Indonesian headers, blank lines, invalid SKS, duplicate codes, `A|B`, and `;` lists. The existing CSV template still parses.
- Demo: paste an Excel table on the import page; a preview appears with mapped columns and per-row errors.

**Task 5: Backend accepts a complete import**

- Objective: one request creates a ready workspace.
- Guidance:
  - Migration `0006` (with `batch_alter_table`) adds `profiles.mission`, `profiles.time_budget` and `profiles.goals`, and adds `study_tasks.goal_id` with a nullable `course_code`.
  - Add `ORM` model fields.
  - `WorkspaceImport` gains `completed` (validated with `known_codes` logic and `progress_issues`), `mission`, `goals` and `time_budget`, with schema validation for term ranges within `max_terms`, at most 3 goals, hours 0-168, and `minutes_per_credit` 60-300. `ProfileEdit` gains the same fields.
  - `default_assignments` skips passed courses.
  - The default graduation credits in the frontend import form are 144.
- Tests:
  - pytest on in-memory SQLite and in `test_local_mode.py`: import with passed courses; rejection when a prerequisite is not passed; goal validation; migration upgrade and downgrade on SQLite.
  - The outlook is correct immediately after import.
- Demo: via the API, an import returns a workspace with passed courses and an accurate outlook.

**Task 6: Onboarding wizard, steps 1-3**

- Objective: a new student goes from nothing to the Overview in a few minutes.
- Guidance:
  - New route `/start`:
    - Step 1: name or alias, current semester, last IPS, language and mission.
    - Step 2: paste a table or start from the synthetic example, in an editable rows table (add, remove and edit rows; required versus elective), with graduation credits defaulting to 144, plus `credit_cap`, `target_terms`, `max_terms` and optional IPS rules.
    - Step 3: tick passed courses grouped by semester, with a "mark semesters 1 to N as passed" shortcut.
  - Submit to `POST /workspace/import`, then go to `/`.
  - Persist the wizard draft in `localStorage`.
  - The landing page gets a "Get started" call to action. A workspace with no profile routes to `/start`, and the demo stays available.
  - Redirect `/curriculum` to `/start`. Keep the wizard usable at 390 px.
- Tests: Playwright covers the full flow on desktop and at 390x844, a reload mid-wizard that keeps the draft, per-row errors, rejection of a passed course whose prerequisite is not passed, and no horizontal scroll. Update `workspace.spec.ts`, whose import test currently ends at `/profile`.
- Demo: a new student pastes a table, ticks courses and sees "On track for semester 8".

**Task 7: Time budget in the rules**

- Objective: per-semester SKS caps follow the hours a student actually has.
- Guidance:
  - In `term_caps`, when `profile.time_budget` is set, add the cap `floor((available_hours - sum(weekly_hours of goals whose start_term <= term <= end_term)) * 60 / minutes_per_credit)`, clamped at 0 or higher, with a reason code `TIME_BUDGET` and params.
  - In `diagnose`:
    - Bound the `credit_cap` suggestion search by the budget.
    - Add a suggestion "reduce goal X hours in semester Y to H", re-verified with `_feasible` before it is shown.
    - Add a reason when the budget is part of the conflict.
  - Update `variant()` only if new plan fields are read.
  - Add the 170-minute assumption to `assumptions()` and the Decision Passport.
- Tests: pytest covers caps with and without active goals, no budget meaning unchanged behaviour (all current tests pass), the solver respecting the budget, the new diagnosis suggestion, the outlook moving when an internship is added, and SQLite local mode.
- Demo: add "internship semester 6, 20 h/week"; semester 6's cap drops and the outlook reflects it.

**Task 8: Mission and goals in the UI**

- Objective: the mission and goals are visible and editable, and students see when a semester is overloaded.
- Guidance:
  - Onboarding step 4 (optional, skippable) and a Profile section to edit the mission, goals and time budget.
  - The plan editor shows hours per semester: SKS hours plus goal hours against available hours.
  - The Overview shows the mission and the goals active this semester.
  - Add an attention item when a semester's hours exceed what is available, in neutral wording.
- Tests: Playwright covers editing goals, the editor hour totals and the overload attention item. pytest covers a profile revision conflict while editing goals.
- Demo: the Overview shows the mission, this semester's goals, and a heads-up that semester 6 is overloaded.

**Task 9: Tasks tagged to goals**

- Objective: study targets and organisation tasks live in one list.
- Guidance:
  - `TaskCreate` accepts `goal_id`, validated against the workspace's goals. The course becomes optional when a goal is set, and at least one of the two is required.
  - The Study form uses a "course or goal" selector, with a filter by goal.
  - The `.ics` export includes goal tasks.
  - The Overview attention list includes due goal tasks.
  - Focus sessions keep requiring a course.
- Tests: pytest covers a `goal_id` from another workspace being rejected and a task with neither course nor goal being rejected. Playwright covers a goal task with no course, the filter, and the `.ics` content.
- Demo: add "BEM event proposal, due 3 Dec" under the BEM goal; it appears on the Overview and in the calendar file.

**Task 10: Edit the curriculum after onboarding**

- Objective: prerequisites and IPS rules can be filled in later.
- Guidance:
  - `PATCH /curriculum` with a profile revision check. Reuse the `Curriculum` validation (cycles, unknown references, totals). Reject if passed courses no longer exist or break `progress_issues`.
  - Plans recompute through `plan_response`.
  - Reuse the wizard's rows-table component on the Profile page under "Edit courses".
- Tests: pytest covers a revision conflict, a cycle rejection, and an existing plan gaining a new finding. Playwright covers adding a missing prerequisite and seeing the finding in the editor.
- Demo: add a forgotten prerequisite; the plan editor flags the issue immediately.

**Task 11: Polish and integrate**

- Objective: the app feels ready for daily use, not a prototype.
- Guidance:
  - Replace the "DEMO" tag and "Local prototype" text with honest curriculum labels ("example curriculum" or "your curriculum", and their Indonesian versions).
  - Replace jargon such as "revision", "findings" and "modeled assumptions" with plain words in both languages, and update the tests accordingly.
  - Check the mobile layout for the wizard.
  - Update `README.md`, `docs/MVP_WORKSPACE.md` and `methodology` (time budget, goals, languages).
  - Run every check, then prepare atomic commits and a PR body using the `pr` skill.
- Tests: the full pytest, Vitest and Playwright suites, `pnpm check`, Ruff and `pnpm format:check`.
- Demo: a new student uses Avenra end to end in their chosen language, from pasting a curriculum to a plan that accounts for an internship and organisation work, with reminders in their calendar.
