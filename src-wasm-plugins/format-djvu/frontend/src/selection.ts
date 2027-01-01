import { fillBands, type SelectionStyle } from '@context/selection';
import { SELECTION_LAYER_CLASS, elementOf, overlayOf, TEXT_LAYER_CLASS } from './dom';
import { tileByLine } from './lines';
import { clearSelectionBands, drawNotes, setSelectionBands } from './notes';
import { state } from './state';
import { selectionInProgress } from './text-selection';
import type { Rect } from './types';

export function fractionRect(bounds: DOMRect, pageBounds: DOMRect): Rect {
  return {
    x: (bounds.left - pageBounds.left) / pageBounds.width,
    y: (bounds.top - pageBounds.top) / pageBounds.height,
    width: bounds.width / pageBounds.width,
    height: bounds.height / pageBounds.height,
  };
}

export function selectionRects(range: Range, pageBounds: DOMRect): Rect[] {
  const rects: Rect[] = [];
  for (const bounds of spanRects(range)) {
    if (bounds.width <= 0 || bounds.height <= 0) {
      continue;
    }
    rects.push(fractionRect(bounds, pageBounds));
  }
  return rects;
}

function spanRects(range: Range): DOMRect[] {
  const out: DOMRect[] = [];
  const collect = (node: Node): void => {
    const element = node.nodeType === Node.ELEMENT_NODE
      ? (node as Element)
      : node.parentElement;
    const span = element ? element.closest<HTMLElement>('.textLayer span') : null;
    if (!span || !span.firstChild) {
      out.push(...Array.from(range.getClientRects()));
      return;
    }
    const own = span.getBoundingClientRect();
    const text = span.firstChild as Text;
    const length = text.data.replace(/\s+$/, '').length;
    if (!(length > 0) || !(own.width > 0)) {
      return;
    }
    let from = 0;
    let to = length;
    const startInside = range.startContainer === text;
    const endInside = range.endContainer === text;
    if (startInside) {
      from = Math.max(0, Math.min(length, range.startOffset));
    }
    if (endInside) {
      to = Math.max(0, Math.min(length, range.endOffset));
    }
    if (!startInside && !endInside) {
      from = 0;
      to = length;
    }
    if (to <= from) {
      return;
    }
    const left = own.left + (own.width * from) / length;
    const right = own.left + (own.width * to) / length;
    out.push(new DOMRect(left, own.top, Math.max(0, right - left), own.height));
  };
  const walker = document.createTreeWalker(
    range.commonAncestorContainer,
    NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
  );
  const nodes: Node[] = [];
  let current: Node | null = walker.currentNode;
  while (current) {
    if (range.intersectsNode(current)) {
      nodes.push(current);
    }
    current = walker.nextNode();
  }
  for (const node of nodes) {
    collect(node);
  }
  if (out.length === 0) {
    out.push(...Array.from(range.getClientRects()));
  }
  return out;
}

interface SelectionTarget {
  pageEl: HTMLElement;
  overlay: Element;
  range: Range;
  first: DOMRect | undefined;
}

export function selectionTarget(selection: Selection | null): SelectionTarget | null {
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
    return null;
  }
  const range = selection.getRangeAt(0);
  const startLayer = elementOf(range.startContainer)?.closest(`.${TEXT_LAYER_CLASS}`);
  const endLayer = elementOf(range.endContainer)?.closest(`.${TEXT_LAYER_CLASS}`);
  if (!startLayer || startLayer !== endLayer) {
    return null;
  }
  const pageEl = startLayer.closest('.page') as HTMLElement | null;
  const overlay = pageEl ? overlayOf(pageEl) : null;
  if (!pageEl || !overlay) {
    return null;
  }
  return { pageEl, overlay, range, first: range.getClientRects()[0] };
}

function pagePitch(pageEl: HTMLElement): number {
  const layer = pageEl.querySelector<HTMLElement>(`.${TEXT_LAYER_CLASS}`);
  const value = layer ? Number.parseFloat(layer.dataset.linePitch ?? '') : Number.NaN;
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function clearBands(): void {
  for (const change of clearSelectionBands()) {
    drawNotes(change.pageEl, state.notes, change.region);
  }
}

function clearLayers(): void {
  for (const stale of document.querySelectorAll(`.${SELECTION_LAYER_CLASS}`)) {
    stale.remove();
  }
}

function layerOf(target: SelectionTarget): HTMLElement {
  const existing = target.pageEl.querySelector(`.${SELECTION_LAYER_CLASS}`);
  if (existing instanceof HTMLElement) {
    return existing;
  }
  const layer = document.createElement('div');
  layer.className = SELECTION_LAYER_CLASS;
  target.pageEl.insertBefore(layer, target.overlay);
  return layer;
}

export function renderSelection(): void {
  const target = selectionTarget(window.getSelection());
  if (!target) {
    if (selectionInProgress()) {
      return;
    }
    clearLayers();
    clearBands();
    return;
  }
  const pageBounds = target.pageEl.getBoundingClientRect();
  const rects = selectionRects(target.range, pageBounds);
  const pitchFraction = pageBounds.height > 0 ? pagePitch(target.pageEl) / pageBounds.height : 0;
  const { merged: bands } = tileByLine(rects, pitchFraction);
  if (bands.length === 0) {
    clearLayers();
    clearBands();
    return;
  }
  for (const change of setSelectionBands(target.pageEl, bands)) {
    drawNotes(change.pageEl, state.notes, change.region);
  }
  const layer = layerOf(target);
  for (const stale of document.querySelectorAll(`.${SELECTION_LAYER_CLASS}`)) {
    if (stale !== layer) {
      stale.remove();
    }
  }
  fillBands(layer, bands, selectionStyle(), (rect) => ({
    left: rect.x * 100 + '%',
    top: rect.y * 100 + '%',
    width: rect.width * 100 + '%',
    height: rect.height * 100 + '%',
  }));
}

function selectionStyle(): SelectionStyle {
  const root = getComputedStyle(document.documentElement);
  const read = (name: string, fallback: string): string =>
    root.getPropertyValue(name).trim() || fallback;
  const width = Number.parseFloat(read('--reader-selection-edge-width', '1'));
  return {
    fill: 'transparent',
    edge: read('--reader-selection-edge', 'rgba(37, 99, 235, 0.9)'),
    edgeWidth: Number.isFinite(width) && width > 0 ? width : 1,
  };
}

export function selectionQuote(): {
  pageEl: HTMLElement;
  quote: string;
  rects: Rect[];
  position: { x: number; y: number };
} | null {
  const target = selectionTarget(window.getSelection());
  if (!target) {
    return null;
  }
  const quote = target.range.toString().replace(/\s+/g, ' ').trim();
  if (!quote) {
    return null;
  }
  const pageBounds = target.pageEl.getBoundingClientRect();
  const rects = selectionRects(target.range, pageBounds);
  if (rects.length === 0) {
    return null;
  }
  const first = target.first;
  return {
    pageEl: target.pageEl,
    quote,
    rects,
    position: first
      ? { x: first.left, y: first.bottom }
      : { x: pageBounds.left, y: pageBounds.bottom },
  };
}
