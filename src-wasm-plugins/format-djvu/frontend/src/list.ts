import { OVERLAY_CLASS, pagesEl, viewer } from './dom';
import { state } from './state';

export const LIST_PADDING_TOP = 16;
export const PAGE_GAP = 12;
export const OVERSCAN = 2;

export function zoomScale(): number {
  return state.zoom / 100;
}

export function pageNatural(index: number): { width: number; height: number } {
  return state.naturalSizes[index] || state.defaultSize;
}

export function pageSize(index: number): { width: number; height: number } {
  const natural = pageNatural(index);
  const scale = zoomScale();
  return { width: natural.width * scale, height: natural.height * scale };
}

function pageHeight(index: number): number {
  return pageNatural(index).height * zoomScale();
}

export function rebuildMetrics(): void {
  const count = state.pageCount;
  const offsets = new Array<number>(count + 1);
  offsets[0] = 0;
  for (let index = 0; index < count; index += 1) {
    offsets[index + 1] = offsets[index] + pageHeight(index) + PAGE_GAP;
  }
  state.offsets = offsets;
  state.totalHeight = LIST_PADDING_TOP * 2 + (offsets[count] ?? 0);
}

export function pageOffset(page: number): number {
  const index = Math.max(0, Math.min(state.pageCount, page));
  return LIST_PADDING_TOP + (state.offsets[index - 1] ?? 0);
}

export function listHeight(): number {
  return state.totalHeight;
}

export function pageAtOffset(top: number): number {
  const count = state.pageCount;
  if (count === 0) {
    return 1;
  }
  let low = 1;
  let high = count;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (pageOffset(middle) + pageHeight(middle - 1) > top + 8) {
      high = middle;
    } else {
      low = middle + 1;
    }
  }
  return low;
}

export function visibleRange(): { first: number; last: number } {
  const count = state.pageCount;
  if (count === 0) {
    return { first: 1, last: 0 };
  }
  const top = viewer.scrollTop;
  const bottom = top + Math.max(1, viewer.clientHeight);
  let first = pageAtOffset(top);
  while (first > 1 && pageOffset(first) + pageHeight(first - 1) > top) {
    first -= 1;
  }
  let last = first;
  for (let page = first; page <= count; page += 1) {
    last = page;
    if (pageOffset(page) > bottom) {
      break;
    }
  }
  first = Math.max(1, first - OVERSCAN);
  last = Math.min(count, last + OVERSCAN);
  return { first, last };
}

export function spacerElement(where: 'top' | 'bottom'): HTMLElement {
  const existing =
    where === 'top' ? state.spacerTop : state.spacerBottom;
  if (existing) {
    return existing;
  }
  const spacer = document.createElement('div');
  spacer.className = 'page-spacer';
  spacer.dataset.spacer = where;
  if (where === 'top') {
    state.spacerTop = spacer;
  } else {
    state.spacerBottom = spacer;
  }
  return spacer;
}

export function resetList(): void {
  pagesEl.replaceChildren();
  state.pages.clear();
  state.windowStart = 1;
  state.windowEnd = 0;
  state.spacerTop = null;
  state.spacerBottom = null;
  state.rendered.clear();
  state.pending.clear();
}

export function realizeWindow(): number {
  const { first, last } = visibleRange();
  const count = state.pageCount;
  let created = 0;
  for (const [page, pageEl] of [...state.pages.entries()]) {
    if (page < first || page > last) {
      pageEl.remove();
      state.rendered.delete(pageEl);
      state.pending.delete(pageEl);
      state.pages.delete(page);
    }
  }
  for (let page = first; page <= last; page += 1) {
    if (state.pages.has(page)) {
      continue;
    }
    const index = page - 1;
    const size = pageSize(index);
    const pageEl = document.createElement('div');
    pageEl.className = 'page';
    pageEl.dataset.page = String(page);
    pageEl.style.width = size.width + 'px';
    pageEl.style.height = size.height + 'px';
    pageEl.style.marginBottom = PAGE_GAP + 'px';
    const overlay = document.createElement('div');
    overlay.className = OVERLAY_CLASS;
    pageEl.append(overlay);
    state.pages.set(page, pageEl);
    created += 1;
  }
  const top = spacerElement('top');
  const bottom = spacerElement('bottom');
  top.style.height = Math.max(0, state.offsets[first - 1] ?? 0) + 'px';
  bottom.style.height =
    Math.max(0, (state.offsets[count] ?? 0) - (state.offsets[last] ?? 0)) + 'px';
  const sameRange = state.windowStart === first && state.windowEnd === last;
  if (!sameRange || !sequenceMatches(first, last)) {
    const fragment = document.createDocumentFragment();
    fragment.append(top);
    for (let page = first; page <= last; page += 1) {
      const pageEl = state.pages.get(page);
      if (pageEl) {
        fragment.append(pageEl);
      }
    }
    fragment.append(bottom);
    pagesEl.replaceChildren(fragment);
  }
  state.windowStart = first;
  state.windowEnd = last;
  return created;
}

function sequenceMatches(first: number, last: number): boolean {
  const children = pagesEl.children;
  const expected = last - first + 3;
  if (children.length !== expected) {
    return false;
  }
  if (children[0] !== state.spacerTop || children[expected - 1] !== state.spacerBottom) {
    return false;
  }
  for (let offset = 0; offset <= last - first; offset += 1) {
    if (children[offset + 1] !== state.pages.get(first + offset)) {
      return false;
    }
  }
  return true;
}
