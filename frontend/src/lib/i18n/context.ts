import { getContext, setContext } from 'svelte';
import { translate, type Locale, type Translate } from './index.js';
import { createMessages, type Messages } from './messages.js';

const contextKey = Symbol('avenra-i18n');
type I18n = { locale: () => Locale; shortTerms: () => number[] };

// The getter keeps `t` reactive: it reads layout data each time it is called.
// `shortTerms` names semesters: the saved curriculum's, or the one being typed in the wizard.
export function provideI18n(
  locale: () => Locale,
  shortTerms: () => number[] = () => [],
): void {
  setContext<I18n>(contextKey, { locale, shortTerms });
}

export function useI18n(): {
  t: Translate;
  locale: () => Locale;
  shortTerms: () => number[];
  msg: Messages;
} {
  // The error page can render outside the layout, so fall back to English there.
  const { locale, shortTerms } = getContext<I18n | undefined>(contextKey) ?? {
    locale: () => 'en' as const,
    shortTerms: () => [],
  };
  return {
    t: (key, params) => translate(locale(), key, params, shortTerms()),
    locale,
    shortTerms,
    msg: createMessages(locale, shortTerms),
  };
}
