import { pagesEl, viewer } from './dom';
import { reportState, scheduleWindowRefresh } from './render';
import { showMoveGuide } from './note-ops';
import { editor } from './editing-state';
import { state } from './state';
import { flashNote } from './flash';

export function pageAtTop(): number {
  const top = viewer.scrollTop;
  let result = 1;
  for (const node of pagesEl.children) {
    const pageEl = node as HTMLElement;
    const offset = pageEl.offsetTop;
    if (offset <= top + 8) {
      result = Number(pageEl.dataset.page);
    } else {
      break;
    }
  }
  return result;
}

export function pageIndexAtOffset(top: number): number {
  let result = 0;
  for (let index = 0; index < pagesEl.children.length; index += 1) {
    const pageEl = pagesEl.children[index] as HTMLElement;
    if (pageEl.offsetTop <= top) {
      result = index;
    } else {
      break;
    }
  }
  return result;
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
    scheduleWindowRefresh();
    if (editor.moveGuide) {
      showMoveGuide();
    }
  });
}

export function scrollToFraction(percent: number): void {
  const max = viewer.scrollHeight - viewer.clientHeight;
  viewer.scrollTop = max * (Math.max(0, Math.min(100, percent)) / 100);
}

export function gotoPage(page: number): void {
  const target = Math.max(1, Math.min(state.pageCount, Math.trunc(page)));
  const pageEl = pagesEl.children[target - 1] as HTMLElement | undefined;
  if (pageEl) {
    pageEl.scrollIntoView({ block: 'start' });
    state.currentPage = target;
    reportState();
    scheduleWindowRefresh();
  }
}

export function pageToEdge(edge: 'start' | 'end'): void {
  const max = viewer.scrollHeight - viewer.clientHeight;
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
  const target = element.classList.contains('note-shape')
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
