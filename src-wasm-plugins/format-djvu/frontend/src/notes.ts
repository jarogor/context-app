import {
  NOTE_CARD_CLASS,
  NOTE_CLASS,
  NOTE_RESIZE_DRAFT_CLASS,
  NOTE_SHAPE_CLASS,
  SHAPE_FRAME_CLASS,
  overlayOf,
} from './dom';
import { editor } from './editing-state';
import { parseGeometry, shapeElement, shapeHitElement } from './geometry';
import { tileLineRects } from './lines';
import { TEXT_LAYER_CLASS } from './dom';
import { state, type RenderedEntry } from './state';
import { highlightPair, parseCssColor, parseTone } from './theme';
import { tintPaper } from '@context/selection';
import { isFlashHidden, isFraming } from './flash';
import type { NoteAnchor, Rect, Rgb, ShapeGeometry, ViewerNote } from './types';

export function anchorOf(note: ViewerNote | null | undefined): NoteAnchor | null {
  if (!note || !note.anchor) {
    return null;
  }
  try {
    return JSON.parse(note.anchor) as NoteAnchor;
  } catch (error) {
    return null;
  }
}

export function noteById(notes: ViewerNote[], noteId: string): ViewerNote | null {
  return notes.find((note) => note.id === noteId) || null;
}

const selectionBands = new Map<HTMLElement, Rect[]>();

export function selectionBandsOf(pageEl: HTMLElement): Rect[] {
  return selectionBands.get(pageEl) ?? [];
}

function sameBands(left: Rect[], right: Rect[]): boolean {
  if (left.length !== right.length) {
    return false;
  }
  return left.every((rect, index) => {
    const other = right[index];
    return (
      rect.x === other.x &&
      rect.y === other.y &&
      rect.width === other.width &&
      rect.height === other.height
    );
  });
}

export interface BandsChange {
  pageEl: HTMLElement;
  region: Rect | null;
}

export function unionOf(bands: Rect[]): Rect {
  let x = Number.POSITIVE_INFINITY;
  let y = Number.POSITIVE_INFINITY;
  let right = Number.NEGATIVE_INFINITY;
  let bottom = Number.NEGATIVE_INFINITY;
  for (const rect of bands) {
    x = Math.min(x, rect.x);
    y = Math.min(y, rect.y);
    right = Math.max(right, rect.x + rect.width);
    bottom = Math.max(bottom, rect.y + rect.height);
  }
  return { x, y, width: right - x, height: bottom - y };
}

export function setSelectionBands(pageEl: HTMLElement, bands: Rect[] | null): BandsChange[] {
  const changed: BandsChange[] = [];
  for (const other of [...selectionBands.keys()]) {
    if (other !== pageEl) {
      const stale = selectionBands.get(other) ?? [];
      selectionBands.delete(other);
      if (stale.length > 0) {
        changed.push({ pageEl: other, region: unionOf(stale) });
      }
    }
  }
  const current = selectionBands.get(pageEl) ?? [];
  const next = bands ?? [];
  if (sameBands(current, next)) {
    return changed;
  }
  if (next.length === 0) {
    selectionBands.delete(pageEl);
  } else {
    selectionBands.set(pageEl, next);
  }
  const touched = [...current, ...next];
  changed.unshift({ pageEl, region: touched.length > 0 ? unionOf(touched) : null });
  return changed;
}

const searchBands = new Map<HTMLElement, SearchBand[]>();

export interface SearchBand {
  rect: Rect;
  active: boolean;
}

export function searchBandsOf(pageEl: HTMLElement): SearchBand[] {
  return searchBands.get(pageEl) ?? [];
}

export function setSearchBands(pageEl: HTMLElement, bands: SearchBand[] | null): BandsChange[] {
  const changed: BandsChange[] = [];
  const current = searchBands.get(pageEl) ?? [];
  const next = bands ?? [];
  if (sameSearchBands(current, next)) {
    return changed;
  }
  if (next.length === 0) {
    searchBands.delete(pageEl);
  } else {
    searchBands.set(pageEl, next);
  }
  const touched = [...current, ...next].map((band) => band.rect);
  changed.unshift({ pageEl, region: touched.length > 0 ? unionOf(touched) : null });
  return changed;
}

export function clearSearchBands(): BandsChange[] {
  const pages: BandsChange[] = [];
  for (const [pageEl, bands] of searchBands) {
    if (bands.length > 0) {
      pages.push({ pageEl, region: unionOf(bands.map((band) => band.rect)) });
    }
  }
  searchBands.clear();
  return pages;
}

