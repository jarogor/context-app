
import type { BookContent } from './types';
import { FOOTNOTE_BACK_CLASS } from './footnote';
import { SEARCH_ACTIVE_CLASS, SEARCH_CLASS } from './search-mark';

export const CHAPTER_CLASS = 'context-chapter';
export const NOTE_CLASS = 'context-note';
export const FLASH_CLASS = 'context-note-flash';
export const SHAPE_FRAME_CLASS = 'context-shape-frame';
export const FOOTNOTE_FLASH_CLASS = 'context-footnote-flash';
export const NOTE_PREVIEW_CLASS = 'context-resize-preview';
export const SELECTION_LAYER_CLASS = 'context-selection-layer';
export const SELECTION_BAND_CLASS = 'context-selection-band';
export const ZOOM_ANCHOR_MARGIN = 18;

const BASE_STYLE = [
  'html{font-size:100%;position:relative;background:var(--rt-background);}',
  'body{margin:0 auto !important;width:100% !important;',
  'max-width:48rem !important;padding:1.5rem 2rem !important;box-sizing:border-box;}',
  'body{background:transparent;color:var(--rt-foreground);line-height:1.6;',
  'font-family:var(--rt-font);}',
  'img{max-width:100%;height:auto;}',
  'h1,h2,h3,h4,h5,h6{line-height:1.25;margin:1.4em 0 0.6em;font-weight:600;}',
  'h1{font-size:1.8em;}',
  'h2{font-size:1.5em;}',
  'h3{font-size:1.3em;}',
  'h4{font-size:1.15em;}',
  'h5,h6{font-size:1em;}',
  'p{margin:0.7em 0;text-align:justify;hyphens:auto;}',
  'h1+p,h2+p,h3+p,h4+p,h5+p,h6+p{text-indent:0;}',
  'blockquote{margin:1em 0 1em 1.5em;padding-left:1em;',
  'border-left:2px solid var(--rt-muted);color:var(--rt-muted);font-style:italic;}',
  'ul,ol{margin:0.8em 0;padding-left:1.6em;}',
  'li{margin:0.3em 0;}',
  'hr{border:0;border-top:1px solid var(--rt-muted);margin:1.6em 0;}',
  'table{border-collapse:collapse;margin:1em 0;max-width:100%;}',
  'td,th{padding:0.3em 0.6em;border:1px solid var(--rt-muted);}',
  'pre{white-space:pre-wrap;overflow-wrap:break-word;}',
  'code,kbd,pre{font-family:ui-monospace,monospace;font-size:0.92em;}',
  'sup,sub{line-height:0;}',
  'a{color:var(--rt-link);}',
  'small,figcaption{color:var(--rt-muted);font-size:0.9em;}',
  'figure{margin:1em 0;}',
  'body[data-tool="text"],body[data-tool="shape"]{cursor:crosshair;user-select:none;}',
  'body[data-tool="text"] *,body[data-tool="shape"] *{cursor:crosshair;}',
  'body[data-tool="text"] .context-note-card,body[data-tool="shape"] .context-note-card,',
  'body[data-tool="text"] mark.context-note,body[data-tool="shape"] mark.context-note,',
  'body[data-tool="text"] .context-note-shape path,body[data-tool="shape"] .context-note-shape path',
  '{cursor:pointer !important;}',
  `::selection{background:transparent;}`,
  `.${SELECTION_LAYER_CLASS}{position:absolute;left:0;top:0;pointer-events:none;z-index:-1;}`,
  `.${SELECTION_BAND_CLASS}{position:absolute;border-radius:0;}`,
  `.${NOTE_CLASS}{border-radius:2px;cursor:pointer;`,
  'box-decoration-break:clone;-webkit-box-decoration-break:clone;}',
  `.${NOTE_CLASS}[data-color="yellow"]{background:var(--note-mark-yellow-fill);color:var(--note-mark-yellow-ink);}`,
  `.${NOTE_CLASS}[data-color="green"]{background:var(--note-mark-green-fill);color:var(--note-mark-green-ink);}`,
  `.${NOTE_CLASS}[data-color="blue"]{background:var(--note-mark-blue-fill);color:var(--note-mark-blue-ink);}`,
  `.${NOTE_CLASS}[data-color="red"]{background:var(--note-mark-red-fill);color:var(--note-mark-red-ink);}`,
  `.${NOTE_CLASS}[data-color="purple"]{background:var(--note-mark-purple-fill);color:var(--note-mark-purple-ink);}`,
  `.${CHAPTER_CLASS}{position:relative;}`,
  '.context-note-card{position:absolute;max-width:220px;padding:6px 8px;border-radius:6px;',
  'font-size:13px;line-height:1.4;white-space:pre-wrap;cursor:pointer;z-index:2;}',
  '.context-note-card[data-color="yellow"]{background:var(--note-mark-yellow-fill);color:var(--note-mark-yellow-ink);}',
  '.context-note-card[data-color="green"]{background:var(--note-mark-green-fill);color:var(--note-mark-green-ink);}',
  '.context-note-card[data-color="blue"]{background:var(--note-mark-blue-fill);color:var(--note-mark-blue-ink);}',
  '.context-note-card[data-color="red"]{background:var(--note-mark-red-fill);color:var(--note-mark-red-ink);}',
  '.context-note-card[data-color="purple"]{background:var(--note-mark-purple-fill);color:var(--note-mark-purple-ink);}',
  '.context-note-shape{position:absolute;pointer-events:none;overflow:visible;',
  'mix-blend-mode:multiply;}',
  'html[data-reader-theme="dark"] .context-note-shape{mix-blend-mode:screen;}',
  '.context-note-shape rect,.context-note-shape ellipse{stroke:none;fill-opacity:0.5;',
  'vector-effect:non-scaling-stroke;pointer-events:none;}',
  '.context-note-shape line{fill:none;stroke-width:4;stroke-opacity:0.6;',
  'vector-effect:non-scaling-stroke;pointer-events:none;}',
  '.context-note-shape path{fill:transparent;stroke:transparent;stroke-width:16;',
  'vector-effect:non-scaling-stroke;pointer-events:all;cursor:pointer;}',
  '.context-note-preview{position:absolute;z-index:3;pointer-events:none;',
  'border:1px dashed #2563eb;box-sizing:border-box;}',
  '.context-note-preview::before{content:"";position:absolute;left:0;right:0;top:50%;',
  'height:1px;background:#2563eb;opacity:0.6;}',
  '.context-note-preview::after{content:"";position:absolute;top:0;bottom:0;left:50%;',
  'width:1px;background:#2563eb;opacity:0.6;}',
  '.context-note-shape[data-color="yellow"] rect,',
  '.context-note-shape[data-color="yellow"] ellipse{fill:var(--note-mark-yellow-fill);}',
  '.context-note-shape[data-color="yellow"] line{stroke:var(--note-mark-yellow-fill);}',
  '.context-note-shape[data-color="green"] rect,',
  '.context-note-shape[data-color="green"] ellipse{fill:var(--note-mark-green-fill);}',
  '.context-note-shape[data-color="green"] line{stroke:var(--note-mark-green-fill);}',
  '.context-note-shape[data-color="blue"] rect,',
  '.context-note-shape[data-color="blue"] ellipse{fill:var(--note-mark-blue-fill);}',
  '.context-note-shape[data-color="blue"] line{stroke:var(--note-mark-blue-fill);}',
  '.context-note-shape[data-color="red"] rect,',
  '.context-note-shape[data-color="red"] ellipse{fill:var(--note-mark-red-fill);}',
  '.context-note-shape[data-color="red"] line{stroke:var(--note-mark-red-fill);}',
  '.context-note-shape[data-color="purple"] rect,',
  '.context-note-shape[data-color="purple"] ellipse{fill:var(--note-mark-purple-fill);}',
  '.context-note-shape[data-color="purple"] line{stroke:var(--note-mark-purple-fill);}',
  `.${NOTE_CLASS}.${FLASH_CLASS}{opacity:0.15;}`,
  `.${NOTE_CLASS}.${SEARCH_ACTIVE_CLASS}{background:var(--rt-search-active);}`,
  `.${SEARCH_CLASS}{border-radius:2px;background:var(--rt-search);`,
  'color:inherit;box-decoration-break:clone;-webkit-box-decoration-break:clone;}',
  `.${SEARCH_CLASS}.${SEARCH_ACTIVE_CLASS}{background:var(--rt-search-active);}`,
  `.context-overlay.${FLASH_CLASS}{opacity:0.15;}`,
  `.context-overlay.${SHAPE_FRAME_CLASS}{mix-blend-mode:normal;`,
  'outline:2px dashed var(--rt-link,#1d4ed8);outline-offset:2px;',
  'border-radius:2px;pointer-events:none;}',
  `.${FOOTNOTE_FLASH_CLASS}{background:#f59e0b;border-radius:2px;}`,
  `.${FOOTNOTE_BACK_CLASS}{font-size:0.85em;margin-left:0.35em;text-decoration:none;`,
  'vertical-align:super;line-height:0;opacity:0.65;}',
  `.${FOOTNOTE_BACK_CLASS}:hover{opacity:1;}`,
  'body[data-editing="move"]{cursor:move;}',
  'body[data-editing="move"] .context-overlay{cursor:move;}',
  'body[data-editing="resize"],body[data-editing="resize"] *{cursor:ew-resize;}',
  '.context-note-handle{position:absolute;width:12px;height:12px;margin:-6px 0 0 -6px;',
  'border-radius:50%;background:#1d4ed8;border:2px solid #fff;',
  'box-shadow:0 1px 4px rgba(0,0,0,0.4);cursor:ew-resize;z-index:5;}',
  `.${NOTE_PREVIEW_CLASS}{position:absolute;pointer-events:none;opacity:0.45;z-index:1;}`,
].join('');

