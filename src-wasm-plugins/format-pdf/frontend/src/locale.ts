
export type ViewerLocale = 'ru' | 'en';

interface Messages {
  opening: string;
  openFailed: string;
}

const MESSAGES: Record<ViewerLocale, Messages> = {
  ru: {
    opening: 'Открытие книги…',
    openFailed: 'Не удалось отобразить книгу: ',
  },
  en: {
    opening: 'Opening the book…',
    openFailed: 'Could not display the book: ',
  },
};

let locale: ViewerLocale = 'ru';

export function normalizeViewerLocale(value: unknown): ViewerLocale {
  return value === 'en' ? 'en' : 'ru';
}

export function setViewerLocale(value: unknown): void {
  locale = normalizeViewerLocale(value);
}

export function viewerLocale(): ViewerLocale {
  return locale;
}

export function viewerText(key: keyof Messages): string {
  return MESSAGES[locale][key];
}
