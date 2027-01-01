import type { PdfDocument, PdfPage } from './engine';
import { PAGE_CLASS, overlayOf } from './dom';
import { tileLineRects } from './lines';
import { post } from './protocol';
import { state } from './state';
import type { Rect, Rgb } from './types';

export type AnnotationKind =
  | 'highlight'
  | 'underline'
  | 'squiggly'
  | 'strikeout'
  | 'note'
  | 'freetext';

interface RawAnnotation {
  subtype?: string;
  id?: string;
  rect?: number[];
  quadPoints?: number[];
  contentsObj?: { str?: string };
  richText?: { str?: string };
  author?: string;
  color?: number[] | Uint8ClampedArray;
  modificationDate?: string;
}

interface TextItem {
  str?: string;
  transform?: number[];
  width?: number;
  height?: number;
}

export interface ViewerAnnotation {
  id: string;
  kind: AnnotationKind;
  page: number;
  rects: Rect[];
  quote: string;
  comment: string;
  author: string;
  color: string;
  modified: string;
}

const KINDS: Record<string, AnnotationKind> = {
  Highlight: 'highlight',
  Underline: 'underline',
  Squiggly: 'squiggly',
  StrikeOut: 'strikeout',
  Text: 'note',
  FreeText: 'freetext',
};

const shown = new Set<string>();

export const FILE_ANNOTATION_TINT: Rgb & { a: number } = { r: 128, g: 128, b: 128, a: 0.35 };

const byPage = new Map<number, ViewerAnnotation[]>();

export function setAnnotationsForPage(page: number, annotations: ViewerAnnotation[]): void {
  if (annotations.length === 0) {
    byPage.delete(page);
    return;
  }
  byPage.set(page, annotations);
}

let stopRequested = false;

export function resetAnnotations(): void {
  byPage.clear();
  stopRequested = false;
}

function colorOf(value: RawAnnotation['color']): string {
  if (!value || value.length < 3) {
    return '';
  }
  const channels = [value[0], value[1], value[2]].map((channel) =>
    Math.max(0, Math.min(255, Math.round(Number(channel) || 0))),
  );
  return '#' + channels.map((channel) => channel.toString(16).padStart(2, '0')).join('');
}

export function pageRectsFromQuadPoints(
  quad: number[] | Uint8ClampedArray | undefined,
  width: number,
  height: number,
): Rect[] {
  const result: Rect[] = [];
  if (!quad || width <= 0 || height <= 0) {
    return result;
  }
  const values = Array.from(quad, Number);
  if (values.length < 8) {
    return result;
  }
  for (let index = 0; index + 7 < values.length; index += 8) {
    const xs = [values[index], values[index + 2], values[index + 4], values[index + 6]];
    const ys = [values[index + 1], values[index + 3], values[index + 5], values[index + 7]];
    if (![...xs, ...ys].every((value) => Number.isFinite(value))) {
      continue;
    }
    const left = Math.min(...xs);
    const right = Math.max(...xs);
    const top = Math.min(...ys);
    const bottom = Math.max(...ys);
    const rect = {
      x: Math.max(0, Math.min(1, left / width)),
      y: Math.max(0, Math.min(1, 1 - bottom / height)),
      width: Math.max(0, Math.min(1, (right - left) / width)),
      height: Math.max(0, Math.min(1, (bottom - top) / height)),
    };
    if (rect.width > 0 && rect.height > 0) {
      result.push(rect);
    }
  }
  return result;
}

function annotationRects(
  annotation: RawAnnotation,
  width: number,
  height: number,
): Rect[] {
  const fromQuad = pageRectsFromQuadPoints(annotation.quadPoints, width, height);
  if (fromQuad.length > 0) {
    return fromQuad;
  }
  const rect = annotation.rect;
  if (!Array.isArray(rect) || rect.length < 4 || width <= 0 || height <= 0) {
    return [];
  }
  const [x1, y1, x2, y2] = rect.map(Number);
  if (![x1, y1, x2, y2].every((value) => Number.isFinite(value))) {
    return [];
  }
  const left = Math.min(x1, x2);
  const right = Math.max(x1, x2);
  const top = Math.min(y1, y2);
  const bottom = Math.max(y1, y2);
  const parsed = {
    x: Math.max(0, Math.min(1, left / width)),
    y: Math.max(0, Math.min(1, 1 - bottom / height)),
    width: Math.max(0, Math.min(1, (right - left) / width)),
    height: Math.max(0, Math.min(1, (bottom - top) / height)),
  };
  return parsed.width > 0 && parsed.height > 0 ? [parsed] : [];
}

function intersects(first: Rect, second: Rect): boolean {
  const overlapX =
    Math.min(first.x + first.width, second.x + second.width) - Math.max(first.x, second.x);
  const overlapY =
    Math.min(first.y + first.height, second.y + second.height) - Math.max(first.y, second.y);
  return overlapX > 0 && overlapY > 0;
}