function sameSearchBands(left: SearchBand[], right: SearchBand[]): boolean {
  if (left.length !== right.length) {
    return false;
  }
  return left.every((band, index) => {
    const other = right[index];
    return (
      band.active === other.active &&
      band.rect.x === other.rect.x &&
      band.rect.y === other.rect.y &&
      band.rect.width === other.rect.width &&
      band.rect.height === other.rect.height
    );
  });
}

export function clearSelectionBands(): BandsChange[] {
  const pages: BandsChange[] = [];
  for (const [pageEl, bands] of selectionBands) {
    if (bands.length > 0) {
      pages.push({ pageEl, region: unionOf(bands) });
    }
  }
  selectionBands.clear();
  return pages;
}

function canvasBox(
  region: Rect,
  canvas: HTMLCanvasElement,
  pageEl: HTMLElement,
  entry: RenderedEntry,
): { x: number; y: number; width: number; height: number } | null {
  const pageWidth = pageEl.clientWidth;
  const pageHeight = pageEl.clientHeight;
  if (!pageWidth || !pageHeight) {
    return null;
  }
  const ratioX = canvas.width / entry.info.width;
  const ratioY = canvas.height / entry.info.height;
  const offsetX = -entry.info.x * ratioX;
  const offsetY = -entry.info.y * ratioY;
  const left = Math.max(0, Math.floor(offsetX + region.x * pageWidth * ratioX) - 1);
  const top = Math.max(0, Math.floor(offsetY + region.y * pageHeight * ratioY) - 1);
  const right = Math.min(
    canvas.width,
    Math.ceil(offsetX + (region.x + region.width) * pageWidth * ratioX) + 1,
  );
  const bottom = Math.min(
    canvas.height,
    Math.ceil(offsetY + (region.y + region.height) * pageHeight * ratioY) + 1,
  );
  if (right <= left || bottom <= top) {
    return null;
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}

function pageLinePitch(pageEl: HTMLElement): number {
  const layer = pageEl.querySelector<HTMLElement>(`.${TEXT_LAYER_CLASS}`);
  const value = layer ? Number.parseFloat(layer.dataset.linePitch ?? '') : Number.NaN;
  const height = pageEl.clientHeight;
  return Number.isFinite(value) && value > 0 && height > 0 ? value / height : 0;
}

function paintHighlights(
  canvas: HTMLCanvasElement,
  entry: RenderedEntry,
  pageEl: HTMLElement,
  notes: ViewerNote[],
  region: Rect | null = null,
): void {
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) {
    return;
  }
  context.globalCompositeOperation = 'source-over';
  const box = region ? canvasBox(region, canvas, pageEl, entry) : null;
  if (box) {
    context.clearRect(box.x, box.y, box.width, box.height);
    context.drawImage(
      entry.base(),
      box.x,
      box.y,
      box.width,
      box.height,
      box.x,
      box.y,
      box.width,
      box.height,
    );
  } else {
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(entry.base(), 0, 0);
  }

  const index = Number(pageEl.dataset.page);
  const pageWidth = pageEl.clientWidth;
  const pageHeight = pageEl.clientHeight;
  if (!pageWidth || !pageHeight) {
    return;
  }
  const ratioX = canvas.width / entry.info.width;
  const ratioY = canvas.height / entry.info.height;
  const offsetX = -entry.info.x * ratioX;
  const offsetY = -entry.info.y * ratioY;

  const darkSide = state.readerTheme === 'dark';
  const paperLuminance = darkSide
    ? 0.299 * state.pageColors.paper.r +
      0.587 * state.pageColors.paper.g +
      0.114 * state.pageColors.paper.b
    : 255;
  const inkLuminance = darkSide
    ? 0.299 * state.pageColors.ink.r +
      0.587 * state.pageColors.ink.g +
      0.114 * state.pageColors.ink.b
    : 0;

  const selection = selectionBandsOf(pageEl);
  if (selection.length > 0) {
    const tone = parseCssColor(selectionColor());
    if (tone) {
      for (const rect of selection) {
        const box = canvasBox(rect, canvas, pageEl, entry);
        if (!box) {
          continue;
        }
        context.clearRect(box.x, box.y, box.width, box.height);
        context.drawImage(
          entry.base(),
          box.x,
          box.y,
          box.width,
          box.height,
          box.x,
          box.y,
          box.width,
          box.height,
        );
        paintSelectionTint(context, box, tone, tone.a, paperLuminance, inkLuminance);
      }
    }
  }

  const search = searchBandsOf(pageEl);
  if (search.length > 0) {
    for (const band of search) {
      const tone = searchTone(band.active);
      if (!tone) {
        continue;
      }
      const box = canvasBox(band.rect, canvas, pageEl, entry);
      if (!box) {
        continue;
      }
      context.clearRect(box.x, box.y, box.width, box.height);
      context.drawImage(
        entry.base(),
        box.x,
        box.y,
        box.width,
        box.height,
        box.x,
        box.y,
        box.width,
        box.height,
      );
      tintPaper(context, box, tone, tone.a, { paper: paperLuminance, ink: inkLuminance });
    }
  }

  for (const note of notes) {
    const anchor = anchorOf(note);
    if (!anchor || (note.type || 'quote') !== 'quote' || anchor.page !== index) {
      continue;
    }
    const dimmed = isFlashHidden(note.id);
    if (editor.resizeDrag && editor.resizeDrag.note.id === note.id) {
      continue;
    }
    for (const rect of tileLineRects(anchor.rects || [], pageLinePitch(pageEl))) {
      const x = offsetX + rect.x * pageWidth * ratioX;
      const y = offsetY + rect.y * pageHeight * ratioY;
      const width = rect.width * pageWidth * ratioX;
      const height = rect.height * pageHeight * ratioY;
      const pair = highlightPair(note.color);
      paintDuotone(
        context,
        entry.light,
        x,
        y,
        width,
        height,
        pair.fill,
        pair.ink,
        dimmed ? 0.2 : 1,
      );
    }
  }
  context.globalCompositeOperation = 'source-over';
}