export function bookStyle(): string {
  return BASE_STYLE;
}

export function buildDocument(content: BookContent): string {
  const body = content.chapters
    .map(
      (chapter, index) =>
        `<section class="${CHAPTER_CLASS}" data-chapter="${index}">${chapter.html}</section>`,
    )
    .join('\n');
  return (
    '<!doctype html><html lang="ru"><head><meta charset="utf-8">' +
    `<style>${BASE_STYLE}</style></head><body>${body}</body></html>`
  );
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

export interface ReaderThemeMessage {
  id?: string;
  tokens?: ReaderThemeTokens;
  notes?: Record<string, string>;
  solid?: Record<string, string>;
  highlightPairs?: Record<string, { fill: string; ink: string }>;
  font?: string;
  fontId?: string;
}

const NOTE_COLORS = ['yellow', 'green', 'blue', 'red', 'purple'] as const;

export function applyReaderTheme(root: HTMLElement, message: ReaderThemeMessage): void {
  const tokens = message.tokens ?? {};
  const set = (name: string, value: string | number | undefined) => {
    if (value === undefined || value === null || value === '') {
      return;
    }
    root.style.setProperty(name, String(value));
  };
  set('--rt-background', tokens.background);
  set('--rt-foreground', tokens.text);
  set('--rt-muted', tokens.muted);
  set('--rt-link', tokens.link);
  set('--rt-selection', tokens.selection);
  set('--rt-selection-edge', tokens.selectionEdge);
  if (tokens.selectionEdgeWidth !== undefined && tokens.selectionEdgeWidth !== null) {
    set('--rt-selection-edge-width', `${tokens.selectionEdgeWidth}px`);
  }
  set('--rt-search', tokens.search);
  set('--rt-search-active', tokens.searchActive);
  set('--rt-font', message.font);
  if (message.fontId === 'serif' || message.fontId === 'sans') {
    root.dataset.readerFont = message.fontId;
  }
  const notes = message.notes ?? {};
  const solid = message.solid ?? {};
  const pairs = message.highlightPairs ?? {};
  for (const color of NOTE_COLORS) {
    set(`--note-${color}`, notes[color]);
    set(`--note-solid-${color}`, solid[color] ?? notes[color]);
    set(`--note-mark-${color}-fill`, pairs[color]?.fill);
    set(`--note-mark-${color}-ink`, pairs[color]?.ink);
  }
  if (message.id === 'dark' || message.id === 'light') {
    root.dataset.readerTheme = message.id;
  }
}

export function forceRepaint(root: HTMLElement): void {
  const doc = root.ownerDocument;
  const view = doc.defaultView;
  if (!view) {
    return;
  }
  view.requestAnimationFrame(() => {
    const scrolling = doc.scrollingElement ?? doc.documentElement;
    const top = scrolling.scrollTop;
    scrolling.scrollTop = top + 1;
    scrolling.scrollTop = top;
  });
}
