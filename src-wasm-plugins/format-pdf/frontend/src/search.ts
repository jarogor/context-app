import { PAGE_CLASS, TEXT_LAYER_CLASS, pagesEl, viewer } from './dom';
import { tileByLine } from './lines';
import { gotoPage } from './navigation';
import { clearSearchBands, drawNotes, setSearchBands, type SearchBand } from './notes';
import { post } from './protocol';
import { fractionRect } from './selection';
import { state } from './state';
import type { Rect } from './types';

export const SEARCH_LIMIT = 500;

const SEARCH_CONCURRENCY = 8;

export interface SearchHit {
  page: number;
  ordinal: number;
}

export interface SearchPreviewPiece {
  text: string;
  match: boolean;
}

export type SearchPreview = SearchPreviewPiece[];

export interface SearchOptions {
  caseSensitive?: boolean;
  wholeWord?: boolean;
}

export interface SearchSession {
  query: string;
  caseSensitive: boolean;
  wholeWord: boolean;
  previews: SearchPreview[];
  hits: SearchHit[];
  index: number | null;
  truncated: boolean;
  epoch: number;
}

export const searchSession: SearchSession = {
  query: '',
  caseSensitive: false,
  wholeWord: false,
  previews: [],
  hits: [],
  index: null,
  truncated: false,
  epoch: 0,
};

const pageTexts = new Map<number, string>();

function foldText(raw: string, caseSensitive: boolean): { text: string; offsets: number[] } {
  let text = '';
  const offsets: number[] = [];
  for (let index = 0; index < raw.length; index += 1) {
    const character = raw[index];
    const mapped = caseSensitive ? character : character.toLowerCase();
    for (let shift = 0; shift < mapped.length; shift += 1) {
      text += mapped[shift];
      offsets.push(index);
    }
  }
  return { text, offsets };
}

export function normalizeSearchText(value: string, caseSensitive = false): string {
  const text = value.replace(/\s+/g, ' ').trim();
  return caseSensitive ? text : text.toLowerCase();
}

export function pageTextOf(lines: string[], caseSensitive = false): string {
  return normalizeSearchText(
    lines.filter((line) => line.trim().length > 0).join(' '),
    caseSensitive,
  );
}

export function isWordBoundary(text: string, start: number, end: number): boolean {
  const isWord = (value: string | undefined): boolean =>
    value !== undefined && /[\p{L}\p{N}_]/u.test(value);
  return !isWord(text[start - 1]) && !isWord(text[end]);
}

export function resetSearchTexts(): void {
  pageTexts.clear();
  searchSession.query = '';
  searchSession.previews = [];
  searchSession.hits = [];
  searchSession.index = null;
  searchSession.truncated = false;
  searchSession.epoch += 1;
  clearSearchMarks();
}

function layerLines(pageEl: HTMLElement): string[] {
  const layer = pageEl.querySelector(`.${TEXT_LAYER_CLASS}`);
  if (!layer) {
    return [];
  }
  const walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT);
  const lines: string[] = [];
  let node = walker.nextNode();
  while (node) {
    const value = node.nodeValue ?? '';
    if (value.trim()) {
      lines.push(value);
    }
    node = walker.nextNode();
  }
  return lines;
}

