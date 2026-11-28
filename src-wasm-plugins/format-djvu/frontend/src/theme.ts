/** Тема области чтения: мягкие тона заметок и перекраска страницы.
 *
 * Приложение присылает тему сообщением `reader-theme`: сторону (светлая или
 * тёмная), токены области, мягкие тона заметок и цвета перекраски страницы.
 * Светлая сторона только раскладывает значения в CSS-переменные, тёмная ещё и
 * перекрашивает растр страницы — без повторного чтения файла.
 */
import type { PageColors, Rgb } from './types';

/** Мягкие тона заметок по умолчанию: светлая сторона темы области чтения. */
export const NOTE_COLOR_FALLBACKS: Record<string, string> = {
  yellow: '#f2cd52',
  green: '#82d991',
  blue: '#84adf0',
  red: '#ef817b',
  purple: '#bba0e8',
};

/** Действующие мягкие тона заметок по идентификаторам цвета. */
export const noteTones: Record<string, string> = { ...NOTE_COLOR_FALLBACKS };

/** Пара оформления подсветки цитаты: заливка и цвет её текста. */
export interface HighlightPair {
  /** Заливка подсветки. */
  fill: string;
  /** Цвет текста под подсветкой. */
  ink: string;
}

/** Действующие пары подсветки по цветам заметок. */
export const highlightPairs: Record<string, HighlightPair> = {};

/** Каналы цвета `#rrggbb`; `null` — неизвестный формат. */
export function parseTone(value: string): { r: number; g: number; b: number } | null {
  const hex = /^#([0-9a-f]{6})$/i.exec(value.trim());
  if (!hex) {
    return null;
  }
  const number = Number.parseInt(hex[1], 16);
  return { r: (number >> 16) & 255, g: (number >> 8) & 255, b: number & 255 };
}

/** Цвет CSS в каналах: `#rrggbb`, `rgb(...)` или `rgba(...)`. */
export interface CssColor {
  /** Красный канал, 0–255. */
  r: number;
  /** Зелёный канал, 0–255. */
  g: number;
  /** Синий канал, 0–255. */
  b: number;
  /** Непрозрачность, 0–1. */
  a: number;
}

/** Разбор цвета CSS.
 *
 * Заливка выделения приходит токеном темы в виде `rgba(...)`, а тонирование
 * бумаги работает с каналами: строку `fillStyle` там не применить.
 */
export function parseCssColor(value: string): CssColor | null {
  const text = value.trim();
  const hex = /^#([0-9a-f]{6})$/i.exec(text);
  if (hex) {
    const number = Number.parseInt(hex[1], 16);
    return { r: (number >> 16) & 255, g: (number >> 8) & 255, b: number & 255, a: 1 };
  }
  const parts = /^rgba?\(([^)]+)\)$/i.exec(text);
  if (!parts) {
    return null;
  }
  const channels = parts[1].split(/[\s,]+/).filter(Boolean).map(Number);
  if (channels.length < 3 || channels.slice(0, 3).some((channel) => !Number.isFinite(channel))) {
    return null;
  }
  const alpha = channels.length > 3 && Number.isFinite(channels[3]) ? channels[3] : 1;
  return {
    r: Math.max(0, Math.min(255, channels[0])),
    g: Math.max(0, Math.min(255, channels[1])),
    b: Math.max(0, Math.min(255, channels[2])),
    a: Math.max(0, Math.min(1, alpha)),
  };
}

/** Пара подсветки заметки; неизвестный цвет даёт жёлтый. */
export function highlightPair(color: string | undefined): HighlightPair {
  const key = color || 'yellow';
  return highlightPairs[key] || highlightPairs.yellow || { fill: '#f2cd52', ink: '#23180a' };
}

/** Цвет подсветки заметки; неизвестный идентификатор даёт жёлтый. */
export function noteColor(color: string | undefined): string {
  return (color && noteTones[color]) || noteTones.yellow;
}

