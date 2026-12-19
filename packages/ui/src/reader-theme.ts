/** Тема области чтения: оформление чтения книги, отдельное от интерфейса.
 *
 * Область чтения — изолированный документ в песочнице плагина формата и не
 * наследует CSS оболочки. Поэтому значения темы задаются здесь как данные, а не
 * CSS-токенами оболочки: хост передаёт их плагину сообщением.
 *
 * Цвета взяты из установленной темы Skeleton `hamlindigo`: светлая и тёмная
 * сторона — соответствующие ступени её палитры. Сторона выбирается независимо
 * от темы интерфейса. Модуль чист от Svelte и DOM: только данные и нормализация.
 */

/** Сторона темы области чтения. */
export type ReaderThemeId = 'light' | 'dark';

/** Значение темы области чтения по умолчанию — светлая. */
export const DEFAULT_READER_THEME: ReaderThemeId = 'light';

/** Все допустимые значения темы области чтения. */
export const READER_THEMES = ['light', 'dark'] as const;

/** Гарнитура книги: с засечками или без. */
export type ReaderFontId = 'serif' | 'sans';

/** Гарнитура книги по умолчанию — с засечками: так набирают художественную прозу. */
export const DEFAULT_READER_FONT: ReaderFontId = 'serif';

/** Все допустимые значения гарнитуры книги. */
export const READER_FONTS = ['serif', 'sans'] as const;

/** Семейство шрифта книги для каждой гарнитуры.
 *
 * Шрифты только системные: приложение не поставляет своих, поэтому книга
 * выглядит одинаково предсказуемо и грузится без задержки.
 */
export const READER_FONT_FAMILIES: Record<ReaderFontId, string> = {
  serif: "Georgia, 'Times New Roman', 'PT Serif', serif",
  sans: "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
};

/** Токены оформления области чтения. */
export interface ReaderThemeTokens {
  /** Фон области чтения. */
  background: string;
  /** Цвет текста книги. */
  text: string;
  /** Цвет вторичного текста. */
  muted: string;
  /** Цвет ссылок. */
  link: string;
  /** Базовый цвет выделения текста. */
  selection: string;
  /** Цвет вертикальных меток по краям активного выделения. */
  selectionEdge: string;
  /** Толщина вертикальных меток выделения, в пикселях. */
  selectionEdgeWidth: number;
  /** Тон подсветки найденного поиском. */
  search: string;
  /** Тон подсветки вхождения, к которому ведёт переход. */
  searchActive: string;
}

/** Идентификаторы цветов заметок, общие для всех областей. */
export const READER_NOTE_COLOR_IDS = ['yellow', 'green', 'blue', 'red', 'purple'] as const;

/** Идентификатор цвета заметки. */
export type ReaderNoteColorId = (typeof READER_NOTE_COLOR_IDS)[number];

/** Мягкие тона заметок: подсветка цитаты, заливка фигуры, фон карточки, метка. */
export type ReaderNoteTones = Record<ReaderNoteColorId, string>;

/** Проверка, что значение — известная тема области чтения. */
export function isReaderThemeId(value: unknown): value is ReaderThemeId {
  return value === 'light' || value === 'dark';
}

/** Приведение произвольного значения к теме области чтения.
 *
 * Неизвестное или отсутствующее значение трактуется как светлая тема, чтобы
 * некорректные данные не оставляли область чтения без оформления.
 */
export function normalizeReaderThemeId(value: unknown): ReaderThemeId {
  return isReaderThemeId(value) ? value : DEFAULT_READER_THEME;
}

/** Установка темы области чтения на корень области содержимого.
 *
 * Устанавливает атрибут `data-reader-theme` (по аналогии с `data-mode`
 * интерфейса). Значения набора выбираются правилами документа по этому атрибуту.
 */
export function applyReaderTheme(id: unknown, root: HTMLElement = document.documentElement): void {
  root.dataset.readerTheme = normalizeReaderThemeId(id);
}

