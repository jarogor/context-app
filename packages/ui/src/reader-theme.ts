export type ReaderThemeId = 'light' | 'dark';

export const DEFAULT_READER_THEME: ReaderThemeId = 'light';

export const READER_THEMES = ['light', 'dark'] as const;

export type ReaderFontId = 'serif' | 'sans';

export const DEFAULT_READER_FONT: ReaderFontId = 'serif';

export const READER_FONTS = ['serif', 'sans'] as const;

export const READER_FONT_FAMILIES: Record<ReaderFontId, string> = {
  serif: "Georgia, 'Times New Roman', 'PT Serif', serif",
  sans: "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
};

export interface ReaderThemeTokens {
  background: string;
  text: string;
  muted: string;
  link: string;
  selection: string;
  selectionEdge: string;
  selectionEdgeWidth: number;
  search: string;
  searchActive: string;
}

export const READER_NOTE_COLOR_IDS = ['yellow', 'green', 'blue', 'red', 'purple'] as const;

export type ReaderNoteColorId = (typeof READER_NOTE_COLOR_IDS)[number];

export type ReaderNoteTones = Record<ReaderNoteColorId, string>;

export function isReaderThemeId(value: unknown): value is ReaderThemeId {
  return value === 'light' || value === 'dark';
}

export function normalizeReaderThemeId(value: unknown): ReaderThemeId {
  return isReaderThemeId(value) ? value : DEFAULT_READER_THEME;
}

export function applyReaderTheme(id: unknown, root: HTMLElement = document.documentElement): void {
  root.dataset.readerTheme = normalizeReaderThemeId(id);
}

export function readerThemeTokens(id: ReaderThemeId): ReaderThemeTokens {
  const base = id === 'dark' ? DARK_READER_TOKENS : LIGHT_READER_TOKENS;
  return id === 'dark'
    ? { ...base, search: 'rgba(240, 240, 240, 0.32)', searchActive: 'rgba(240, 240, 240, 0.48)' }
    : { ...base, search: 'rgba(23, 23, 23, 0.14)', searchActive: 'rgba(23, 23, 23, 0.24)' };
}

const LIGHT_NOTE_TONES: ReaderNoteTones = {
  yellow: '#f2cd52',
  green: '#82d991',
  blue: '#84adf0',
  red: '#ef817b',
  purple: '#bba0e8',
};

const DARK_NOTE_TONES: ReaderNoteTones = {
  yellow: 'rgba(242, 205, 82, 0.4)',
  green: 'rgba(130, 217, 145, 0.45)',
  blue: 'rgba(132, 173, 240, 0.5)',
  red: 'rgba(239, 129, 123, 0.4)',
  purple: 'rgba(187, 160, 232, 0.45)',
};

export interface ReaderNoteHighlight {
  fill: string;
  ink: string;
}

export const NOTE_HIGHLIGHTS: Record<
  'light' | 'dark',
  Record<ReaderNoteColorId, ReaderNoteHighlight>
> = {
  light: {
    yellow: { fill: '#f2cd52', ink: '#23180a' },
    green: { fill: '#82d991', ink: '#23180a' },
    blue: { fill: '#106dc5', ink: '#f7f3ec' },
    red: { fill: '#ef817b', ink: '#23180a' },
    purple: { fill: '#bba0e8', ink: '#23180a' },
  },
  dark: {
    yellow: { fill: '#f2cd52', ink: '#23180a' },
    green: { fill: '#3b7d01', ink: '#f7f3ec' },
    blue: { fill: '#106dc5', ink: '#f7f3ec' },
    red: { fill: '#be351a', ink: '#f7f3ec' },
    purple: { fill: '#744cd4', ink: '#f7f3ec' },
  },
};

export function readerThemeNoteTones(id: ReaderThemeId): ReaderNoteTones {
  return id === 'dark' ? DARK_NOTE_TONES : LIGHT_NOTE_TONES;
}

interface ColorChannels {
  red: number;
  green: number;
  blue: number;
  alpha: number;
}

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

export function solidNoteTones(tones: ReaderNoteTones, background: string): ReaderNoteTones {
  const solid = {} as ReaderNoteTones;
  for (const color of READER_NOTE_COLOR_IDS) {
    solid[color] = blendNoteToneOverBackground(tones[color], background);
  }
  return solid;
}

export interface ReaderPageColors {
  paper: string;
  ink: string;
}

const DARK_PAGE: ReaderPageColors = {
  paper: '#171718',
  ink: '#f0f0f0',
};

export function readerPageColors(): ReaderPageColors {
  return DARK_PAGE;
}

type ReaderBaseTokens = Omit<ReaderThemeTokens, 'search' | 'searchActive'>;

const LIGHT_READER_TOKENS: ReaderBaseTokens = {
  background: '#ffffff',
  text: '#161616',
  muted: '#666666',
  link: '#161616',
  selection: 'rgba(23, 23, 23, 0.18)',
  selectionEdge: 'rgba(23, 23, 23, 0.85)',
  selectionEdgeWidth: 1,
};

const DARK_READER_TOKENS: ReaderBaseTokens = {
  background: '#171718',
  text: '#f0f0f0',
  muted: '#a3a3a3',
  link: '#f0f0f0',
  selection: 'rgba(240, 240, 240, 0.22)',
  selectionEdge: 'rgba(240, 240, 240, 0.9)',
  selectionEdgeWidth: 1,
};

export function isReaderFontId(value: unknown): value is ReaderFontId {
  return value === 'serif' || value === 'sans';
}

export function normalizeReaderFontId(value: unknown): ReaderFontId {
  return isReaderFontId(value) ? value : DEFAULT_READER_FONT;
}

export function readerFontFamily(id: unknown): string {
  return READER_FONT_FAMILIES[normalizeReaderFontId(id)];
}

export function applyReaderFont(id: unknown, root: HTMLElement = document.documentElement): void {
  root.dataset.readerFont = normalizeReaderFontId(id);
}
