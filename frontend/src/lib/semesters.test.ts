import { describe, expect, it } from 'vitest';
import {
  SHORT,
  formatShortAfter,
  parseShortAfter,
  season,
  semesterNumber,
  shortIndex,
  termCode,
  termOfSemester,
} from './semesters.js';
import {
  courseToRow,
  offeringValue,
  parseCurriculumTable,
  readOffering,
  rowsToCourses,
} from './curriculum-import.js';
import { lookup, translate } from './i18n/index.js';

// Semesters 1, 2, short 1, 3, 4, short 2, 5.
const SHORTS = [3, 6];

describe('semester calendar', () => {
  it('counts odd and even over regular semesters only', () => {
    expect([1, 2, 3, 4, 5, 6, 7].map((t) => season(t, SHORTS))).toEqual([
      1,
      0,
      SHORT,
      1,
      0,
      SHORT,
      1,
    ]);
    expect([1, 2, 3, 4].map((t) => season(t))).toEqual([1, 0, 1, 0]);
  });

  it('converts between the number students use and the position', () => {
    for (let semester = 1; semester <= 8; semester++)
      expect(semesterNumber(termOfSemester(semester, SHORTS), SHORTS)).toBe(
        semester,
      );
    expect(termOfSemester(8, SHORTS)).toBe(10);
    expect([2, 3, 4].map((t) => termCode(t, SHORTS))).toEqual([
      '2',
      'SP1',
      '3',
    ]);
  });

  it('reads the semesters followed by a short one', () => {
    expect(parseShortAfter('2, 4')).toEqual(SHORTS);
    expect(formatShortAfter(SHORTS)).toBe('2, 4');
    expect(parseShortAfter('')).toEqual([]);
    for (const wrong of ['4, 2', '2, 2', 'dua', '0', '14'])
      expect(parseShortAfter(wrong)).toBeNull();
  });

  it('recognises the ways a table names a short semester', () => {
    for (const text of [
      'SP1',
      'sp 1',
      'Pendek 1',
      'semester pendek 1',
      'Short 1',
    ])
      expect(shortIndex(text)).toBe(1);
    expect(shortIndex('1')).toBeNull();
  });
});

describe('importing a curriculum with short semesters', () => {
  const table = [
    'code,name,credits,semester,prerequisites,offered',
    'A,Alpha,3,2,,',
    'B,Beta,3,SP1,,',
    'C,Gamma,3,3,A,ganjil dan pendek',
  ].join('\n');

  it('places courses by name and assumes a short semester after semester 2', () => {
    const parsed = parseCurriculumTable(table);
    expect(parsed.issues).toEqual([]);
    expect(parsed.shortTerms).toEqual([3]);
    expect(
      parsed.courses.map((c) => [c.recommended_term, c.offered_terms]),
    ).toEqual([
      [2, [0, 1]],
      [3, [SHORT]],
      [4, [1, SHORT]],
    ]);
  });

  it('asks for the calendar when a named short semester is missing', () => {
    expect(
      parseCurriculumTable(table, {}, []).issues.map((i) => i.code),
    ).toEqual(['UNKNOWN_SHORT']);
  });

  it('keeps courses unchanged through the row editor', () => {
    const { courses } = parseCurriculumTable(table);
    expect(
      rowsToCourses(
        courses.map((c) => courseToRow(c, [3])),
        [3],
      ),
    ).toEqual(courses);
    for (const offered of [[0], [1], [2], [0, 1], [1, 2], [0, 2], [0, 1, 2]])
      for (const inShort of [false, true])
        expect(
          readOffering(offeringValue(offered, inShort), inShort)?.sort(),
        ).toEqual(offered);
  });
});

describe('semester names', () => {
  it('names short semesters and renumbers the ones after them', () => {
    const name = (locale: 'en' | 'id', term: number) =>
      translate(locale, 'common.semester', { term }, SHORTS);
    expect([2, 3, 4, 6].map((term) => name('id', term))).toEqual([
      'Semester 2',
      'Semester pendek 1',
      'Semester 3',
      'Semester pendek 2',
    ]);
    expect([3, 4].map((term) => name('en', term))).toEqual([
      'Short semester 1',
      'Semester 3',
    ]);
    expect(translate('id', 'common.semester', { term: 3 })).toBe('Semester 3');
  });

  it('states the study period in regular semesters', () => {
    expect(
      lookup(
        'id',
        'finding.STUDY_PERIOD',
        { course: 'A', term: 11, max_terms: 10 },
        SHORTS,
      ),
    ).toContain('maksimum 8 semester');
  });
});