export function highlightQuoteOf(
  items: TextItem[],
  rects: Rect[],
  pageWidth: number,
  pageHeight: number,
): string {
  if (pageWidth <= 0 || pageHeight <= 0 || rects.length === 0) {
    return '';
  }
  const words: string[] = [];
  for (const item of items) {
    const text = String(item.str ?? '').trim();
    if (!text) {
      continue;
    }
    const transform = (item.transform ?? []).map(Number);
    if (transform.length < 6 || !transform.every((value) => Number.isFinite(value))) {
      continue;
    }
    const itemWidth = Math.abs(Number(item.width) || 0) * Math.abs(transform[0] || 1);
    const fontHeight = Math.hypot(transform[2], transform[3]) || Math.abs(transform[3]) || 0;
    if (itemWidth <= 0 || fontHeight <= 0) {
      continue;
    }
    const left = transform[4];
    const baseline = pageHeight - transform[5];
    const box: Rect = {
      x: Math.max(0, Math.min(1, left / pageWidth)),
      y: Math.max(0, Math.min(1, (baseline - fontHeight) / pageHeight)),
      width: Math.min(1, itemWidth / pageWidth),
      height: Math.min(1, (fontHeight * 1.35) / pageHeight),
    };
    if (rects.some((area) => intersects(area, box))) {
      words.push(text);
    }
  }
  return words.join(' ').replace(/\s+/g, ' ').trim();
}

export function annotationsFromRaw(
  raw: RawAnnotation[],
  pageNumber: number,
  width: number,
  height: number,
): ViewerAnnotation[] {
  const result: ViewerAnnotation[] = [];
  for (const annotation of raw) {
    const subtype = String(annotation.subtype ?? '');
    const kind = KINDS[subtype];
    if (!kind) {
      continue;
    }
    const id = String(annotation.id ?? '').trim();
    if (!id) {
      continue;
    }
    const rects = annotationRects(annotation, width, height);
    const isText = kind === 'note' || kind === 'freetext';
    if (rects.length === 0 && !isText) {
      continue;
    }
    const comment = String(
      annotation.contentsObj?.str ?? annotation.richText?.str ?? '',
    ).trim();
    result.push({
      id,
      kind,
      page: pageNumber,
      rects,
      quote: '',
      comment,
      author: String(annotation.author ?? '').trim(),
      color: colorOf(annotation.color),
      modified: String(annotation.modificationDate ?? ''),
    });
  }
  return result;
}

async function parsePage(page: PdfPage, pageNumber: number): Promise<ViewerAnnotation[]> {
  const base = page.getViewport({ scale: 1 });
  let raw: RawAnnotation[];
  try {
    raw = (await page.getAnnotations({ intent: 'display' })) as RawAnnotation[];
  } catch {
    return [];
  }
  return annotationsFromRaw(raw, pageNumber, base.width, base.height);
}

async function fillQuotes(page: PdfPage, annotations: ViewerAnnotation[]): Promise<void> {
  const highlighted = annotations.filter(
    (annotation) => annotation.rects.length > 0 && isTextLayerAnnotation(annotation.kind),
  );
  if (highlighted.length === 0) {
    return;
  }
  let items: TextItem[];
  try {
    const content = await page.getTextContent();
    items = content.items as TextItem[];
  } catch {
    return;
  }
  const base = page.getViewport({ scale: 1 });
  for (const annotation of highlighted) {
    annotation.quote = highlightQuoteOf(items, annotation.rects, base.width, base.height);
  }
}

