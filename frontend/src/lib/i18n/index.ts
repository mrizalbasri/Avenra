import { en, type MessageKey } from './en.js';
import { id } from './id.js';
import { semesterNumber } from '../semesters.js';

export const locales = ['en', 'id'] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = 'en';
export const localeCookie = 'avenra_locale';

const dictionaries: Record<Locale, Record<MessageKey, string>> = { en, id };

type PluralSuffix = '.one' | '.other';
type StripPlural<K> = K extends `${infer B}${PluralSuffix}` ? B : K;
export type TranslationKey = StripPlural<MessageKey>;
export type Params = Record<string, string | number>;
export type Translate = (key: TranslationKey, params?: Params) => string;

export function parseLocale(value: unknown): Locale {
  return locales.includes(value as Locale) ? (value as Locale) : defaultLocale;
}

// Parameters that hold a semester position rather than a plain number.
const TERM_PARAMS = new Set(
  'term start end last current next finish from to horizon'.split(' '),
);
// Messages whose {max} is the maximum study period.
const PERIOD_KEYS = new Set([
  'plan.limit_note',
  'goals.error.GOAL_TERM',
  'error.TERM_OUT_OF_RANGE',
  'error.GOAL_TERM_RANGE',
  'error.CURRENT_BEYOND_MAX',
]);

function fill(
  message: string,
  params: Params,
  locale: Locale,
  key: string,
  shortTerms: number[],
): string {
  const text = message.replace(/\{(\w+)\}/g, (match, name: string) => {
    if (!(name in params)) return match;
    const value = params[name];
    if (typeof value !== 'number' || !shortTerms.length) return String(value);
    if (name === 'max_terms' || (name === 'max' && PERIOD_KEYS.has(key)))
      return String(semesterNumber(value, shortTerms));
    if (!TERM_PARAMS.has(name)) return String(value);
    const index = shortTerms.indexOf(value);
    return index < 0
      ? String(semesterNumber(value, shortTerms))
      : `${locale === 'id' ? 'pendek' : 'short'} ${index + 1}`;
  });
  // English puts the word first: "Semester short 1" reads "Short semester 1".
  return shortTerms.length && locale === 'en'
    ? text.replace(/\b(s)emester short (\d+)/gi, (_, s: string, n: string) =>
        s === 'S' ? `Short semester ${n}` : `short semester ${n}`,
      )
    : text;
}

// Returns null when no message exists for the key, so callers can fall back to the
// backend's English text instead of showing a raw key.
export function lookup(
  locale: Locale,
  key: string,
  params: Params = {},
  shortTerms: number[] = [],
): string | null {
  const dict = dictionaries[locale] as Record<string, string>;
  let messageKey = key;
  if (typeof params.count === 'number') {
    const rule = new Intl.PluralRules(locale).select(params.count);
    messageKey = `${key}.${rule === 'one' ? 'one' : 'other'}`;
  }
  const message = dict[messageKey] ?? dict[key];
  return message === undefined
    ? null
    : fill(message, params, locale, key, shortTerms);
}

export function translate(
  locale: Locale,
  key: TranslationKey,
  params: Params = {},
  shortTerms: number[] = [],
): string {
  return lookup(locale, key, params, shortTerms) ?? key;
}
// A switch rewrites the cookie; callers then invalidate load data so the server re-renders.
export function writeLocaleCookie(locale: Locale): void {
  const secure = location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${localeCookie}=${locale}; Path=/; SameSite=Strict; Max-Age=31536000${secure}`;
}
