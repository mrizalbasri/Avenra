import { semesterHours } from './goals.js';
import { goalHoursInTerm } from './rules.js';
import type { Course, Curriculum, Goal, Plan, Profile, Task } from './types.js';

export type MapSemester = {
  term: number;
  courses: { course: Course; unlocks: Course[] }[];
  credits: number;
  cap: number | null;
  goals: Goal[];
  certificates: Goal[];
  goalHours: number;
  /** Null until the student enters the weekly hours they have. */
  hours: ReturnType<typeof semesterHours> | null;
};

/** Every semester from now to the last planned course or activity. */
export function buildStudyMap(
  curriculum: Curriculum,
  profile: Profile,
  plan: Plan | undefined,
): MapSemester[] {
  const failed = new Set(plan?.failed ?? []);
  const done = new Set(profile.completed.filter((code) => !failed.has(code)));
  const remaining = curriculum.courses.filter((c) => !done.has(c.code));
  const termOf = (course: Course) => plan?.assignments[course.code] ?? null;
  const last = Math.min(
    curriculum.max_terms,
    Math.max(
      profile.current_term,
      ...remaining.map((c) => termOf(c) ?? 0),
      ...profile.goals.map((goal) => goal.end_term),
    ),
  );
  const semesters: MapSemester[] = [];
  for (let term = profile.current_term; term <= last; term++) {
    const courses = remaining
      .filter((c) => termOf(c) === term)
      .map((course) => ({
        course,
        unlocks: remaining.filter(
          (c) =>
            c.prerequisites.includes(course.code) ||
            c.any_prerequisites.some((group) => group.includes(course.code)),
        ),
      }));
    const credits = courses.reduce((sum, c) => sum + c.course.credits, 0);
    const active = profile.goals.filter(
      (goal) => goal.start_term <= term && term <= goal.end_term,
    );
    semesters.push({
      term,
      courses,
      credits,
      cap: plan?.validation.caps[term] ?? null,
      goals: active.filter((goal) => goal.kind !== 'certificate'),
      certificates: active.filter((goal) => goal.kind === 'certificate'),
      goalHours: goalHoursInTerm(profile.goals, term),
      hours: profile.time_budget
        ? semesterHours(credits, profile.goals, term, profile.time_budget)
        : null,
    });
  }
  return semesters;
}

/** A certificate counts as collected once its target is marked done. */
export function certificateProgress(goal: Goal, tasks: Task[]) {
  const items = tasks.filter((task) => task.goal_id === goal.id);
  return {
    items,
    collected: items.filter((task) => task.done).length,
    target: goal.target_count ?? null,
  };
}

/** Open targets with a due date, nearest first. */
export function nearestDeadlines(tasks: Task[], limit = 5) {
  return tasks
    .filter((task) => !task.done && task.due_date)
    .sort((a, b) => a.due_date!.localeCompare(b.due_date!))
    .slice(0, limit);
}