/** Токены области чтения из сообщения приложения. */
export interface ReaderThemeTokens {
  /** Фон области чтения. */
  background?: string;
  /** Цвет текста книги. */
  text?: string;
  /** Вторичный цвет текста. */
  muted?: string;
  /** Цвет ссылок. */
  link?: string;
  /** Цвет заливки выделения. */
  selection?: string;
  /** Цвет вертикальных меток выделения. */
  selectionEdge?: string;
  /** Толщина меток выделения в пикселях. */
  selectionEdgeWidth?: number;
  /** Тон подсветки найденного поиском. */
  search?: string;
  /** Тон подсветки текущего вхождения поиска. */
  searchActive?: string;
}

/** Значение темы области чтения, присланное приложением. */
export interface ReaderThemeInput {
  /** Сторона темы. */
  id?: string;
  /** Токены области. */
  tokens?: ReaderThemeTokens;
  /** Мягкие тона заметок. */
  notes?: Record<string, string>;
  /** Пары подсветки цитат: заливка и цвет текста под ней. */
  highlightPairs?: Record<string, HighlightPair>;
  /** Цвета перекраски страницы. */
  page?: { paper?: string; ink?: string };
}

/** Результат применения темы: сторона и отпечаток раскраски страниц. */
export interface AppliedTheme {
  /** Сторона темы. */
  theme: 'light' | 'dark';
  /** Отпечаток раскраски страниц. */
  paintKey: string;
  /** Цвета перекраски страницы. */
  pageColors: PageColors;
}

/**
 * Применение темы области чтения, присланной приложением.
 *
 * На корень ставится атрибут стороны, значения раскладываются в CSS-переменные:
 * фон вокруг страниц берёт `--reader-background`, заметки — мягкие тона
 * `--note-*`. Тёмная сторона дополнительно перекрашивает растр страницы, поэтому
 * при её смене страницы перерисовываются без повторного чтения файла.
 */
export function applyReaderTheme(value: ReaderThemeInput | null | undefined): AppliedTheme {
  const theme: 'light' | 'dark' = value && value.id === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.readerTheme = theme;
  const tokens = (value && value.tokens) || {};
  const tones = (value && value.notes) || {};
  const rootStyle = document.documentElement.style;
  // Цвета перекраски страницы: бумага и текст задаются темой (палитрой), поэтому
  // страница не уходит в нейтральный чёрный, а сохраняет оттенок.
  const pageColors = createPageColors(value && value.page);
  const paintKey = theme + '|' + pageColors.paperCss + '|' + pageColors.inkCss;
  rootStyle.setProperty('--reader-background', tokens.background || '#ffffff');
  rootStyle.setProperty('--reader-foreground', tokens.text || '#1f2937');
  rootStyle.setProperty('--reader-muted-foreground', tokens.muted || '#6b7280');
  rootStyle.setProperty('--reader-link', tokens.link || '#2563eb');
  rootStyle.setProperty(
    '--reader-selection',
    tokens.selection || 'rgba(37, 99, 235, 0.35)',
  );
  rootStyle.setProperty(
    '--reader-selection-edge',
    tokens.selectionEdge || 'rgba(37, 99, 235, 0.9)',
  );
  rootStyle.setProperty(
    '--reader-selection-edge-width',
    String(tokens.selectionEdgeWidth || 2) + 'px',
  );
  // Тон найденного поиском приходит из темы: в светлой и тёмной стороне он
  // разный, поэтому цвет не задаётся в оформлении модуля.
  rootStyle.setProperty('--reader-search', tokens.search || 'rgba(242, 205, 82, 0.38)');
  rootStyle.setProperty(
    '--reader-search-active',
    tokens.searchActive || 'rgba(245, 158, 11, 0.85)',
  );
  // Фон неотрисованной страницы совпадает с перекрашенной бумагой, иначе при
  // перерисовке мелькал бы светлый прямоугольник.
  rootStyle.setProperty(
    '--page-background',
    theme === 'dark' ? pageColors.paperCss : '#ffffff',
  );
  const pairs = (value && value.highlightPairs) || {};
  for (const color of Object.keys(NOTE_COLOR_FALLBACKS)) {
    const tone = tones[color] || NOTE_COLOR_FALLBACKS[color];
    noteTones[color] = tone;
    const pair = pairs[color];
    if (pair && pair.fill && pair.ink) {
      highlightPairs[color] = pair;
    }
    highlightPairs[color] = highlightPairs[color] || { fill: tone, ink: '#23180a' };
    rootStyle.setProperty('--note-' + color, tone);
  }
  return { theme, paintKey, pageColors };
}


