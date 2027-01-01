function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function formatRussianDateTime(date: Date): string {
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()} ${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

function formatEnglishDateTime(date: Date): string {
  const hours = date.getHours();
  const period = hours < 12 ? 'AM' : 'PM';
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${pad(date.getMonth() + 1)}/${pad(date.getDate())}/${date.getFullYear()} ${pad(
    hour12,
  )}:${pad(date.getMinutes())} ${period}`;
}

export function formatDateTimeFor(locale: 'ru' | 'en', millis: number): string {
  if (!millis) {
    return '';
  }
  const date = new Date(millis);
  return locale === 'en' ? formatEnglishDateTime(date) : formatRussianDateTime(date);
}

function formatRussianTime(date: Date): string {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function formatEnglishTime(date: Date): string {
  const hours = date.getHours();
  const period = hours < 12 ? 'AM' : 'PM';
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${pad(hour12)}:${pad(date.getMinutes())}:${pad(date.getSeconds())} ${period}`;
}

export function formatTimeFor(locale: 'ru' | 'en', millis: number): string {
  if (!millis) {
    return '';
  }
  const date = new Date(millis);
  return locale === 'en' ? formatEnglishTime(date) : formatRussianTime(date);
}