function paintDuotone(
  context: CanvasRenderingContext2D,
  source: HTMLCanvasElement,
  x: number,
  y: number,
  width: number,
  height: number,
  fill: string,
  ink: string,
  strength = 1,
): void {
  const fillColor = parseTone(fill);
  const inkColor = parseTone(ink);
  const box = {
    x: Math.max(0, Math.floor(x)),
    y: Math.max(0, Math.floor(y)),
    width: Math.max(1, Math.ceil(width)),
    height: Math.max(1, Math.ceil(height)),
  };
  const sourceContext = source.getContext('2d', { willReadFrequently: true });
  if (!fillColor || !inkColor || !sourceContext) {
    return;
  }
  let image: ImageData;
  try {
    image = sourceContext.getImageData(box.x, box.y, box.width, box.height);
  } catch (error) {
    return;
  }
  const data = image.data;
  for (let offset = 0; offset < data.length; offset += 4) {
    const darkness =
      1 - (0.299 * data[offset] + 0.587 * data[offset + 1] + 0.114 * data[offset + 2]) / 255;
    const target = (fill: number, ink: number): number => fill + (ink - fill) * darkness;
    const mix = (value: number, goal: number): number =>
      Math.round(value + (goal - value) * strength);
    data[offset] = mix(data[offset], target(fillColor.r, inkColor.r));
    data[offset + 1] = mix(data[offset + 1], target(fillColor.g, inkColor.g));
    data[offset + 2] = mix(data[offset + 2], target(fillColor.b, inkColor.b));
    data[offset + 3] = 255;
  }
  context.putImageData(image, box.x, box.y);
}

function paintSelectionTint(
  context: CanvasRenderingContext2D,
  box: { x: number; y: number; width: number; height: number },
  tone: Rgb,
  strength: number,
  paperLuminance: number,
  inkLuminance: number,
): void {
  if (box.width <= 0 || box.height <= 0) {
    return;
  }
  let image: ImageData;
  try {
    image = context.getImageData(box.x, box.y, box.width, box.height);
  } catch (error) {
    return;
  }
  const data = image.data;
  const span = paperLuminance - inkLuminance;
  const scale = Math.abs(span) > 1 ? 1 / span : 0;
  for (let offset = 0; offset < data.length; offset += 4) {
    const luminance = 0.299 * data[offset] + 0.587 * data[offset + 1] + 0.114 * data[offset + 2];
    const paper = Math.max(0, Math.min(1, (luminance - inkLuminance) * scale));
    if (paper <= 0) {
      continue;
    }
    const weight = paper * strength;
    data[offset] = Math.round(data[offset] + (tone.r - data[offset]) * weight);
    data[offset + 1] = Math.round(data[offset + 1] + (tone.g - data[offset + 1]) * weight);
    data[offset + 2] = Math.round(data[offset + 2] + (tone.b - data[offset + 2]) * weight);
  }
  context.putImageData(image, box.x, box.y);
}

