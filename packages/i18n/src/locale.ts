export type Locale = 'ru' | 'en';

export const DEFAULT_LOCALE: Locale = 'ru';

export const LOCALES: readonly Locale[] = ['ru', 'en'];

export function isLocale(value: unknown): value is Locale {
  return LOCALES.includes(value as Locale);
}

export function normalizeLocale(value: unknown): Locale {
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

export function localeTag(locale: Locale = DEFAULT_LOCALE): string {
  return locale === 'en' ? 'en-US' : 'ru-RU';
}

export function applyLocale(locale: Locale, root: HTMLElement = document.documentElement): void {
  root.lang = locale;
  root.dataset.locale = locale;
}