function rawTextOf(lines: string[]): string {
  return lines
    .filter((line) => line.trim().length > 0)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function pageText(page: number): Promise<string> {
  const cached = pageTexts.get(page);
  if (cached !== undefined) {
    return cached;
  }
  const pageEl = pagesEl.querySelector(`.${PAGE_CLASS}[data-page="${page}"]`) as
    | HTMLElement
    | null;
  const fromDom = pageEl ? layerLines(pageEl) : [];
  if (fromDom.length > 0) {
    const text = rawTextOf(fromDom);
    pageTexts.set(page, text);
    return text;
  }
  const doc = state.doc;
  if (!doc) {
    return '';
  }
  try {
    const content = await doc.getPage(page).then((target) => target.getTextContent());
    const text = rawTextOf(content.items.map((item) => ('str' in item ? item.str : '')));
    pageTexts.set(page, text);
    return text;
  } catch (error) {
    return '';
  }
}

function pageOccurrences(
  raw: string,
  needle: string,
  caseSensitive: boolean,
  wholeWord: boolean,
): Array<{ start: number; end: number }> {
  const folded = foldText(raw, caseSensitive);
  const found: Array<{ start: number; end: number }> = [];
  if (!needle) {
    return found;
  }
  let from = 0;
  for (;;) {
    const at = folded.text.indexOf(needle, from);
    if (at < 0) {
      return found;
    }
    if (!wholeWord || isWordBoundary(folded.text, at, at + needle.length)) {
      const last = Math.min(at + needle.length - 1, folded.offsets.length - 1);
      found.push({
        start: folded.offsets[at] ?? 0,
        end: (folded.offsets[last] ?? 0) + 1,
      });
    }
    from = at + Math.max(1, needle.length);
  }
}

const PREVIEW_RADIUS = 60;

function previewOf(
  raw: string,
  start: number,
  end: number,
): SearchPreview {
  const from = Math.max(0, start - PREVIEW_RADIUS);
  const to = Math.min(raw.length, end + PREVIEW_RADIUS);
  const pieces: SearchPreview = [];
  const before = raw.slice(from, start);
  if (before) {
    pieces.push({ text: `${from > 0 ? '…' : ''}${before}`, match: false });
  }
  pieces.push({ text: raw.slice(start, end), match: true });
  const after = raw.slice(end, to);
  if (after) {
    pieces.push({ text: `${after}${to < raw.length ? '…' : ''}`, match: false });
  }
  return pieces;
}

function reportSearch(): void {
  post({
    type: 'search',
    value: {
      query: searchSession.query,
      total: searchSession.hits.length,
      index: searchSession.index,
      truncated: searchSession.truncated,
      hits: searchSession.previews,
      places: searchSession.hits.map((hit) => ({ page: hit.page, percent: null })),
    },
  });
}

export async function searchBook(
  query: string,
  options: SearchOptions = {},
): Promise<void> {
  const caseSensitive = options.caseSensitive === true;
  const wholeWord = options.wholeWord === true;
  const needle = normalizeSearchText(query, caseSensitive);
  searchSession.epoch += 1;
  const epoch = searchSession.epoch;
  searchSession.query = query;
  searchSession.caseSensitive = caseSensitive;
  searchSession.wholeWord = wholeWord;
  searchSession.hits = [];
  searchSession.previews = [];
  searchSession.index = null;
  searchSession.truncated = false;
  clearSearchMarks();
  reportSearch();
  if (!needle || !state.doc) {
    return;
  }
  const start = Math.max(1, Math.min(state.pageCount, state.currentPage || 1));
  const order: number[] = [];
  for (let page = start; page <= state.pageCount; page += 1) {
    order.push(page);
  }
  for (let page = 1; page < start; page += 1) {
    order.push(page);
  }
  for (let from = 0; from < order.length; from += SEARCH_CONCURRENCY) {
    const pages = order.slice(from, from + SEARCH_CONCURRENCY);
    const texts = await Promise.all(pages.map((page) => pageText(page)));
    if (epoch !== searchSession.epoch) {
      return;
    }
    const found: SearchHit[] = [];
    const previews: SearchPreview[] = [];
    for (let offset = 0; offset < pages.length; offset += 1) {
      const page = pages[offset];
      const occurrences = pageOccurrences(texts[offset], needle, caseSensitive, wholeWord);
      for (let ordinal = 0; ordinal < occurrences.length; ordinal += 1) {
        if (searchSession.hits.length + found.length >= SEARCH_LIMIT) {
          searchSession.truncated = true;
          break;
        }
        const occurrence = occurrences[ordinal];
        found.push({ page, ordinal });
        previews.push(previewOf(texts[offset], occurrence.start, occurrence.end));
      }
      if (searchSession.truncated) {
        break;
      }
    }
    searchSession.hits.push(...found);
    searchSession.previews.push(...previews);
    if (found.length > 0) {
      reportSearch();
    }
    if (searchSession.truncated) {
      break;
    }
    await nextTask();
    if (epoch !== searchSession.epoch) {
      return;
    }
  }
  if (epoch !== searchSession.epoch) {
    return;
  }
  const ordered = searchSession.hits
    .map((hit, index) => ({ hit, preview: searchSession.previews[index] ?? [] }))
    .sort((first, second) => first.hit.page - second.hit.page || first.hit.ordinal - second.hit.ordinal);
  searchSession.hits = ordered.map((item) => item.hit);
  searchSession.previews = ordered.map((item) => item.preview);
  reportSearch();
}

export function gotoSearchHit(index: number): void {
  const total = searchSession.hits.length;
  if (total === 0) {
    return;
  }
  const next = Math.max(0, Math.min(total - 1, index));
  searchSession.index = next;
  markRenderedPages();
  reportSearch();
  goToHit(searchSession.hits[next]);
}

function nextTask(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

export function stepSearch(delta: 1 | -1): void {
  const total = searchSession.hits.length;
  if (total === 0) {
    return;
  }
  const current = searchSession.index;
  const next = current === null ? (delta > 0 ? 0 : total - 1) : (current + delta + total) % total;
  searchSession.index = next;
  markRenderedPages();
  reportSearch();
  goToHit(searchSession.hits[next]);
}

function goToHit(hit: SearchHit, attempt = 0): void {
  const pageEl = pagesEl.querySelector(`.${PAGE_CLASS}[data-page="${hit.page}"]`) as
    | HTMLElement
    | null;
  if (!pageEl) {
    gotoPage(hit.page);
    if (attempt < 40) {
      setTimeout(() => goToHit(hit, attempt + 1), 50);
    }
    return;
  }
  const needle = normalizeSearchText(searchSession.query, searchSession.caseSensitive);
  const found = needle
    ? pageHitRects(pageEl, needle, searchSession.wholeWord).find(
        (item) => item.ordinal === hit.ordinal,
      )
    : undefined;
  if (!found) {
    if (attempt === 0) {
      gotoPage(hit.page);
    }
    if (attempt < 40) {
      setTimeout(() => goToHit(hit, attempt + 1), 50);
    }
    return;
  }
  const pageBounds = pageEl.getBoundingClientRect();
  const first = tileByLine(found.rects).merged[0];
  if (!first) {
    return;
  }
  const bounds = pageBounds.top + first.y * pageBounds.height;
  const viewerBounds = viewer.getBoundingClientRect();
  viewer.scrollTop += bounds - viewerBounds.top - Math.round(first.height * pageBounds.height);
}

export function clearSearchMarks(): void {
  for (const pageEl of Array.from(pagesEl.querySelectorAll<HTMLElement>('.page'))) {
    delete pageEl.dataset.searchActive;
  }
  for (const change of clearSearchBands()) {
    drawNotes(change.pageEl, state.notes, change.region);
  }
}

function layerNodes(root: Node): Array<{ node: Text; text: string }> {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: Array<{ node: Text; text: string }> = [];
  let node = walker.nextNode();
  while (node) {
    nodes.push({ node: node as Text, text: node.nodeValue ?? '' });
    node = walker.nextNode();
  }
  return nodes;
}

function pageHitRects(
  pageEl: HTMLElement,
  needle: string,
  wholeWord = false,
): Array<{ ordinal: number; rects: Rect[] }> {
  const layer = pageEl.querySelector(`.${TEXT_LAYER_CLASS}`);
  if (!layer) {
    return [];
  }
  const nodes = layerNodes(layer);
  let text = '';
  const map: Array<{ node: Text; offset: number } | null> = [];
  for (const item of nodes) {
    if (!item.text.trim()) {
      continue;
    }
    if (text.length > 0 && !text.endsWith(' ')) {
      text += ' ';
      map.push(null);
    }
    let pendingSpace = false;
    for (let index = 0; index < item.text.length; index += 1) {
      const character = item.text[index];
      if (/\s/.test(character)) {
        pendingSpace = text.length > 0 && !text.endsWith(' ');
        continue;
      }
      if (pendingSpace) {
        text += ' ';
        map.push(null);
        pendingSpace = false;
      }
      text += searchSession.caseSensitive ? character : character.toLowerCase();
      map.push({ node: item.node, offset: index });
    }
  }
  const starts: number[] = [];
  let from = 0;
  for (;;) {
    const at = text.indexOf(needle, from);
    if (at < 0) {
      break;
    }
    if (!wholeWord || isWordBoundary(text, at, at + needle.length)) {
      starts.push(at);
    }
    from = at + Math.max(1, needle.length);
  }
  if (starts.length === 0) {
    return [];
  }
  const pageBounds = pageEl.getBoundingClientRect();
  const document = pageEl.ownerDocument;
  const result: Array<{ ordinal: number; rects: Rect[] }> = [];
  for (let ordinal = 0; ordinal < starts.length; ordinal += 1) {
    const start = starts[ordinal];
    const end = Math.min(start + needle.length, map.length);
    let first: { node: Text; offset: number } | null = null;
    let last: { node: Text; offset: number } | null = null;
    for (let index = start; index < end; index += 1) {
      const entry = map[index];
      if (!entry) {
        continue;
      }
      first ??= entry;
      last = entry;
    }
    if (!first || !last) {
      continue;
    }
    const range = document.createRange();
    range.setStart(first.node, first.offset);
    range.setEnd(last.node, last.offset + 1);
    const rects: Rect[] = [];
    for (const bounds of Array.from(range.getClientRects())) {
      if (bounds.width > 0 && bounds.height > 0) {
        rects.push(fractionRect(bounds, pageBounds));
      }
    }
    if (rects.length > 0) {
      result.push({ ordinal, rects });
    }
  }
  return result;
}

export function markPage(pageEl: HTMLElement): void {
  const needle = normalizeSearchText(searchSession.query, searchSession.caseSensitive);
  const hit = searchSession.index === null ? null : searchSession.hits[searchSession.index];
  if (!needle || !hit || Number(pageEl.dataset.page) !== hit.page) {
    delete pageEl.dataset.searchActive;
    for (const change of setSearchBands(pageEl, null)) {
      drawNotes(change.pageEl, state.notes, change.region);
    }
    return;
  }
  const found = pageHitRects(pageEl, needle, searchSession.wholeWord).find(
    (item) => item.ordinal === hit.ordinal,
  );
  if (!found) {
    delete pageEl.dataset.searchActive;
    for (const change of setSearchBands(pageEl, null)) {
      drawNotes(change.pageEl, state.notes, change.region);
    }
    return;
  }
  const bands: SearchBand[] = tileByLine(found.rects).merged.map((rect) => ({
    rect,
    active: true,
  }));
  pageEl.dataset.searchActive = 'true';
  for (const change of setSearchBands(pageEl, bands)) {
    drawNotes(change.pageEl, state.notes, change.region);
  }
}

export function markRenderedPages(): void {
  if (!searchSession.query) {
    return;
  }
  for (const pageEl of Array.from(pagesEl.querySelectorAll(`.${PAGE_CLASS}`))) {
    markPage(pageEl as HTMLElement);
  }
}
