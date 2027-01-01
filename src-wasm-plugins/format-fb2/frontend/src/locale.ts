
const DICTIONARY: Record<string, Record<string, string>> = {
  ru: {
    opening: 'Открытие книги…',
    openFailed: 'Не удалось открыть книгу: ',
    footnoteBack: 'Вернуться к месту чтения',
  },
  en: {
    opening: 'Opening the book…',
    openFailed: 'Failed to open the book: ',
    footnoteBack: 'Back to the reading position',
  },
};

let locale = 'ru';

export function setViewerLocale(value: string): void {
  locale = value in DICTIONARY ? value : 'ru';
}

export function viewerText(key: string): string {
  return DICTIONARY[locale]?.[key] ?? DICTIONARY.ru[key] ?? key;
}
