import { viewer } from './dom';
import {
  currentListHeight,
  notifyScrolling,
  offsetOfPage,
  reportState,
  scheduleWindowRefresh,
} from './render';
import { pageAtOffset } from './list';
import { showMoveGuide } from './note-ops';
import { editor } from './editing-state';
import { state } from './state';
import { flashNote } from './flash';

export function pageAtTop(): number {
  return pageAtOffset(viewer.scrollTop);
}

export function handleScroll(): void {
  if (!state.doc || state.scrollScheduled || state.resizePending) {
    return;
  }
  state.scrollScheduled = true;
  requestAnimationFrame(() => {
    state.scrollScheduled = false;
    const page = pageAtTop();
    if (page !== state.currentPage) {
      state.currentPage = page;
    }
    reportState();
    notifyScrolling();
    if (editor.moveGuide) {
      showMoveGuide();
    }
  });
}

export function scrollToFraction(percent: number): void {
  const max = currentListHeight() - viewer.clientHeight;
  viewer.scrollTop = max * (Math.max(0, Math.min(100, percent)) / 100);
}

export function centerHorizontally(): void {
  const max = viewer.scrollWidth - viewer.clientWidth;
  viewer.scrollLeft = max > 0 ? Math.round(max / 2) : 0;
}

export function gotoPage(page: number): void {
  const target = Math.max(1, Math.min(state.pageCount, Math.trunc(page)));
  viewer.scrollTop = offsetOfPage(target);
  state.currentPage = target;
  scheduleWindowRefresh();
  reportState();
}

export function pageToEdge(edge: 'start' | 'end'): void {
  const max = currentListHeight() - viewer.clientHeight;
  viewer.scrollTop = edge === 'start' ? 0 : Math.max(0, max);
  const page = pageAtTop();
  if (page !== state.currentPage) {
    state.currentPage = page;
  }
  reportState();
  scheduleWindowRefresh();
}

export function gotoNote(noteId: string | undefined, attempt = 0): void {
  if (!noteId) {
    return;
  }
  const element = document.querySelector(`[data-note-id="${noteId}"]`);
  const pageEl = element ? (element.closest('.page') as HTMLElement | null) : null;
  if (!element || !pageEl) {
    if (attempt < 40) {
      setTimeout(() => gotoNote(noteId, attempt + 1), 50);
    }
    return;
  }
  const viewerBounds = viewer.getBoundingClientRect();
  const target =
    element.classList.contains('note-shape')
      ? element.querySelector('line,rect,ellipse') || element
      : element;
  const bounds = target.getBoundingClientRect();
  const offset = Math.round(bounds.height);
  const delta = bounds.top - viewerBounds.top - offset;
  if (delta !== 0) {
    viewer.scrollTop += delta;
  }
  const page = Number(pageEl.dataset.page);
  if (Number.isFinite(page)) {
    state.currentPage = page;
    reportState();
  }
  scheduleWindowRefresh();
  flashNote(noteId);
}

export { flashNote } from './flash';
