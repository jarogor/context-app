import type { PageColors, Rgb } from './types';

export const NOTE_COLOR_FALLBACKS: Record<string, string> = {
  yellow: '#f2cd52',
  green: '#82d991',
  blue: '#84adf0',
  red: '#ef817b',
  purple: '#bba0e8',
};

export const noteTones: Record<string, string> = { ...NOTE_COLOR_FALLBACKS };

export interface HighlightPair {
  fill: string;
  ink: string;
}

export const highlightPairs: Record<string, HighlightPair> = {};

export function parseTone(value: string): { r: number; g: number; b: number } | null {
  const hex = /^#([0-9a-f]{6})$/i.exec(value.trim());
  if (!hex) {
    return null;
  }
  const number = Number.parseInt(hex[1], 16);
  return { r: (number >> 16) & 255, g: (number >> 8) & 255, b: number & 255 };
}

export interface CssColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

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

export function highlightPair(color: string | undefined): HighlightPair {
  const key = color || 'yellow';
  return highlightPairs[key] || highlightPairs.yellow || { fill: '#f2cd52', ink: '#23180a' };
}

export function noteColor(color: string | undefined): string {
  return (color && noteTones[color]) || noteTones.yellow;
}

export interface ReaderThemeTokens {
  background?: string;
  text?: string;
  muted?: string;
  link?: string;
  selection?: string;
  selectionEdge?: string;
  selectionEdgeWidth?: number;
  search?: string;
  searchActive?: string;
}

export interface ReaderThemeInput {
  id?: string;
  tokens?: ReaderThemeTokens;
  notes?: Record<string, string>;
  highlightPairs?: Record<string, HighlightPair>;
  page?: { paper?: string; ink?: string };
}

export interface AppliedTheme {
  theme: 'light' | 'dark';
  paintKey: string;
  pageColors: PageColors;
}

export function applyReaderTheme(value: ReaderThemeInput | null | undefined): AppliedTheme {
  const theme: 'light' | 'dark' = value && value.id === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.readerTheme = theme;
  const tokens = (value && value.tokens) || {};
  const tones = (value && value.notes) || {};
  const rootStyle = document.documentElement.style;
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
  rootStyle.setProperty('--reader-search', tokens.search || 'rgba(242, 205, 82, 0.38)');
  rootStyle.setProperty(
    '--reader-search-active',
    tokens.searchActive || 'rgba(245, 158, 11, 0.85)',
  );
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

export function clampByte(value: number): number {
  if (value <= 0) {
    return 0;
  }
  if (value >= 255) {
    return 255;
  }
  return value;
}

export function recolorImageData(data: Uint8ClampedArray, colors: PageColors): void {
  const { paper, ink } = colors;
  const kr = (paper.r - ink.r) / 255 - 1;
  const kg = (paper.g - ink.g) / 255 - 1;
  const kb = (paper.b - ink.b) / 255 - 1;
  const rr = 1 + kr * 0.299;
  const rg = kr * 0.587;
  const rb = kr * 0.114;
  const gr = kg * 0.299;
  const gg = 1 + kg * 0.587;
  const gb = kg * 0.114;
  const br = kb * 0.299;
  const bg = kb * 0.587;
  const bb = 1 + kb * 0.114;
  const or = ink.r;
  const og = ink.g;
  const ob = ink.b;
  for (let offset = 0; offset < data.length; offset += 4) {
    const r = data[offset];
    const g = data[offset + 1];
    const b = data[offset + 2];
    const nr = or + rr * r + rg * g + rb * b;
    const ng = og + gr * r + gg * g + gb * b;
    const nb = ob + br * r + bg * g + bb * b;
    data[offset] = nr <= 0 ? 0 : nr >= 255 ? 255 : (nr + 0.5) | 0;
    data[offset + 1] = ng <= 0 ? 0 : ng >= 255 ? 255 : (ng + 0.5) | 0;
    data[offset + 2] = nb <= 0 ? 0 : nb >= 255 ? 255 : (nb + 0.5) | 0;
  }
}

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
    return;
  }
  recolorImageData(image.data, colors);
  context.putImageData(image, 0, 0);
}
