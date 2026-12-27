// The semester calendar; mirrors Curriculum.season in backend/app/curriculum.py.
// Terms are positions counted in order, short semesters included: with short terms
// [3], position 3 is the short semester after semester 2 and position 4 is semester 3.

export const EVEN = 0;
export const ODD = 1;
export const SHORT = 2;
export const MAX_SEMESTERS = 14;
const MAX_SHORT = 6;

/** The semester number students use. For a short semester, the one it follows. */
export const semesterNumber = (term: number, shortTerms: number[] = []) =>
  term - shortTerms.filter((short) => short <= term).length;

export function season(term: number, shortTerms: number[] = []) {
  return shortTerms.includes(term)
    ? SHORT
    : semesterNumber(term, shortTerms) % 2;
}

/** Position of regular semester `semester`; the reverse of semesterNumber. */
export function termOfSemester(semester: number, shortTerms: number[] = []) {
  let term = semester;
  for (const short of shortTerms) if (short <= term) term++;
  return term;
}

/** "3" for a regular semester, "SP1" for the first short one, as typed in a table. */
export function termCode(term: number, shortTerms: number[] = []) {
  const index = shortTerms.indexOf(term);
  return index < 0
    ? String(semesterNumber(term, shortTerms))
    : `SP${index + 1}`;
}

const SHORT_CODE =
  /^(?:sp|sa|p|(?:semester\s+)?(?:pendek|antara)|short(?:\s+(?:semester|term))?)[\s.-]*(\d+)$/i;

/** Which short semester a table cell names, or null when it is not a short one. */
export function shortIndex(text: string): number | null {
  const found = SHORT_CODE.exec(text.trim());
  return found ? Number(found[1]) : null;
}

/** Reads "2, 4": the regular semesters followed by a short one. Null when invalid. */
export function parseShortAfter(text: string): number[] | null {
  const parts = text.split(/[\s,;]+/).filter(Boolean);
  const after = parts.map(Number);
  const valid =
    after.length <= MAX_SHORT &&
    after.every(
      (n, i) =>
        Number.isInteger(n) &&
        n >= 1 &&
        n < MAX_SEMESTERS &&
        (i === 0 || n > after[i - 1]),
    );
  return valid ? after.map((n, i) => n + i + 1) : null;
}

export const formatShortAfter = (shortTerms: number[] = []) =>
  shortTerms.map((term, i) => term - i - 1).join(', ');