function searchTone(active: boolean): ReturnType<typeof parseCssColor> {
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue(active ? '--reader-search-active' : '--reader-search')
    .trim();
  return parseCssColor(value || (active ? 'rgba(236, 196, 66, 0.7)' : 'rgba(236, 196, 66, 0.55)'));
}


function selectionColor(): string {
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue('--reader-selection')
    .trim();
  return value || 'rgba(37, 99, 235, 0.35)';
}

function drawTextCard(overlay: Element, note: ViewerNote, anchor: NoteAnchor): void {
  const element = document.createElement('div');
  element.className = NOTE_CARD_CLASS;
  element.dataset.noteId = note.id;
  element.style.left = (anchor.x ?? 0) * 100 + '%';
  element.style.top = (anchor.y ?? 0) * 100 + '%';
  const pair = highlightPair(note.color);
  element.style.background = pair.fill;
  element.style.color = pair.ink;
  element.textContent = note.text || '';
  if (isFlashHidden(note.id)) {
    element.dataset.flashHidden = 'true';
  }
  overlay.appendChild(element);
}

function shapeFrame(noteId: string, geometry: ShapeGeometry): HTMLElement {
  const left = Math.min(geometry.x1, geometry.x2);
  const top = Math.min(geometry.y1, geometry.y2);
  const width = Math.abs(geometry.x2 - geometry.x1);
  const height = Math.abs(geometry.y2 - geometry.y1);
  const frame = document.createElement('div');
  frame.className = SHAPE_FRAME_CLASS;
  frame.dataset.noteId = noteId;
  frame.style.left = left * 100 + '%';
  frame.style.top = top * 100 + '%';
  frame.style.width = width * 100 + '%';
  frame.style.height = height * 100 + '%';
  return frame;
}

function drawShape(overlay: Element, note: ViewerNote, geometryValue: string | undefined): void {
  const geometry = parseGeometry(geometryValue ?? note.geometry);
  if (!geometry) {
    return;
  }
  const namespace = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(namespace, 'svg');
  svg.setAttribute('class', NOTE_SHAPE_CLASS);
  svg.setAttribute('viewBox', '0 0 1 1');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.dataset.noteId = note.id;
  const color = highlightPair(note.color).fill;
  const shape = note.shape || 'line';
  const element = shapeElement(shape, geometry);
  if (shape === 'line') {
    element.setAttribute('stroke', color);
    element.setAttribute('stroke-width', '4');
    element.setAttribute('fill', 'none');
  } else {
    element.setAttribute('fill', color);
    element.setAttribute('stroke', 'none');
  }
  svg.appendChild(element);
  const hit = shapeHitElement(shape, geometry);
  hit.setAttribute('class', 'note-shape-hit');
  svg.appendChild(hit);
  if (isFlashHidden(note.id)) {
    (svg as unknown as HTMLElement).dataset.flashHidden = 'true';
  }
  overlay.appendChild(svg);
  if (isFraming(note.id)) {
    overlay.appendChild(shapeFrame(note.id, geometry));
  }
}

const paintedSignature = new WeakMap<HTMLCanvasElement, string>();

function highlightSignature(pageEl: HTMLElement, notes: ViewerNote[]): string {
  const index = Number(pageEl.dataset.page);
  const selection = selectionBandsOf(pageEl);
  const search = searchBandsOf(pageEl);
  const quotes: string[] = [];
  for (const note of notes) {
    if ((note.type || 'quote') !== 'quote') {
      continue;
    }
    if (editor.resizeDrag && editor.resizeDrag.note.id === note.id) {
      continue;
    }
    const anchor = anchorOf(note);
    if (!anchor || anchor.page !== index) {
      continue;
    }
    quotes.push(
      `${note.id}:${note.color ?? ''}:${isFlashHidden(note.id) ? 'hidden' : 'shown'}:${JSON.stringify(anchor.rects || [])}`,
    );
  }
  if (quotes.length === 0 && selection.length === 0 && search.length === 0) {
    return 'none';
  }
  return [
    state.paintKey,
    state.readerTheme,
    JSON.stringify(selection),
    JSON.stringify(search),
    quotes.join('|'),
  ].join('~');
}

