<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { goto, invalidateAll } from '$app/navigation';
  import { api } from '#lib/api.js';
  import Icon from '#lib/components/Icon.svelte';
  import GoalsBudgetEditor from '#lib/components/GoalsBudgetEditor.svelte';
  import CourseRowsEditor from '#lib/components/start/CourseRowsEditor.svelte';
  import CalendarFields from '#lib/components/start/CalendarFields.svelte';
  import {
    formatShortAfter,
    parseShortAfter,
    semesterNumber,
    termOfSemester,
  } from '#lib/semesters.js';
  import { provideI18n, useI18n } from '#lib/i18n/context.js';
  import {
    DEFAULT_MINUTES_PER_CREDIT,
    GOAL_KINDS,
    MAX_GOALS,
    buildGoalsPayload,
    buildTimeBudget,
    checkGoalsAndBudget,
    type GoalDraft,
  } from '#lib/goals.js';
  import {
    FIELDS,
    checkCourseRows,
    checkPassed,
    courseToRow,
    emptyRow,
    parseCurriculumTable,
    parseCurriculumTemplateJson,
    parseGpaRules,
    rowsToCourses,
    type CourseRow,
    type Field,
  } from '#lib/curriculum-import.js';
  import type { Curriculum } from '#lib/types.js';

  // Semester names follow the calendar being typed, not a saved curriculum.
  const { locale } = useI18n();
  provideI18n(locale, () => shortTerms);
  const { t, msg } = useI18n();
  const draftKey = 'avenra-start-draft-v1';
  const DEFAULT_IPS = '3.00 = 24\n2.50 = 21\n2.00 = 18\n0.00 = 15';

  type Draft = {
    step: 1 | 2 | 3 | 4;
    alias: string;
    currentTerm: number | null;
    lastGpa: number | null;
    mission: string;
    paste: string;
    columnFields: Record<number, Field | ''>;
    rows: CourseRow[];
    fromExample: boolean;
    university: string;
    program: string;
    version: string;
    source: string;
    cap: number | null;
    graduationCredits: number | null;
    targetTerms: number | null;
    maxTerms: number | null;
    gpaRules: string;
    system: 'free' | 'package';
    // Regular semesters followed by a short one, such as "2, 4".
    shortAfter: string;
    shortCap: number | null;
    completed: string[];
    availableHours: number | null;
    minutesPerCredit: number | null;
    goals: GoalDraft[];
  };
  const fresh = (): Draft => ({
    step: 1,
    alias: '',
    currentTerm: 1,
    lastGpa: null,
    mission: '',
    paste: '',
    columnFields: {},
    rows: [],
    fromExample: false,
    university: '',
    program: '',
    version: String(new Date().getFullYear()),
    source: '',
    cap: 24,
    graduationCredits: 144,
    targetTerms: 8,
    maxTerms: 14,
    gpaRules: DEFAULT_IPS,
    system: 'free',
    shortAfter: '',
    shortCap: 9,
    completed: [],
    availableHours: null,
    minutesPerCredit: DEFAULT_MINUTES_PER_CREDIT,
    goals: [],
  });

  let d = $state<Draft>(fresh());
  let shortTerms = $derived(parseShortAfter(d.shortAfter) ?? []);
  // Students type regular semester numbers; the API counts short semesters too.
  const asTerm = (semester: number | null, fallback: number) =>
    termOfSemester(semester ?? fallback, shortTerms);
  let currentTerm = $derived(asTerm(d.currentTerm, 1));
  let maxTerms = $derived(asTerm(d.maxTerms, 14));
  let hydrated = $state(false);
  let restored = $state(false);
  let busy = $state(false);
  let loadingExample = $state(false);
  let error = $state('');
  // Shown next to the control that caused it, not at the end of the long form.
  let importError = $state<{ from: 'example' | 'file'; text: string } | null>(
    null,
  );
  // Set when Next is pressed with something missing, so empty fields explain themselves.
  let attempted = $state(false);
  let wizard = $state<HTMLElement>();
  let templateNotice = $state('');

  const ROW_KEYS = Object.keys(emptyRow()) as (keyof CourseRow)[];
  // A stored draft is user-controlled data: accept it only when its shape is right.
  function readDraft(value: unknown): Draft | null {
    if (!value || typeof value !== 'object') return null;
    const draft = { ...fresh(), ...(value as Partial<Draft>) };
    const text = (v: unknown) => typeof v === 'string';
    const num = (v: unknown) => v === null || typeof v === 'number';
    const rowOk = (row: unknown) =>
      !!row &&
      typeof row === 'object' &&
      ROW_KEYS.every((key) => text((row as Record<string, unknown>)[key]));
    const goalOk = (goal: unknown) => {
      if (!goal || typeof goal !== 'object') return false;
      const g = goal as Record<string, unknown>;
      return (
        text(g.title) &&
        typeof g.kind === 'string' &&
        (GOAL_KINDS as readonly string[]).includes(g.kind) &&
        num(g.start_term) &&
        num(g.end_term) &&
        num(g.weekly_hours) &&
        (g.target_count === undefined || num(g.target_count))
      );
    };
    const ok =
      [1, 2, 3, 4].includes(draft.step) &&
      [
        draft.alias,
        draft.mission,
        draft.paste,
        draft.university,
        draft.program,
        draft.version,
        draft.source,
        draft.gpaRules,
        draft.shortAfter,
      ].every(text) &&
      [
        draft.currentTerm,
        draft.lastGpa,
        draft.cap,
        draft.shortCap,
        draft.graduationCredits,
        draft.targetTerms,
        draft.maxTerms,
        draft.availableHours,
        draft.minutesPerCredit,
      ].every(num) &&
      Array.isArray(draft.rows) &&
      draft.rows.length <= 200 &&
      draft.rows.every(rowOk) &&
      Array.isArray(draft.completed) &&
      draft.completed.every(text) &&
      Array.isArray(draft.goals) &&
      draft.goals.length <= MAX_GOALS &&
      draft.goals.every(goalOk) &&
      typeof draft.columnFields === 'object' &&
      ['free', 'package'].includes(draft.system) &&
      typeof draft.fromExample === 'boolean';
    if (!ok) return null;
    // Keep only the known fields, so a stored draft cannot add others.
    draft.rows = draft.rows.map((row) =>
      Object.fromEntries(ROW_KEYS.map((key) => [key, row[key]])),
    ) as CourseRow[];
    draft.goals = draft.goals.map((goal) => ({
      title: goal.title,
      kind: goal.kind,
      start_term: goal.start_term,
      end_term: goal.end_term,
      weekly_hours: goal.weekly_hours,
      target_count: goal.target_count ?? null,
    }));
    return draft;
  }

  onMount(() => {
    try {
      const stored = readDraft(
        JSON.parse(localStorage.getItem(draftKey) ?? 'null'),
      );
      if (stored) {
        d = stored;
        restored = true;
      }
    } catch {
      /* A corrupted draft is ignored; the wizard starts empty. */
    }
    hydrated = true;
  });
  $effect(() => {
    const snapshot = JSON.stringify(d);
    if (!untrack(() => hydrated)) return;
    try {
      localStorage.setItem(draftKey, snapshot);
    } catch {
      /* Without storage the wizard still works, it just cannot recover a draft. */
    }
  });

  function startOver() {
    if (!window.confirm(t('start.start_over_confirm'))) return;
    d = fresh();
    restored = false;
    error = '';
    importError = null;
    attempted = false;
    templateNotice = '';
    localStorage.removeItem(draftKey);
  }

  type WizardField =
    | 'alias'
    | 'currentTerm'
    | 'lastGpa'
    | 'university'
    | 'program'
    | 'version'
    | 'source'
    | 'cap'
    | 'graduationCredits'
    | 'targetTerms'
    | 'maxTerms'
    | 'shortAfter'
    | 'shortCap'
    | 'gpaRules';
  type FieldErrors = Partial<Record<WizardField, string>>;
  const whole = (v: number | null, max: number) =>
    Number.isInteger(v) && v! >= 1 && v! <= max;

  // Step 1
  let step1Errors = $derived.by(() => {
    const found: FieldErrors = {};
    if (!d.alias.trim() || d.alias.length > 80)
      found.alias = t('start.err.alias');
    if (!whole(d.currentTerm, 14))
      found.currentTerm = t('start.err.range', { max: 14 });
    if (d.lastGpa !== null && !(d.lastGpa >= 0 && d.lastGpa <= 4))
      found.lastGpa = t('start.err.ips');
    return found;
  });
  let step1Ok = $derived(
    Object.keys(step1Errors).length === 0 && d.mission.length <= 500,
  );

  // Step 2: the pasted table
  let parsed = $derived(
    d.paste.trim()
      ? parseCurriculumTable(
          d.paste,
          d.columnFields,
          d.shortAfter.trim() ? shortTerms : undefined,
        )
      : null,
  );
  let tableIssues = $derived(
    parsed?.issues.filter((issue) => issue.row === undefined) ?? [],
  );
  let canUseTable = $derived(
    !!parsed &&
      parsed.missing.length === 0 &&
      parsed.rows.length > 0 &&
      !tableIssues.some((issue) => issue.code === 'UNCLOSED_QUOTE'),
  );
  const headerOf = (text: string) =>
    text.split(/\r?\n/).find((line) => line.trim()) ?? '';
  // A new table has different columns, so earlier column choices no longer apply.
  function setPaste(text: string) {
    if (headerOf(text) !== headerOf(d.paste)) d.columnFields = {};
    d.paste = text;
    templateNotice = '';
    importError = null;
  }
  const separatorKey = {
    ',': 'import.sep.comma',
    ';': 'import.sep.semicolon',
    '\t': 'import.sep.tab',
    spaces: 'import.sep.spaces',
  } as const;

  const confirmReplace = () =>
    !d.rows.length ||
    window.confirm(t('start.replace_confirm', { count: d.rows.length }));

  function useTable() {
    if (!parsed || !confirmReplace()) return;
    const calendar = parsed.shortTerms;
    d.rows = parsed.rows.map((row) => ({ ...row }));
    if (!d.shortAfter.trim()) d.shortAfter = formatShortAfter(calendar);
    d.fromExample = false;
    d.completed = [];
    templateNotice = '';
  }
  async function useExample() {
    if (!confirmReplace()) return;
    loadingExample = true;
    importError = null;
    templateNotice = '';
    try {
      const example = await api<Curriculum>('curriculum/example');
      d.rows = example.courses.map((c) => courseToRow(c));
      d.fromExample = true;
      d.completed = [];
      d.version = example.version;
      d.source = example.source;
      d.cap = example.credit_cap;
      d.graduationCredits = example.graduation_credits;
      d.targetTerms = example.target_terms;
      d.maxTerms = example.max_terms;
      d.system = 'free';
      d.shortAfter = '';
      d.gpaRules = example.gpa_credit_rules
        .map((rule) => `${rule.min_gpa.toFixed(2)} = ${rule.max_credits}`)
        .join('\n');
    } catch (e) {
      importError = { from: 'example', text: msg.errorText(e) };
    } finally {
      loadingExample = false;
    }
  }
  async function readFile(file?: File) {
    if (!file) return;
    importError = null;
    templateNotice = '';
    if (file.size > 200000) {
      const looksJson =
        file.name.toLowerCase().endsWith('.json') ||
        file.type === 'application/json';
      importError = {
        from: 'file',
        text: looksJson
          ? t('error.INVALID_CURRICULUM_JSON')
          : t('error.CSV_TOO_LARGE'),
      };
      return;
    }
    const content = await file.text();
    const isJson =
      file.name.toLowerCase().endsWith('.json') ||
      file.type === 'application/json' ||
      content.trimStart().startsWith('{');
    if (isJson) {
      try {
        const tmpl = parseCurriculumTemplateJson(content);
        if (!confirmReplace()) return;
        d.rows = tmpl.courses.map((c) => courseToRow(c, tmpl.short_terms));
        d.university = tmpl.university;
        d.program = tmpl.program;
        d.version = tmpl.version;
        d.source = tmpl.source;
        d.cap = tmpl.credit_cap;
        d.graduationCredits = tmpl.graduation_credits;
        d.targetTerms = semesterNumber(tmpl.target_terms, tmpl.short_terms);
        d.maxTerms = semesterNumber(tmpl.max_terms, tmpl.short_terms);
        d.system = tmpl.course_system;
        d.shortAfter = formatShortAfter(tmpl.short_terms);
        d.shortCap = tmpl.short_credit_cap;
        d.gpaRules = tmpl.gpa_credit_rules
          .map((rule) => `${rule.min_gpa.toFixed(2)} = ${rule.max_credits}`)
          .join('\n');
        d.completed = [];
        d.fromExample = false;
        d.paste = '';
        templateNotice = t('start.template_loaded');
      } catch (e) {
        importError = { from: 'file', text: msg.errorText(e) };
      }
      return;
    }
    if (file.size > 60000) {
      importError = { from: 'file', text: t('error.CSV_TOO_LARGE') };
      return;
    }
    setPaste(content);
  }

  // Step 2: the edited rows and program rules
  let rowIssues = $derived(checkCourseRows(d.rows, shortTerms));
  let courses = $derived(
    rowIssues.length ? [] : rowsToCourses(d.rows, shortTerms),
  );
  let validCredits = $derived(
    rowsToCourses(d.rows, shortTerms)
      .map((course) => course.credits)
      .filter(Number.isFinite)
      .reduce((sum, credits) => sum + credits, 0),
  );
  let gpa = $derived.by(() => {
    try {
      return { rules: parseGpaRules(d.gpaRules), error: '' };
    } catch (e) {
      return { rules: [], error: msg.errorText(e) };
    }
  });
  // Shown as text: a problem with the list as a whole has no row to sit under.
  let listIssue = $derived(
    d.rows.length
      ? rowIssues.find((issue) => issue.row === undefined)
      : undefined,
  );
  let step2Errors = $derived.by(() => {
    const found: FieldErrors = {};
    for (const field of ['university', 'program', 'version', 'source'] as const)
      if (!d[field].trim()) found[field] = t('start.err.required');
    if (!whole(d.cap, 24)) found.cap = t('start.err.range', { max: 24 });
    if (!whole(d.targetTerms, 14))
      found.targetTerms = t('start.err.range', { max: 14 });
    if (!whole(d.maxTerms, 14))
      found.maxTerms = t('start.err.range', { max: 14 });
    if (gpa.error) found.gpaRules = gpa.error;
    if (
      !parseShortAfter(d.shortAfter) ||
      shortTerms.some((term) => term > maxTerms)
    )
      found.shortAfter = t('calendar.short_invalid');
    if (shortTerms.length && !whole(d.shortCap, 24))
      found.shortCap = t('start.err.range', { max: 24 });

    const total = courses.reduce((sum, c) => sum + c.credits, 0);
    const required = courses
      .filter((c) => c.category === 'required')
      .reduce((sum, c) => sum + c.credits, 0);
    const target = d.graduationCredits;
    if (target !== null && !whole(target, 300))
      found.graduationCredits = t('start.err.range_optional', { max: 300 });
    else if (target !== null && courses.length && total < target)
      found.graduationCredits = t('curriculum.grad_too_high', {
        total,
        target,
      });
    else if (target !== null && required > target)
      found.graduationCredits = t('start.required_over', { required, target });

    const max = d.maxTerms ?? 14;
    if (!found.targetTerms && d.targetTerms! > max)
      found.targetTerms = t('start.target_beyond');
    if (!found.maxTerms && (d.currentTerm ?? 0) > max)
      found.maxTerms = t('start.current_beyond', {
        current: currentTerm,
      });
    else if (
      !found.maxTerms &&
      courses.some((c) => c.recommended_term > maxTerms)
    )
      found.maxTerms = t('start.term_beyond', { max });
    return found;
  });
  let step2Ok = $derived(
    courses.length > 0 && Object.keys(step2Errors).length === 0,
  );
  let fieldErrors = $derived<FieldErrors>(
    d.step === 1 ? step1Errors : d.step === 2 ? step2Errors : {},
  );
  // A wrong value is flagged at once, an empty field only after pressing Next.
  const shownError = (field: WizardField) => {
    const value = d[field];
    const blank =
      value === null || (typeof value === 'string' && !value.trim());
    return attempted || !blank ? fieldErrors[field] : undefined;
  };
  const invalid = (field: WizardField) =>
    shownError(field)
      ? {
          'aria-invalid': true as const,
          'aria-describedby': `${field}-error`,
        }
      : {};

  // Step 3
  let codes = $derived(new Set(courses.map((c) => c.code)));
  // Rows edited after ticking may have removed a course.
  let passed = $derived(d.completed.filter((code) => codes.has(code)));
  let passedCredits = $derived(
    courses
      .filter((c) => passed.includes(c.code))
      .reduce((sum, c) => sum + c.credits, 0),
  );
  let passedIssues = $derived(checkPassed(courses, passed));
  let terms = $derived(
    [...new Set(courses.map((c) => c.recommended_term))].sort((a, b) => a - b),
  );
  let markUntil = $derived(currentTerm - 1);
  function markEarlierSemesters() {
    const earlier = courses
      .filter((c) => c.recommended_term <= markUntil)
      .map((c) => c.code);
    d.completed = [...new Set([...passed, ...earlier])];
  }
  const issueText = (issue: {
    course: string;
    missing: (string | string[])[];
  }) =>
    t('error.issue', {
      course: issue.course,
      missing: issue.missing
        .map((m) => (Array.isArray(m) ? m.join(t('list.or')) : m))
        .join(', '),
    });

  // Step 4 (optional)
  let budgetIssues = $derived(
    checkGoalsAndBudget(
      d.availableHours,
      d.minutesPerCredit,
      d.goals,
      maxTerms,
    ),
  );

  async function submit(includeBudget = true) {
    if (!step1Ok || !step2Ok || passedIssues.length) return;
    if (includeBudget && budgetIssues.length) return;
    busy = true;
    error = '';
    try {
      await api('workspace/import', 'POST', {
        alias: d.alias,
        plan_name: t('start.plan_name'),
        current_term: currentTerm,
        last_gpa: d.lastGpa,
        mission: d.mission.trim() || null,
        completed: passed,
        time_budget: includeBudget
          ? buildTimeBudget(d.availableHours, d.minutesPerCredit)
          : null,
        goals: includeBudget ? buildGoalsPayload(d.goals) : [],
        curriculum: {
          id: crypto.randomUUID(),
          name: `${d.university.trim()} | ${d.program.trim()}`,
          version: d.version,
          status: 'user_supplied',
          disclaimer:
            'User-supplied curriculum. Verify rules with your university.',
          source: d.source,
          credit_cap: d.cap,
          graduation_credits: d.graduationCredits,
          max_terms: maxTerms,
          target_terms: asTerm(d.targetTerms, 8),
          short_terms: shortTerms,
          short_credit_cap: d.shortCap ?? 9,
          course_system: d.system,
          gpa_credit_rules: gpa.rules,
          courses,
        },
      });
      localStorage.removeItem(draftKey);
      hydrated = false;
      await invalidateAll();
      await goto('/');
    } catch (e) {
      error = msg.errorText(e);
    } finally {
      busy = false;
    }
  }

  const steps = [1, 2, 3, 4] as const;
  const go = (step: 1 | 2 | 3 | 4) => {
    d.step = step;
    error = '';
    importError = null;
    attempted = false;
    window.scrollTo({ top: 0 });
  };
  async function next() {
    if (d.step === 1 ? step1Ok : step2Ok) {
      go((d.step + 1) as 2 | 3);
      return;
    }
    attempted = true;
    await tick();
    wizard
      ?.querySelector<HTMLElement>(
        '[aria-invalid="true"], .has-issue:not(:has([aria-invalid="true"])) input, #list-error',
      )
      ?.focus();
  }
