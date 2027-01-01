import type { PageColors } from './types';
import type { ViewerBinding } from './hotkeys';
import type { PdfDocument } from './engine';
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
  doc: PdfDocument | null;
  docTask: { destroy(): Promise<void> } | null;
  pageCount: number;
  zoom: number;
  initialZoom: number;
  notes: import('./types').ViewerNote[];
  tool: import('./types').ViewerTool;
  naturalSizes: PageSize[];
  rendered: Map<HTMLElement, RenderedEntry>;
  pending: Set<HTMLElement>;
  renderEpoch: number;
  readerTheme: 'light' | 'dark';
  paintKey: string;
  pageColors: PageColors;
  currentPage: number;
  windowScheduled: boolean;
  observer: IntersectionObserver | null;
  scrollScheduled: boolean;
  lastRatio: number;
  lastViewerWidth: number;
  lastViewerHeight: number;
  resizePending: boolean;
  bindings: ViewerBinding[];
}

export const state: ViewerState = {
  doc: null,
  docTask: null,
  pageCount: 0,
  zoom: 100,
  initialZoom: 100,
  notes: [],
  tool: { type: 'quote', shape: 'line', color: 'yellow' },
  naturalSizes: [],
  rendered: new Map(),
  pending: new Set(),
  renderEpoch: 0,
  readerTheme: 'light',
  paintKey: '',
  pageColors: createPageColors(null),
  currentPage: 1,
  windowScheduled: false,
  observer: null,
  scrollScheduled: false,
  lastRatio: 1,
  lastViewerWidth: 0,
  lastViewerHeight: 0,
  resizePending: false,
  bindings: [],
};