/** Токены области чтения для стороны. */
export function readerThemeTokens(id: ReaderThemeId): ReaderThemeTokens {
  const base = id === 'dark' ? DARK_READER_TOKENS : LIGHT_READER_TOKENS;
  // Тон найденного поиском — не цвет заметки. В светлой теме это жёлтый:
  // на бумаге он читается как «найдено» и не спорит с тёмным текстом. В тёмной
  // теме жёлтый совпадал по светлоте с цветом текста и сливался с ним; там
  // подсветка синяя — другой оттенок, поэтому найденное видно, а буквы
  // остаются различимыми.
  //
  // Заливка полупрозрачная и ложится под буквы: размечается только то место,
  // куда читатель перешёл из списка, и плотный цвет поверх текста делал бы
  // строку нечитаемой — выделение должно показывать место, а не закрывать его.
  return id === 'dark'
    ? { ...base, search: 'rgba(97, 151, 163, 0.45)', searchActive: 'rgba(150, 186, 193, 0.55)' }
    : { ...base, search: 'rgba(217, 169, 67, 0.55)', searchActive: 'rgba(217, 169, 67, 0.7)' };
}

/** Светлые тона заметок: ступени 200 установленной темы. */
const LIGHT_NOTE_TONES: ReaderNoteTones = {
  yellow: '#e9d2a0',
  green: '#9fccc0',
  blue: '#b1ccd2',
  red: '#d6b5be',
  purple: '#d1dcf8',
};

/** Тёмные тона заметок: ступени 300 установленной темы с прозрачностью. */
const DARK_NOTE_TONES: ReaderNoteTones = {
  yellow: 'rgba(230, 196, 122, 0.35)',
  green: 'rgba(132, 184, 169, 0.35)',
  blue: 'rgba(150, 186, 193, 0.38)',
  red: 'rgba(199, 151, 166, 0.38)',
  purple: 'rgba(196, 210, 244, 0.38)',
};

/** Пара оформления подсветки цитаты: заливка и цвет её текста.
 *
 * Подсветка на странице обязана совпадать с меткой заметки в списке: тот же
 * цвет заливки и тот же цвет подписи.
 */
export interface ReaderNoteHighlight {
  /** Заливка подсветки. */
  fill: string;
  /** Цвет текста под подсветкой. */
  ink: string;
}

/** Пары подсветки по стороне темы: те же, что у меток заметок. */
export const NOTE_HIGHLIGHTS: Record<
  'light' | 'dark',
  Record<ReaderNoteColorId, ReaderNoteHighlight>
> = {
  light: {
    yellow: { fill: '#d9a943', ink: '#000000' },
    green: { fill: '#4c937d', ink: '#000000' },
    blue: { fill: '#6197a3', ink: '#000000' },
    red: { fill: '#a36075', ink: '#ffffff' },
    purple: { fill: '#a7bef3', ink: '#000000' },
  },
  dark: {
    yellow: { fill: '#d9a943', ink: '#000000' },
    green: { fill: '#4c937d', ink: '#000000' },
    blue: { fill: '#6197a3', ink: '#000000' },
    red: { fill: '#a36075', ink: '#ffffff' },
    purple: { fill: '#a7bef3', ink: '#000000' },
  },
};

/** Мягкие тона заметок для стороны темы области чтения. */
export function readerThemeNoteTones(id: ReaderThemeId): ReaderNoteTones {
  return id === 'dark' ? DARK_NOTE_TONES : LIGHT_NOTE_TONES;
}

/** Каналы цвета: компоненты 0..255 и прозрачность 0..1. */
interface ColorChannels {
  /** Красный канал. */
  red: number;
  /** Зелёный канал. */
  green: number;
  /** Синий канал. */
  blue: number;
  /** Прозрачность. */
  alpha: number;
}

