<script lang="ts">
  import Icon from '#lib/components/Icon.svelte';
  import { formatHours } from '#lib/goals.js';
  import { useI18n } from '#lib/i18n/context.js';
  import {
    buildStudyMap,
    certificateProgress,
    nearestDeadlines,
  } from '#lib/study-map.js';
  import type { Course, Goal } from '#lib/types.js';
  import type { PageProps } from './$types';
  let { data }: PageProps = $props();
  const { t } = useI18n();
  let profile = $derived(data.workspace?.profile ?? null);
  let curriculum = $derived(data.workspace?.curriculum);
  let plan = $derived.by(() => {
    const active = data.workspace?.plans.filter((p) => !p.archived) ?? [];
    return active.find((p) => p.is_primary) ?? active[0];
  });
  let tasks = $derived(data.study?.tasks ?? []);
  let semesters = $derived(
    profile && curriculum ? buildStudyMap(curriculum, profile, plan) : [],
  );
  let passed = $derived(
    curriculum?.courses.filter((c) => profile?.completed.includes(c.code)) ??
      [],
  );
  let deadlines = $derived(nearestDeadlines(tasks));
  const kindLabel = (kind: Goal['kind']) => t(`goals.kind_${kind}`);
  const unlockText = (courses: Course[]) => {
    const list = courses
      .slice(0, 2)
      .map((c) => c.name)
      .join(', ');
    return t('map.unlocks', {
      list:
        courses.length > 2
          ? t('map.unlocks_more', { list, count: courses.length - 2 })
          : list,
    });
  };
</script>

<svelte:head><title>{t('map.title')}</title></svelte:head>
<div class="page-heading">
  <div>
    <h1>{t('map.heading')}</h1>
    <p>{t('map.lead')}</p>
  </div>
  <a class="button" href="/profile"
    ><Icon name="plus" size={16} />{t('map.edit_activities')}</a
  >
</div>
{#if profile}
  {#if !data.study}<p class="error-banner" role="alert">
      {t('map.study_error')}
    </p>{/if}
  {#if passed.length && profile.current_term > 1}<p class="muted">
      {t('map.passed', {
        last: profile.current_term - 1,
        count: passed.length,
        credits: passed.reduce((sum, c) => sum + c.credits, 0),
      })}
    </p>{/if}
  <ol class="study-map">
    {#each semesters as semester (semester.term)}
      {@const isNow = semester.term === profile.current_term}
      <li class="panel" aria-labelledby={`map-${semester.term}`}>
        <div class="section-heading">
          <h2 id={`map-${semester.term}`}>
            {t('map.semester', { term: semester.term })}
          </h2>
          <div class="map-tags">
            {#if isNow}<span class="tag">{t('map.now')}</span
              >{:else if semester.term === profile.current_term + 1}<span
                class="tag">{t('map.next')}</span
              >{/if}
            {#if semester.cap !== null}<span
                class="tag"
                class:warning={semester.credits > semester.cap}
                >{t('map.credits', {
                  credits: semester.credits,
                  cap: semester.cap,
                })}</span
              >{/if}
            {#if semester.hours}<span
                class="tag"
                class:warning={semester.hours.over}
                >{#if semester.hours.over}<Icon
                    name="alert"
                    size={12}
                  />{/if}{t('map.hours', {
                  total: formatHours(semester.hours.totalHours),
                  available: formatHours(semester.hours.availableHours),
                })}</span
              >{:else if semester.goalHours > 0}<span class="tag"
                >{t('map.goal_hours', {
                  hours: formatHours(semester.goalHours),
                })}</span
              >{/if}
          </div>
        </div>
        <div class="map-columns">
          <section>
            <h3>{t('map.courses')}</h3>
            {#if semester.courses.length}<ul class="map-list">
                {#each semester.courses as { course, unlocks } (course.code)}<li
                  >
                    <strong>{course.name}</strong>
                    <span class="muted small"
                      >{t('map.course_meta', {
                        code: course.code,
                        credits: course.credits,
                      })}</span
                    >
                    {#if unlocks.length}<span class="muted small"
                        >{unlockText(unlocks)}</span
                      >{/if}
                  </li>{/each}
              </ul>{:else}<p class="muted small">{t('map.no_courses')}</p>{/if}
            {#if plan}<a class="text-link" href={`/plans/${plan.id}`}
                >{t('map.edit_plan')}</a
              >{/if}
          </section>
          <section>
            <h3>{t('map.activities')}</h3>
            {#if semester.goals.length}<ul class="map-list">
                {#each semester.goals as goal (goal.id)}<li>
                    <strong>{goal.title}</strong>
                    <span class="muted small"
                      >{t('map.activity_meta', {
                        kind: kindLabel(goal.kind),
                        hours: formatHours(goal.weekly_hours),
                      })}</span
                    >
                  </li>{/each}
              </ul>{:else}<p class="muted small">
                {t('map.no_activities')}
              </p>{/if}
            {#if isNow && deadlines.length}<h3>{t('map.deadlines')}</h3>
              <ul class="map-list">
                {#each deadlines as task (task.id)}<li>
                    <strong>{task.title}</strong>
                    <span class="muted small">{task.due_date}</span>
                  </li>{/each}
              </ul>{/if}
          </section>
          <section>
            <h3>{t('map.certificates')}</h3>
            {#if semester.certificates.length}<ul class="map-list">
                {#each semester.certificates as goal (goal.id)}
                  {@const progress = certificateProgress(goal, tasks)}
                  <li>
                    <strong>{goal.title}</strong>
                    <span class="muted small"
                      >{progress.target
                        ? t('map.collected_of', {
                            done: progress.collected,
                            target: progress.target,
                          })
                        : t('map.collected', {
                            done: progress.collected,
                          })}</span
                    >
                    {#if progress.target}<progress
                        value={Math.min(progress.collected, progress.target)}
                        max={progress.target}
                        aria-label={goal.title}
                      ></progress>{/if}
                    {#if isNow}
                      {#if progress.items.length}<ul class="map-certificates">
                          {#each progress.items as item (item.id)}<li>
                              <span>{item.title}</span><span class="muted small"
                                >{item.done
                                  ? t('map.certificate_done')
                                  : t('map.certificate_open')}</span
                              >
                            </li>{/each}
                        </ul>{/if}
                      <a
                        class="text-link"
                        href={`/study?goal=${goal.id}`}
                        aria-label={t('map.add_certificate_aria', {
                          title: goal.title,
                        })}>{t('map.add_certificate')}</a
                      >{/if}
                  </li>{/each}
              </ul>{:else}<p class="muted small">
                {t('map.no_certificates')}
              </p>{/if}
          </section>
        </div>
      </li>{/each}
  </ol>
{/if}

<style>
  .study-map {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .map-tags {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .map-columns {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr));
    gap: 24px;
  }
  .map-columns h3 {
    margin: 0 0 12px;
    font-size: 13px;
  }
  .map-list + h3 {
    margin-top: 22px;
  }
  .map-list,
  .map-certificates {
    display: grid;
    gap: 12px;
    margin: 0 0 14px;
    padding: 0;
    list-style: none;
  }
  .map-list > li {
    display: grid;
    gap: 3px;
    overflow-wrap: anywhere;
  }
  .map-list strong {
    font-size: 13px;
    font-weight: 550;
  }
  .map-certificates {
    gap: 6px;
    margin: 8px 0;
    font-size: 12px;
  }
  .map-certificates li {
    display: flex;
    justify-content: space-between;
    gap: 12px;
  }
</style>