export function repaintQuote(pageEl: HTMLElement, note: ViewerNote, visible: boolean): void {
  const canvas = pageEl.querySelector('canvas') as HTMLCanvasElement | null;
  const entry = state.rendered.get(pageEl);
  if (!canvas || !entry) {
    return;
  }
  const anchor = anchorOf(note);
  const rects = anchor?.rects ?? [];
  if (rects.length === 0) {
    return;
  }
  const page = Number(pageEl.dataset.page);
  const others = state.notes.filter(
    (item) =>
      item.id !== note.id &&
      !isFlashHidden(item.id) &&
      (item.type || 'quote') === 'quote' &&
      anchorOf(item)?.page === page,
  );
  paintHighlights(canvas, entry, pageEl, visible ? [note, ...others] : others, unionOf(rects));
}

export function drawNotes(
  pageEl: HTMLElement,
  notes: ViewerNote[],
  region: Rect | null = null,
): void {
  const overlay = overlayOf(pageEl);
  if (!overlay) {
    return;
  }
  overlay
    .querySelectorAll(
      `.${NOTE_CLASS}, .${NOTE_CARD_CLASS}, .${NOTE_SHAPE_CLASS}, .${NOTE_RESIZE_DRAFT_CLASS}, .${SHAPE_FRAME_CLASS}`,
    )
    .forEach((element) => element.remove());
  const canvas = pageEl.querySelector('canvas') as HTMLCanvasElement | null;
  const entry = state.rendered.get(pageEl);
  if (canvas && entry) {
    const signature = highlightSignature(pageEl, notes);
    const previous = paintedSignature.get(canvas);
    if (signature !== previous) {
      if (region !== null || !(signature === 'none' && previous === undefined)) {
        paintHighlights(canvas, entry, pageEl, notes, region);
      }
      paintedSignature.set(canvas, signature);
    }
  }
  const index = Number(pageEl.dataset.page);
  for (const note of notes) {
    if (!note.anchor) {
      continue;
    }
    let anchor: NoteAnchor | null;
    try {
      anchor = JSON.parse(note.anchor) as NoteAnchor;
    } catch (error) {
      continue;
    }
    let geometry = note.geometry;
    let rects = anchor.rects || [];
    if (editor.moveDrag && editor.moveDrag.note.id === note.id) {
      anchor = editor.moveDrag.draftAnchor || anchor;
      geometry = editor.moveDrag.draftGeometry || geometry;
    }
    if (editor.resizeDrag && editor.resizeDrag.note.id === note.id && editor.resizeDrag.draft) {
      rects = editor.resizeDrag.draft;
    }
    if (!anchor || anchor.page !== index) {
      continue;
    }
    const type = note.type || 'quote';
    if (type === 'text' && anchor.kind === 'point') {
      drawTextCard(overlay, note, anchor);
    } else if (type === 'shape' && anchor.kind === 'point') {
      drawShape(overlay, note, geometry);
    } else if (anchor.kind === 'page') {
      const resizing = editor.resizeDrag && editor.resizeDrag.note.id === note.id;
      if (resizing) {
        drawResizeDraft(overlay, note, rects, pageLinePitch(pageEl));
        continue;
      }
      for (const rect of tileLineRects(rects, pageLinePitch(pageEl))) {
        const element = document.createElement('div');
        element.className = NOTE_CLASS;
        element.dataset.noteId = note.id;
        element.style.left = rect.x * 100 + '%';
        element.style.top = rect.y * 100 + '%';
        element.style.width = rect.width * 100 + '%';
        element.style.height = rect.height * 100 + '%';
        if (isFlashHidden(note.id)) {
          element.dataset.flashHidden = 'true';
        }
        overlay.appendChild(element);
      }
    }
  }
}

function drawResizeDraft(overlay: Element, note: ViewerNote, rects: Rect[], pitch: number): void {
  const pair = highlightPair(note.color);
  const layer = document.createElement('div');
  layer.className = NOTE_RESIZE_DRAFT_CLASS;
  layer.dataset.noteId = note.id;
  for (const rect of tileLineRects(rects, pitch)) {
    const element = document.createElement('div');
    element.className = 'note-resize-band';
    element.style.left = rect.x * 100 + '%';
    element.style.top = rect.y * 100 + '%';
    element.style.width = rect.width * 100 + '%';
    element.style.height = rect.height * 100 + '%';
    element.style.background = pair.fill;
    layer.appendChild(element);
  }
  overlay.appendChild(layer);
}