/** Разбор цвета `#rrggbb` или `rgb()/rgba()` в каналы; `null` — неизвестный формат. */
function parseColorChannels(value: string): ColorChannels | null {
  const trimmed = value.trim();
  const hex = trimmed.match(/^#([0-9a-f]{6})$/i);
  if (hex) {
    const number = Number.parseInt(hex[1], 16);
    return {
      red: (number >> 16) & 255,
      green: (number >> 8) & 255,
      blue: number & 255,
      alpha: 1,
    };
  }
  const rgb = trimmed.match(
    /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i,
  );
  if (!rgb) {
    return null;
  }
  return {
    red: Number(rgb[1]),
    green: Number(rgb[2]),
    blue: Number(rgb[3]),
    alpha: rgb[4] ? Number(rgb[4]) : 1,
  };
}

/** Непрозрачный эквивалент тона поверх фона.
 *
 * Полупрозрачный тон, положенный на сплошной фон области чтения, даёт тот же
 * видимый цвет, что и смешение вручную. Для подсветки заметки в EPUB это
 * важно: её фон рисуется перенесёнными кусками, которые при дробном масштабе
 * перекрываются, а наложение полупрозрачных слоёв складывало бы альфу и давало
 * тёмную полосу на стыке. Непрозрачный цвет такой шов не показывает.
 */
export function blendNoteToneOverBackground(tone: string, background: string): string {
  const foreground = parseColorChannels(tone);
  const backdrop = parseColorChannels(background);
  if (!foreground || !backdrop) {
    return tone;
  }
  const mix = (back: number, front: number): number =>
    Math.round(foreground.alpha * front + (1 - foreground.alpha) * back);
  return `rgb(${mix(backdrop.red, foreground.red)}, ${mix(backdrop.green, foreground.green)}, ${mix(backdrop.blue, foreground.blue)})`;
}

/** Непрозрачные тона заметок для сплошного фона области чтения.
 *
 * Используются только подсветкой цитаты в EPUB (см. `blendNoteToneOverBackground`);
 * карточки, фигуры и PDF сохраняют исходные полупрозрачные тона.
 */
export function solidNoteTones(tones: ReaderNoteTones, background: string): ReaderNoteTones {
  const solid = {} as ReaderNoteTones;
  for (const color of READER_NOTE_COLOR_IDS) {
    solid[color] = blendNoteToneOverBackground(tones[color], background);
  }
  return solid;
}

/** Цвета перекраски страницы книги в тёмной теме. */
export interface ReaderPageColors {
  /** Тёмная «бумага»: куда уходит белый фон страницы. */
  paper: string;
  /** Светлый «текст»: куда уходит чёрный текст страницы. */
  ink: string;
}

/** Тёмная бумага и светлый текст установленной темы для страницы в тёмной теме. */
const DARK_PAGE: ReaderPageColors = {
  paper: '#313a50',
  ink: '#e8eaf1',
};

/** Цвета перекраски страницы для тёмной стороны темы. */
export function readerPageColors(): ReaderPageColors {
  return DARK_PAGE;
}

/** Токены области чтения без тонов поиска: основа стороны. */
type ReaderBaseTokens = Omit<ReaderThemeTokens, 'search' | 'searchActive'>;

/** Светлые токены области чтения. */
const LIGHT_READER_TOKENS: ReaderBaseTokens = {
  background: '#e8eaf1',
  text: '#293247',
  muted: '#49597c',
  link: '#5c6987',
  selection: 'rgba(163, 142, 94, 0.28)',
  selectionEdge: 'rgba(163, 142, 94, 0.9)',
  selectionEdgeWidth: 1,
};

/** Тёмные токены области чтения. */
const DARK_READER_TOKENS: ReaderBaseTokens = {
  background: '#313a50',
  text: '#e8eaf1',
  muted: '#c0c8dc',
  link: '#a7bef3',
  selection: 'rgba(167, 190, 243, 0.32)',
  selectionEdge: 'rgba(167, 190, 243, 0.9)',
  selectionEdgeWidth: 1,
};

/** Проверка, что значение — известная гарнитура книги. */
export function isReaderFontId(value: unknown): value is ReaderFontId {
  return value === 'serif' || value === 'sans';
}

/** Приведение произвольного значения к гарнитуре книги.
 *
 * Неизвестное или отсутствующее значение трактуется как шрифт с засечками:
 * некорректные данные не должны оставлять книгу без выбранного шрифта.
 */
export function normalizeReaderFontId(value: unknown): ReaderFontId {
  return isReaderFontId(value) ? value : DEFAULT_READER_FONT;
}

/** Семейство шрифта книги по гарнитуре. */
export function readerFontFamily(id: unknown): string {
  return READER_FONT_FAMILIES[normalizeReaderFontId(id)];
}

/** Установка гарнитуры книги на корень области содержимого.
 *
 * Ставит атрибут `data-reader-font` (по аналогии с `data-reader-theme`).
 * Документ книги выбирает семейство правилом по этому атрибуту, поэтому смена
 * шрифта не пересобирает содержимое: позиция чтения и заметки сохраняются.
 */
export function applyReaderFont(id: unknown, root: HTMLElement = document.documentElement): void {
  root.dataset.readerFont = normalizeReaderFontId(id);
}
