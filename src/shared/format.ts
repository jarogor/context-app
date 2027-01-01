import { currentLocale, formatDateTimeFor, formatTimeFor, type Locale } from '@context/i18n';

export function formatDateTime(millis: number, locale: Locale = currentLocale()): string {
  return formatDateTimeFor(locale, millis);
}

export function formatTime(millis: number, locale: Locale = currentLocale()): string {
  return formatTimeFor(locale, millis);
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) {
    return '';
  }
  const units = ['Б', 'КБ', 'МБ', 'ГБ', 'ТБ'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const rounded = unit === 0 ? Math.round(value) : Math.round(value * 10) / 10;
  return `${rounded} ${units[unit]}`;
}