</script>

<svelte:head><title>{t('start.title')}</title></svelte:head>
<div class="page-heading">
  <div>
    <h1>{t('start.heading')}</h1>
    <p>{t('start.lead')}</p>
  </div>
</div>
{#snippet fieldError(field: WizardField)}{#if shownError(field)}<p
      class="field-error"
      id={`${field}-error`}
    >
      {shownError(field)}
    </p>{/if}{/snippet}
{#snippet importProblem(
  from: 'example' | 'file',
)}{#if importError?.from === from}<p class="error-banner" role="alert">
      {importError.text}
    </p>{/if}{/snippet}
<div class="reading-column start-wizard" bind:this={wizard}>
  <ol class="steps" aria-label={t('start.steps_aria')}>
    {#each steps as step}<li
        class:current={d.step === step}
        class:done={d.step > step}
        aria-current={d.step === step ? 'step' : undefined}
      >
        {#if step < d.step}<button
            type="button"
            class="step-jump"
            onclick={() => go(step)}
            ><span>{step}</span>{t(`start.step.${step}`)}</button
          >{:else}<span>{step}</span>{t(`start.step.${step}`)}{/if}
      </li>{/each}
  </ol>
  {#if restored}<p class="warning-banner start-restored" role="status">
      {t('start.draft_restored')}<button
        type="button"
        class="button subtle"
        onclick={startOver}>{t('start.start_over')}</button
      >
    </p>{/if}

  {#if d.step === 1}<section
      class="panel form-stack"
      aria-labelledby="step-heading"
    >
      <div>
        <p class="eyebrow">{t('start.step_of', { n: 1 })}</p>
        <h2 id="step-heading">{t('start.step.1')}</h2>
      </div>
      <div class="form-grid three-col">
        <div class="field-block">
          <label
            >{t('curriculum.alias')}<input
              bind:value={d.alias}
              {...invalid('alias')}
              required
              maxlength="80"
              placeholder={t('curriculum.alias_placeholder')}
            /></label
          >{@render fieldError('alias')}
        </div>
        <div class="field-block">
          <label
            >{t('curriculum.current')}<input
              type="number"
              min="1"
              max="14"
              bind:value={d.currentTerm}
              {...invalid('currentTerm')}
              required
            /></label
          >{@render fieldError('currentTerm')}
        </div>
        <div class="field-block">
          <label
            >{t('curriculum.last_ips')}<input
              type="number"
              min="0"
              max="4"
              step="0.01"
              bind:value={d.lastGpa}
              {...invalid('lastGpa')}
              placeholder={t('curriculum.ips_placeholder')}
            /></label
          >{@render fieldError('lastGpa')}
        </div>
      </div>
      <div class="field-block">
        <label
          >{t('start.mission')}<textarea
            bind:value={d.mission}
            maxlength="500"
            rows="3"
            placeholder={t('start.mission_placeholder')}
          ></textarea></label
        >
        <p class="muted small char-count">
          {t('start.mission_count', { count: d.mission.length })}
        </p>
      </div>
    </section>{/if}

  {#if d.step === 2}<section class="panel" aria-labelledby="step-heading">
      <p class="eyebrow">{t('start.step_of', { n: 2 })}</p>
      <h2 id="step-heading">{t('start.step.2')}</h2>
      <div class="section-heading">
        <h3>{t('start.paste_heading')}</h3>
        <button
          type="button"
          class="button"
          disabled={loadingExample}
          onclick={useExample}
          >{loadingExample
            ? t('start.example_loading')
            : t('start.example')}</button
        >
      </div>
      {@render importProblem('example')}
      <p class="muted small">{t('import.paste_hint')}</p>
      <p class="muted small">
        {t('curriculum.csv_hint_a')}<code>A|B</code>{t('curriculum.csv_hint_b')}
      </p>
      <div class="field-block">
        <label
          >{t('curriculum.paste')}<textarea
            value={d.paste}
            aria-invalid={attempted && !d.rows.length ? true : undefined}
            aria-describedby={attempted && !d.rows.length
              ? 'rows-error'
              : undefined}
            oninput={(e) => setPaste(e.currentTarget.value)}
            rows="6"
            placeholder="code,name,credits,recommended_term,prerequisites"
          ></textarea></label
        >{#if attempted && !d.rows.length}<p
            class="field-error"
            id="rows-error"
          >
            {t('start.err.rows')}
          </p>{/if}
      </div>
      <div class="toolbar-actions">
        <label class="file-label"
          >{t('curriculum.choose_file')}<input
            type="file"
            accept=".csv,.tsv,.txt,.json,text/csv,application/json"
            onchange={(e) => {
              const file = e.currentTarget.files?.[0];
              e.currentTarget.value = '';
              void readFile(file);
            }}
          /></label
        ><a href="/curriculum-template.csv" download class="text-link"
          >{t('curriculum.template')}</a
        >
      </div>
      {@render importProblem('file')}
      {#if templateNotice}<p class="success-banner small" role="status">
          {templateNotice}
        </p>{/if}
      {#if parsed}
        <p class="muted small">
          {t('import.separator', { name: t(separatorKey[parsed.delimiter]) })}
        </p>
        <details class="column-map" open={parsed.missing.length > 0}>
          <summary class="small">{t('import.columns')}</summary>
          <div class="table-scroll">
            <table>
              <tbody
                >{#each parsed.columns as column (column.index)}<tr
                    ><td>{column.header || `#${column.index + 1}`}</td><td
                      ><select
                        aria-label={t('import.column_aria', {
                          header: column.header || `#${column.index + 1}`,
                        })}
                        value={column.field ?? ''}
                        onchange={(e) => {
                          d.columnFields = {
                            ...d.columnFields,
                            [column.index]: e.currentTarget.value as Field | '',
                          };
                        }}
                        ><option value=""
                          >{column.field === null && column.auto
                            ? t('import.guess')
                            : t('import.ignore')}</option
                        >{#each FIELDS as field}<option value={field}
                            >{t(`import.field.${field}`)}</option
                          >{/each}</select
                      ></td
                    ></tr
                  >{/each}</tbody
              >
            </table>
          </div>
        </details>
        {#if tableIssues.length}<ul class="finding-list warning-banner">
            {#each tableIssues as issue}<li>
                <p>{msg.describe('import', issue)}</p>
              </li>{/each}
          </ul>{/if}
        <div class="toolbar-actions">
          <button
            type="button"
            class="button primary"
            disabled={!canUseTable}
            onclick={useTable}>{t('start.use_table')}</button
          >{#if d.rows.length}<span class="muted small"
              >{t('start.use_table_hint')}</span
            >{/if}
        </div>
      {/if}

      <div class="section-heading">
        <h3>{t('start.rows_heading')}</h3>
        <span class="tag"
          >{t('start.total', {
            count: d.rows.length,
            credits: validCredits,
          })}</span
        >
      </div>
      {#if d.fromExample}<p class="warning-banner small">
          {t('start.example_label')}
        </p>{/if}
      <p class="muted small">{t('start.rows_hint')}</p>
      {#if rowIssues.length && d.rows.length}<p class="warning-banner small">
          {t('start.rows_issues', { count: rowIssues.length })}
        </p>{/if}
      {#if listIssue}<p class="field-error" id="list-error" tabindex="-1">
          {msg.describe('import', listIssue)}
        </p>{/if}
      <CourseRowsEditor
        hasShort={shortTerms.length > 0}
        bind:rows={d.rows}
        issues={rowIssues}
      />

      <h3>{t('start.rules_heading')}</h3>
      <div class="form-grid">
        <div class="field-block">
          <label
            >{t('curriculum.university')}<input
              bind:value={d.university}
              {...invalid('university')}
              required
              maxlength="70"
              placeholder={t('curriculum.university_placeholder')}
            /></label
          >{@render fieldError('university')}
        </div>
        <div class="field-block">
          <label
            >{t('curriculum.program')}<input
              bind:value={d.program}
              {...invalid('program')}
              required
              maxlength="70"
              placeholder={t('curriculum.program_placeholder')}
            /></label
          >{@render fieldError('program')}
        </div>
        <div class="field-block">
          <label
            >{t('curriculum.version')}<input
              bind:value={d.version}
              {...invalid('version')}
              required
              maxlength="80"
            /></label
          >{@render fieldError('version')}
        </div>
        <div class="field-block">
          <label
            >{t('curriculum.source')}<input
              bind:value={d.source}
              {...invalid('source')}
              required
              maxlength="500"
              placeholder={t('curriculum.source_placeholder')}
            /></label
          >{@render fieldError('source')}
        </div>
        <div class="field-block">
          <label
            >{t('curriculum.max_credits')}<input
              type="number"
              min="1"
              max="24"
              bind:value={d.cap}
              {...invalid('cap')}
              required
            /></label
          >{@render fieldError('cap')}
        </div>
        <div class="field-block">
          <label
            >{t('curriculum.grad_credits')}<input
              type="number"
              min="1"
              max="300"
              bind:value={d.graduationCredits}
              {...invalid('graduationCredits')}
              placeholder={t('curriculum.grad_placeholder')}
            /></label
          >{@render fieldError('graduationCredits')}
        </div>
        <div class="field-block">
          <label
            >{t('curriculum.on_time')}<input
              type="number"
              min="1"
              max="14"
              bind:value={d.targetTerms}
              {...invalid('targetTerms')}
              required
            /></label
          >{@render fieldError('targetTerms')}
        </div>
        <div class="field-block">
          <label
            >{t('curriculum.max_period')}<input
              type="number"
              min="1"
              max="14"
              bind:value={d.maxTerms}
              {...invalid('maxTerms')}
              required
            /></label
          >{@render fieldError('maxTerms')}
        </div>
        <CalendarFields
          bind:system={d.system}
          bind:shortAfter={d.shortAfter}
          bind:shortCap={d.shortCap}
          invalid={!!step2Errors.shortAfter}
        />
      </div>
      <div class="field-block">
        <label
          >{t('curriculum.ips_rules')}<textarea
            bind:value={d.gpaRules}
            {...invalid('gpaRules')}
            rows="4"
            placeholder="3.00 = 24"
          ></textarea></label
        >{@render fieldError('gpaRules')}
      </div>
      <p class="muted small">{t('curriculum.ips_rules_hint')}</p>
      <p class="warning-banner small">{t('curriculum.warning')}</p>
    </section>{/if}

  {#if d.step === 3}<section class="panel" aria-labelledby="step-heading">
      <p class="eyebrow">{t('start.step_of', { n: 3 })}</p>
      <h2 id="step-heading">{t('start.passed_heading')}</h2>
      <p class="muted">{t('start.passed_lead')}</p>
      <div class="toolbar-actions">
        {#if markUntil >= 1}<button
            type="button"
            class="button"
            onclick={markEarlierSemesters}
            >{t('start.mark_until', { term: markUntil })}</button
          >{/if}<button
          type="button"
          class="button subtle"
          disabled={!passed.length}
          onclick={() => (d.completed = [])}>{t('start.clear_passed')}</button
        ><span class="tag"
          >{t('start.passed_count', {
            count: passed.length,
            credits: passedCredits,
          })}</span
        >
      </div>
      {#each terms as term (term)}<fieldset class="passed-group">
          <legend>{t('common.semester', { term })}</legend>
          <div class="course-checklist">
            {#each courses.filter((c) => c.recommended_term === term) as course (course.code)}<label
                ><input
                  type="checkbox"
                  value={course.code}
                  checked={passed.includes(course.code)}
                  onchange={(e) => {
                    d.completed = e.currentTarget.checked
                      ? [...new Set([...passed, course.code])]
                      : passed.filter((code) => code !== course.code);
                  }}
                />
                <div>
                  <strong>{course.name}</strong><small
                    >{t('plan.course_meta', {
                      code: course.code,
                      credits: course.credits,
                    })}</small
                  >
                </div></label
              >{/each}
          </div>
        </fieldset>{/each}
      {#if passedIssues.length}<div class="warning-banner" role="status">
          <strong>{t('start.passed_issues')}</strong>
          <ul>
            {#each passedIssues as issue}<li>{issueText(issue)}</li>{/each}
          </ul>
        </div>{/if}
      <p class="footnote">{t('curriculum.footnote')}</p>
    </section>{/if}

  {#if d.step === 4}<section class="panel" aria-labelledby="step-heading">
      <p class="eyebrow">{t('start.step_of', { n: 4 })}</p>
      <h2 id="step-heading">{t('start.budget_heading')}</h2>
      <p class="muted">{t('start.budget_lead')}</p>
      <GoalsBudgetEditor
        bind:availableHours={d.availableHours}
        bind:minutesPerCredit={d.minutesPerCredit}
        bind:goals={d.goals}
        {maxTerms}
        {currentTerm}
      />
      <p class="footnote">{t('curriculum.footnote')}</p>
    </section>{/if}

  {#if error}<p class="error-banner" role="alert">{error}</p>{/if}
  <div class="wizard-actions">
    {#if d.step > 1}<button
        type="button"
        class="button"
        onclick={() => go((d.step - 1) as 1 | 2 | 3)}>{t('start.back')}</button
      >{/if}
    {#if d.step < 3}<button
        type="button"
        class="button primary"
        disabled={!hydrated}
        onclick={next}>{t('start.next')}<Icon name="arrow" size={15} /></button
      >{:else if d.step === 3}<button
        type="button"
        class="button"
        disabled={busy || !step1Ok || !step2Ok || passedIssues.length > 0}
        onclick={() => submit(false)}
        >{busy ? t('start.creating') : t('start.create')}</button
      ><button
        type="button"
        class="button primary"
        disabled={busy || !step1Ok || !step2Ok || passedIssues.length > 0}
        onclick={() => go(4)}
        >{t('start.next')}<Icon name="arrow" size={15} /></button
      >{:else}<button
        type="button"
        class="button subtle"
        disabled={busy || !step1Ok || !step2Ok || passedIssues.length > 0}
        onclick={() => submit(false)}>{t('start.skip_create')}</button
      ><button
        type="button"
        class="button primary"
        disabled={busy ||
          !step1Ok ||
          !step2Ok ||
          passedIssues.length > 0 ||
          budgetIssues.length > 0}
        onclick={() => submit(true)}
        >{busy ? t('start.creating') : t('start.create')}</button
      >{/if}
  </div>
</div>
