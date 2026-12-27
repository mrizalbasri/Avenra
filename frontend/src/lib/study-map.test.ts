import { describe, expect, it } from 'vitest';
import {
  buildStudyMap,
  certificateProgress,
  nearestDeadlines,
} from './study-map.js';
import type { Course, Curriculum, Goal, Plan, Profile, Task } from './types.js';

const course = (code: string, prerequisites: string[] = []): Course => ({
  code,
  name: `Name ${code}`,
  credits: 3,
  recommended_term: 1,
  category: 'required',
  prerequisites,
  any_prerequisites: [],
  corequisites: [],
  min_credits_earned: 0,
  offered_terms: [0, 1],
});
const goal = (id: string, kind: Goal['kind'], start: number, end: number) =>
  ({
    id,
    title: id,
    kind,
    start_term: start,
    end_term: end,
    weekly_hours: 5,
    target_count: kind === 'certificate' ? 3 : null,
  }) satisfies Goal;
const curriculum = {
  max_terms: 14,
  courses: [course('A'), course('B', ['A']), course('C', ['B']), course('D')],
} as Curriculum;
const profile = {
  current_term: 1,
  completed: ['D'],
  goals: [goal('bem', 'organisation', 1, 1), goal('cert', 'certificate', 1, 4)],
  time_budget: null,
} as unknown as Profile;
const plan = {
  assignments: { A: 1, B: 2, C: 3 },
  failed: [],
  validation: { caps: { 1: 20, 2: 24, 3: 24 } },
} as unknown as Plan;
const task = (id: string, values: Partial<Task>) =>
  ({ id, goal_id: 'cert', done: false, due_date: null, ...values }) as Task;

describe('buildStudyMap', () => {
  it('covers every semester to the last course or activity', () => {
    const map = buildStudyMap(curriculum, profile, plan);
    expect(map.map((s) => s.term)).toEqual([1, 2, 3, 4]);
    expect(map[0].courses.map((c) => c.course.code)).toEqual(['A']);
    expect(map[0].courses[0].unlocks.map((c) => c.code)).toEqual(['B']);
    expect(map[0]).toMatchObject({ credits: 3, cap: 20, goalHours: 10 });
    expect(map[0].goals.map((g) => g.id)).toEqual(['bem']);
    expect(map[3].goals).toEqual([]);
    expect(map[3].certificates.map((g) => g.id)).toEqual(['cert']);
  });

  it('brings a passed course back when the plan repeats it', () => {
    const map = buildStudyMap(curriculum, profile, {
      ...plan,
      assignments: { ...plan.assignments, D: 2 },
      failed: ['D'],
    });
    expect(map[1].courses.map((c) => c.course.code)).toEqual(['B', 'D']);
  });

  it('still shows activities without a plan', () => {
    const map = buildStudyMap(curriculum, profile, undefined);
    expect(map).toHaveLength(4);
    expect(map[0].cap).toBeNull();
  });
});

it('counts a certificate only once its target is done', () => {
  const tasks = [
    task('one', { done: true }),
    task('two', {}),
    task('other', { goal_id: 'bem', done: true }),
  ];
  const progress = certificateProgress(profile.goals[1], tasks);
  expect(progress).toMatchObject({ collected: 1, target: 3 });
  expect(progress.items).toHaveLength(2);
});

it('lists open deadlines nearest first', () => {
  const tasks = [
    task('late', { due_date: '2027-02-01' }),
    task('soon', { due_date: '2027-01-05' }),
    task('done', { due_date: '2027-01-01', done: true }),
    task('none', {}),
  ];
  expect(nearestDeadlines(tasks).map((t) => t.id)).toEqual(['soon', 'late']);
});
