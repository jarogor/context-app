/** Тема области чтения: оформление чтения книги, отдельное от интерфейса.
 *
 * Область чтения — изолированный документ в песочнице плагина формата и не
 * наследует CSS оболочки. Поэтому значения темы задаются здесь как данные, а не
 * CSS-токенами оболочки: хост передаёт их плагину сообщением.
 *
 * Тема области чтения переиспользует реестр палитр дизайн-системы и выбирает
 * сторону (светлую или тёмную) независимо от темы интерфейса. Модуль чист от
 * Svelte и DOM: только данные и нормализация.
 */

import { normalizePaletteId, type PaletteId } from './palettes';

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
  /** Базовый цвет выделения текста: синеватый, в тон палитре. */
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
 * Устанавливает атрибут `data-reader-theme` (по аналогии с `data-theme`
 * интерфейса). Значения набора выбираются правилами документа по этому атрибуту.
 */
export function applyReaderTheme(id: unknown, root: HTMLElement = document.documentElement): void {
  root.dataset.readerTheme = normalizeReaderThemeId(id);
}

/** Установка палитры области чтения на корень области содержимого.
 *
 * Документ книги хранит наборы всех палитр и выбирает нужный по атрибуту
 * `data-reader-palette`, поэтому смена палитры не пересобирает содержимое: позиция
 * чтения и разметка заметок сохраняются.
 */
export function applyReaderPalette(
  id: unknown,
  root: HTMLElement = document.documentElement,
): void {
  root.dataset.readerPalette = normalizePaletteId(id);
}

/** Токены области чтения для палитры и стороны. */
export function readerThemeTokens(palette: PaletteId, id: ReaderThemeId): ReaderThemeTokens {
  const base = id === 'dark' ? DARK_READER_TOKENS[palette] : LIGHT_READER_TOKENS[palette];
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
    ? { ...base, search: 'rgba(96, 140, 200, 0.4)', searchActive: 'rgba(125, 190, 255, 0.45)' }
    : { ...base, search: 'rgba(236, 196, 66, 0.55)', searchActive: 'rgba(236, 196, 66, 0.7)' };
}

/** Светлые тона заметок: насыщенные, но среднесветлые оттенки.
 *
 * Пастельные тона были слишком выбелены и читались «не собой»: зелёный уходил в
 * бирюзу, красный в розовый, фиолетовый в лаванду. Здесь каждый цвет задан в
 * своём оттенке с достаточной насыщенностью, но остаётся достаточно светлым,
 * чтобы тёмный текст книги читался поверх подсветки.
 */
const LIGHT_NOTE_TONES: ReaderNoteTones = {
  yellow: '#f9e2af',
  green: '#a6e3a1',
  blue: '#89b4fa',
  red: '#f38ba8',
  purple: '#cba6f7',
};

/** Тёмные тона заметок Catppuccin (Mocha): официальные цвета палитры
 * (yellow, green, blue, red, mauve) с прозрачностью. */
const CATPPUCCIN_DARK_NOTE_TONES: ReaderNoteTones = {
  yellow: 'rgba(249, 226, 175, 0.35)',
  green: 'rgba(166, 227, 161, 0.35)',
  blue: 'rgba(137, 180, 250, 0.4)',
  red: 'rgba(243, 139, 168, 0.38)',
  purple: 'rgba(203, 166, 247, 0.38)',
};

/** Тёмные тона заметок Rosé Pine (Main): официальные цвета палитры
 * (gold, foam, pine, love, iris) с прозрачностью. */
const ROSE_PINE_DARK_NOTE_TONES: ReaderNoteTones = {
  yellow: 'rgba(246, 193, 119, 0.38)',
  green: 'rgba(156, 207, 216, 0.38)',
  blue: 'rgba(62, 143, 176, 0.5)',
  red: 'rgba(235, 111, 146, 0.4)',
  purple: 'rgba(196, 167, 231, 0.42)',
};

/** Пара оформления подсветки цитаты: заливка и цвет её текста.
 *
 * Подсветка на странице обязана совпадать с меткой заметки в списке: тот же
 * цвет заливки и тот же цвет подписи. Синий потому плотный с белым текстом, а
 * жёлтый, зелёный, красный и фиолетовый светлые с тёмным — иначе выделение и
 * метка одного цвета читались бы по-разному.
 */
export interface ReaderNoteHighlight {
  /** Заливка подсветки. */
  fill: string;
  /** Цвет текста под подсветкой. */
  ink: string;
}

/** Пары подсветки по стороне темы: те же, что у меток заметок.
 *
 * Значения повторяют токены `--note-mark-<цвет>-*` из `tokens.css`: подсветка
 * рисуется в растре страницы и не может прочитать CSS-переменную оболочки,
 * поэтому пара передаётся плагину данными.
 */