export async function analyzeAnnotations(): Promise<void> {
  const doc: PdfDocument | null = state.doc;
  if (!doc) {
    return;
  }
  stopRequested = false;
  byPage.clear();
  const total = state.pageCount;
  let processed = 0;
  post({
    type: 'file-annotations',
    value: { reset: true, done: false, annotations: [], processed: 0, total, error: '' },
  });
  const batchSize = 8;
  for (let pageNumber = 1; pageNumber <= total; pageNumber += batchSize) {
    if (stopRequested) {
      return;
    }
    const pages: number[] = [];
    for (let offset = 0; offset < batchSize && pageNumber + offset <= total; offset += 1) {
      pages.push(pageNumber + offset);
    }
    const found: ViewerAnnotation[] = [];
    for (const current of pages) {
      if (stopRequested) {
        return;
      }
      try {
        const page = await doc.getPage(current);
        const annotations = await parsePage(page, current);
        await fillQuotes(page, annotations);
        if (annotations.length > 0) {
          byPage.set(current, annotations);
          found.push(...annotations);
        }
      } catch {
      }
      processed += 1;
    }
    post({
      type: 'file-annotations',
      value: {
        reset: false,
        done: false,
        annotations: found,
        processed,
        total,
        error: '',
      },
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  post({
    type: 'file-annotations',
    value: { reset: false, done: true, annotations: [], processed, total, error: '' },
  });
}

export function stopAnnotations(): void {
  stopRequested = true;
}

export function showAnnotations(ids: string[], annotations: ViewerAnnotation[] = []): void {
  shown.clear();
  for (const id of ids) {
    shown.add(id);
  }
  for (const annotation of annotations) {
    const page = byPage.get(annotation.page) ?? [];
    const existing = page.find((item) => item.id === annotation.id);
    if (existing) {
      continue;
    }
    byPage.set(annotation.page, [...page, annotation]);
  }
  drawVisibleAnnotations();
}

export function visibleHighlightRects(pageNumber: number): Rect[] {
  const rects: Rect[] = [];
  for (const annotation of byPage.get(pageNumber) ?? []) {
    if (!shown.has(annotation.id) || annotation.kind !== 'highlight') {
      continue;
    }
    rects.push(...tileLineRects(annotation.rects));
  }
  return rects;
}

function appendMark(
  overlay: Element,
  annotation: ViewerAnnotation,
  lines: Rect[],
  pageWidth: number,
  pageHeight: number,
): void {
  const top = Math.min(...lines.map((line) => line.y));
  const bottom = Math.max(...lines.map((line) => line.y + line.height));
  const left = Math.min(...lines.map((line) => line.x));
  const rowHeight = ((bottom - top) / lines.length) * pageHeight;
  const width = Math.max(2, rowHeight * 0.45);
  const markLeft = Math.max(0, left * pageWidth - width * 2);
  const element = document.createElement('div');
  element.className = FILE_ANNOTATION_CLASS;
  element.dataset.fileAnnotation = 'true';
  element.dataset.annotationId = annotation.id;
  element.dataset.kind = 'mark';
  element.dataset.annotationKind = annotation.kind;
  element.dataset.mark = 'bar';
  element.dataset.lines = String(lines.length);
  element.style.left = markLeft + 'px';
  element.style.top = top * pageHeight + 'px';
  element.style.width = width + 'px';
  element.style.height = (bottom - top) * pageHeight + 'px';
  element.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    post({ type: 'annotation-click', value: { annotationId: annotation.id } });
  });
  overlay.appendChild(element);
}

export function drawAnnotations(pageEl: HTMLElement): void {
  const overlay = overlayOf(pageEl);
  if (!overlay) {
    return;
  }
  for (const stale of Array.from(
    overlay.querySelectorAll('[data-file-annotation="true"]'),
  )) {
    stale.remove();
  }
  const pageNumber = Number(pageEl.dataset.page);
  const annotations = byPage.get(pageNumber) ?? [];
  const pageWidth = pageEl.clientWidth;
  const pageHeight = pageEl.clientHeight;
  for (const annotation of annotations) {
    if (!shown.has(annotation.id)) {
      continue;
    }
    if (isTextLayerAnnotation(annotation.kind)) {
      const lines = tileLineRects(annotation.rects);
      if (lines.length === 0) {
        continue;
      }
      if (annotation.kind !== 'highlight') {
        for (const rect of lines) {
          const element = document.createElement('div');
          element.className = FILE_ANNOTATION_CLASS;
          element.dataset.fileAnnotation = 'true';
          element.dataset.annotationId = annotation.id;
          element.dataset.kind = annotation.kind;
          element.style.left = rect.x * 100 + '%';
          element.style.top = rect.y * 100 + '%';
          element.style.width = rect.width * 100 + '%';
          element.style.height = rect.height * 100 + '%';
          overlay.appendChild(element);
        }
      }
      if (pageWidth > 0 && pageHeight > 0) {
        appendMark(overlay, annotation, lines, pageWidth, pageHeight);
      }
      continue;
    }
    for (const rect of annotation.rects) {
      const element = document.createElement('div');
      element.className = FILE_ANNOTATION_CLASS;
      element.dataset.fileAnnotation = 'true';
      element.dataset.annotationId = annotation.id;
      element.dataset.kind = annotation.kind;
      element.style.left = rect.x * 100 + '%';
      element.style.top = rect.y * 100 + '%';
      element.style.width = rect.width * 100 + '%';
      element.style.height = rect.height * 100 + '%';
      overlay.appendChild(element);
    }
  }
}

export function drawVisibleAnnotations(): void {
  for (const pageEl of Array.from(document.querySelectorAll(`.${PAGE_CLASS}`))) {
    drawAnnotations(pageEl as HTMLElement);
  }
}

export function annotationsByPage(): ReadonlyMap<number, ViewerAnnotation[]> {
  return byPage;
}

export function isTextLayerAnnotation(kind: AnnotationKind): boolean {
  return (
    kind === 'highlight' ||
    kind === 'underline' ||
    kind === 'squiggly' ||
    kind === 'strikeout'
  );
}

export const FILE_ANNOTATION_CLASS = 'file-annotation';