/** Разбор цвета вида `#rrggbb`; неподходящее значение даёт null. */
export function parseHexColor(value: unknown): Rgb | null {
  if (typeof value !== 'string') {
    return null;
  }
  const match = /^#?([0-9a-f]{6})$/i.exec(value.trim());
  if (!match) {
    return null;
  }
  const number = Number.parseInt(match[1], 16);
  return { r: (number >> 16) & 255, g: (number >> 8) & 255, b: number & 255 };
}

/** Сборка целей перекраски из присланного значения темы.
 *
 * Задаются темой; без них берётся нейтральная тёмная бумага, чтобы страница всё
 * равно не осталась белой.
 */
export function createPageColors(value: { paper?: string; ink?: string } | null | undefined): PageColors {
  const paper = parseHexColor(value && value.paper) || { r: 0x3f, g: 0x3b, b: 0x38 };
  const ink = parseHexColor(value && value.ink) || { r: 0xd5, g: 0xc4, b: 0xa1 };
  return {
    paper,
    ink,
    paperCss: `rgb(${paper.r}, ${paper.g}, ${paper.b})`,
    inkCss: `rgb(${ink.r}, ${ink.g}, ${ink.b})`,
  };
}

/** Ограничение значения канала диапазоном 0–255. */
export function clampByte(value: number): number {
  if (value <= 0) {
    return 0;
  }
  if (value >= 255) {
    return 255;
  }
  return value;
}

/**
 * Перекраска пикселей растра под тёмную тему.
 *
 * Тёмный текст страницы уходит в светлый цвет темы (`ink`), белая бумага — в
 * тёмный цвет темы (`paper`): цвет страницы следует палитре, а не нейтральному
 * чёрному. Каждый канал движется пропорционально своей яркости линейно между
 * точками «чёрный → ink» и «белый → paper», поэтому цветной оттенок содержимого
 * сохраняется (графика и иллюстрации темнеют, но остаются узнаваемыми).
 */
export function recolorImageData(data: Uint8ClampedArray, colors: PageColors): void {
  const { paper, ink } = colors;
  for (let offset = 0; offset < data.length; offset += 4) {
    const luminance =
      0.299 * data[offset] + 0.587 * data[offset + 1] + 0.114 * data[offset + 2];
    // Доли близости пикселя к чёрному (0) и к белому (255).
    const inkWeight = 1 - luminance / 255;
    const paperWeight = luminance / 255;
    // Оттенок пикселя: насколько каналы отличаются от его яркости.
    data[offset] = clampByte(
      ink.r * inkWeight + paper.r * paperWeight + (data[offset] - luminance),
    );
    data[offset + 1] = clampByte(
      ink.g * inkWeight + paper.g * paperWeight + (data[offset + 1] - luminance),
    );
    data[offset + 2] = clampByte(
      ink.b * inkWeight + paper.b * paperWeight + (data[offset + 2] - luminance),
    );
  }
}

/** Перекраска пикселей канваса под тему области чтения.
 *
 * Отдельно от `recolorCanvas`, чтобы обе стороны страницы можно было готовить
 * заранее: смена темы потом только выбирает готовый растр, а не перекрашивает
 * пиксели заново.
 */
export function recolorPixels(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  colors: PageColors,
): void {
  if (!width || !height) {
    return;
  }
  let image;
  try {
    image = context.getImageData(0, 0, width, height);
  } catch (error) {
    return;
  }
  recolorImageData(image.data, colors);
  context.putImageData(image, 0, 0);
}

/** Перекраска растра страницы под тему области чтения. */
export function recolorCanvas(canvas: HTMLCanvasElement, theme: 'light' | 'dark', colors: PageColors): void {
  if (theme !== 'dark') {
    return;
  }
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context || !canvas.width || !canvas.height) {
    return;
  }
  let image;
  try {
    image = context.getImageData(0, 0, canvas.width, canvas.height);
  } catch (error) {
    // Песочница может запретить чтение пикселей: тогда страница остаётся как
    // есть, но тема не ломает отрисовку.
    return;
  }
  recolorImageData(image.data, colors);
  context.putImageData(image, 0, 0);
}