export const NOTE_HIGHLIGHTS: Record<
  'light' | 'dark',
  Record<ReaderNoteColorId, ReaderNoteHighlight>
> = {
  light: {
    yellow: { fill: '#f9e2af', ink: '#1e1e2e' },
    green: { fill: '#a6e3a1', ink: '#1e1e2e' },
    blue: { fill: '#89b4fa', ink: '#1e1e2e' },
    red: { fill: '#f38ba8', ink: '#1e1e2e' },
    purple: { fill: '#cba6f7', ink: '#1e1e2e' },
  },
  dark: {
    yellow: { fill: '#f9e2af', ink: '#1e1e2e' },
    green: { fill: '#a6e3a1', ink: '#1e1e2e' },
    blue: { fill: '#89b4fa', ink: '#1e1e2e' },
    red: { fill: '#f38ba8', ink: '#1e1e2e' },
    purple: { fill: '#cba6f7', ink: '#1e1e2e' },
  },
};

/** Мягкие тона заметок для палитры и стороны темы области чтения. */
export function readerThemeNoteTones(palette: PaletteId, id: ReaderThemeId): ReaderNoteTones {
  if (id !== 'dark') {
    return LIGHT_NOTE_TONES;
  }
  if (palette === 'rose-pine') {
    return ROSE_PINE_DARK_NOTE_TONES;
  }
  return CATPPUCCIN_DARK_NOTE_TONES;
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

/** Цвета перекраски страницы книги в тёмной теме.
 *
 * PDF — изображение листа: чтобы он не оставался белым, растр перекрашивается
 * по яркости. Куда уходит белая бумага (`paper`) и чёрный текст (`ink`) задаёт
 * палитра: у «Льна» бумага тёплая, у «Инея» — холодная, поэтому и страница
 * сохраняет оттенок темы. Текст мягче чистого белого — так контраст ниже.
 */
export interface ReaderPageColors {
  /** Тёмная «бумага»: куда уходит белый фон страницы. */
  paper: string;
  /** Светлый «текст»: куда уходит чёрный текст страницы. */
  ink: string;
}

/** Тёмная бумага и мягкий текст Catppuccin (Mocha) для страницы в тёмной теме. */
const CATPPUCCIN_DARK_PAGE: ReaderPageColors = {
  paper: '#181825',
  ink: '#cdd6f4',
};

/** Тёмная бумага и мягкий текст Rosé Pine (Main) для страницы в тёмной теме. */
const ROSE_PINE_DARK_PAGE: ReaderPageColors = {
  paper: '#1f1d2e',
  ink: '#e0def4',
};

/** Цвета перекраски страницы по палитре (для тёмной стороны темы). */
export function readerPageColors(palette: PaletteId): ReaderPageColors {
  if (palette === 'rose-pine') {
    return ROSE_PINE_DARK_PAGE;
  }
  return CATPPUCCIN_DARK_PAGE;
}

/** Токены области чтения без тонов поиска: основа по палитре и стороне. */
type ReaderBaseTokens = Omit<ReaderThemeTokens, 'search' | 'searchActive'>;

/** Светлые токены области чтения по палитрам. */
const LIGHT_READER_TOKENS: Record<PaletteId, ReaderBaseTokens> = {
  catppuccin: {
    background: '#eff1f5',
    text: '#4c4f69',
    muted: '#5c5f77',
    link: '#8839ef',
    selection: 'rgba(136, 57, 239, 0.24)',
    selectionEdge: 'rgba(136, 57, 239, 0.9)',
    selectionEdgeWidth: 1,
  },
  'rose-pine': {
    background: '#fffaf3',
    text: '#464261',
    muted: '#797593',
    link: '#286983',
    selection: 'rgba(40, 105, 131, 0.25)',
    selectionEdge: 'rgba(40, 105, 131, 0.9)',
    selectionEdgeWidth: 1,
  },
};

/** Тёмные токены области чтения по палитрам. */
const DARK_READER_TOKENS: Record<PaletteId, ReaderBaseTokens> = {
  catppuccin: {
    background: '#1e1e2e',
    text: '#cdd6f4',
    muted: '#a6adc8',
    link: '#cba6f7',
    selection: 'rgba(203, 166, 247, 0.32)',
    selectionEdge: 'rgba(203, 166, 247, 0.9)',
    selectionEdgeWidth: 1,
  },
  'rose-pine': {
    background: '#191724',
    text: '#e0def4',
    muted: '#908caa',
    link: '#c4a7e7',
    selection: 'rgba(196, 167, 231, 0.32)',
    selectionEdge: 'rgba(196, 167, 231, 0.9)',
    selectionEdgeWidth: 1,
  },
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
