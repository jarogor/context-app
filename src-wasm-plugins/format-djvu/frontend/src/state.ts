import type { PageColors } from './types';
import type { ViewerBinding } from './hotkeys';
import type { DjVuDocument, DjVuModule } from './engine';
import { createPageColors } from './theme';

export interface PageSize {
  width: number;
  height: number;
}

export interface RenderedEntry {
  canvas: HTMLCanvasElement;
  light: HTMLCanvasElement;
  dark: HTMLCanvasElement;
  base: () => HTMLCanvasElement;
  textLayer: HTMLDivElement;
  info: CanvasInfo;
  paint: string;
}

export interface CanvasInfo {
  x: number;
  y: number;
  width: number;
  height: number;
  ratio: number;
}

export interface ViewerState {
  module: DjVuModule | null;
  doc: DjVuDocument | null;
  bytes: Uint8Array | null;
  pageCount: number;
  zoom: number;
  initialZoom: number;
  notes: import('./types').ViewerNote[];
  tool: import('./types').ViewerTool;
  naturalSizes: (PageSize | undefined)[];
  defaultSize: PageSize;
  pages: Map<number, HTMLElement>;
  offsets: number[];
  totalHeight: number;
  windowStart: number;
  windowEnd: number;
  spacerTop: HTMLElement | null;
  spacerBottom: HTMLElement | null;
  rendered: Map<HTMLElement, RenderedEntry>;
  pending: Set<HTMLElement>;
  renderToken: number;
  readerTheme: 'light' | 'dark';
  paintKey: string;
  pageColors: PageColors;
  currentPage: number;
  windowScheduled: boolean;
  scrollScheduled: boolean;
  lastRatio: number;
  lastViewerWidth: number;
  lastViewerHeight: number;
  resizePending: boolean;
  bindings: ViewerBinding[];
}

export const state: ViewerState = {
  module: null,
  doc: null,
  bytes: null,
  pageCount: 0,
  zoom: 100,
  initialZoom: 100,
  notes: [],
  tool: { type: 'quote', shape: 'line', color: 'yellow' },
  naturalSizes: [],
  defaultSize: { width: 612, height: 792 },
  pages: new Map(),
  offsets: [0],
  totalHeight: 0,
  windowStart: 1,
  windowEnd: 0,
  spacerTop: null,
  spacerBottom: null,
  rendered: new Map(),
  pending: new Set(),
  renderToken: 0,
  readerTheme: 'light',
  paintKey: '',
  pageColors: createPageColors(null),
  currentPage: 1,
  windowScheduled: false,
  scrollScheduled: false,
  lastRatio: 1,
  lastViewerWidth: 0,
  lastViewerHeight: 0,
  resizePending: false,
  bindings: [],
};
