import { DEFAULT_LOCALE, normalizeLocale, type Locale } from './locale';

let locale = $state<Locale>(DEFAULT_LOCALE);

export function currentLocale(): Locale {
  return locale;
}

export function setLocale(next: unknown): void {
  locale = normalizeLocale(next);
}
