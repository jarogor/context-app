import { status, viewer, pagesEl } from './dom';
import { loadEngine, openDocument } from './engine';
import {
  finishGesture,
  handlePagesClick,
  handlePagesPointerDown,
  handlePointerDown,
  handlePointerMove,
  handleSelectionChange,
  handleSelectionOrGesture,
  handleSelectionPointer,
} from './gestures';
import { closeNoteMenu, redrawAllNotes, startMove, startResize, stopEditing } from './note-ops';
import { noteById } from './notes';
import { decodeBase64, parseIncoming, post } from './protocol';
import { isTextEntry, matchBinding, postHotkey } from './hotkeys';
import {
  layoutPages,
  naturalPageSize,
  offsetOfPage,
  releaseWindowPages,
  repaintDirtyPages,
  reportState,
  resizePages,
  scheduleWindowRefresh,
  settleRender,
  wakeViewerScroll,
  warmWindowPages,
} from './render';
import { centerHorizontally, gotoNote, gotoPage, handleScroll, pageAtTop, pageToEdge, scrollToFraction } from './navigation';
import { LIST_PADDING_TOP, PAGE_GAP, pageAtOffset } from './list';
import { applyReaderTheme } from './theme';
import { state } from './state';
import { clampTextSelection, endTextSelection } from './text-selection';
import { gotoSearchHit, resetSearchTexts, searchBook, stepSearch } from './search';
import { setViewerLocale, viewerText } from './locale';
import { readBookmarksFromBytes } from './bookmarks';
import { resolveBookmarkNames } from './bookmark-names';
import { pageComponentNames } from './djvm';
import { resetThumbs, resetThumbsQueued, sendThumbs } from './thumbs';

async function openBook(data: string, position: number, zoomValue: number): Promise<void> {
  status.textContent = viewerText('opening');
  status.hidden = false;
  pagesEl.replaceChildren();
  state.rendered.clear();
  state.pending.clear();
  resetSearchTexts();
  resetThumbs();
  state.doc?.free();
  state.doc = null;
  try {
    const bytes = decodeBase64(data);
    state.bytes = bytes;
    state.module = await loadEngine();
    state.doc = openDocument(state.module, bytes);
    state.pageCount = state.doc.page_count();
    state.naturalSizes = new Array(state.pageCount);
    const firstPage = state.doc.page(0);
    try {
      state.defaultSize = naturalPageSize(firstPage);
    } finally {
      firstPage.free();
    }
    state.naturalSizes[0] = state.defaultSize;
    state.initialZoom = Number(zoomValue) || 100;
    state.zoom = state.initialZoom;
    layoutPages();
    scheduleWindowRefresh();
    status.hidden = true;
    scrollToFraction(position);
    centerHorizontally();
    state.currentPage = pageAtTop();
    reportState();
    warmWindowPages();
    post({
      type: 'bookmarks',
      value: resolveBookmarkNames(readBookmarksFromBytes(bytes), pageComponentNames(bytes)),
    });
  } catch (error) {
    status.textContent = viewerText('openFailed') + error;
    post({ type: 'error', message: String(error) });
  }
}

function applyZoom(value: number): void {
  if (!state.doc) {
    return;
  }
  const next = Number(value) || 100;
  if (next === state.zoom) {
    return;
  }
  const centerY = viewer.scrollTop + viewer.clientHeight / 2;
  const anchorPage = pageAtOffset(Math.max(0, centerY - LIST_PADDING_TOP));
  const anchorTop = offsetOfPage(anchorPage);
  const anchorHeight = Math.max(1, offsetOfPage(anchorPage + 1) - anchorTop - PAGE_GAP);
  const fraction = Math.max(0, Math.min(1, (centerY - anchorTop) / anchorHeight));
  state.zoom = next;
  releaseWindowPages();
  resizePages();
  const newTop = offsetOfPage(anchorPage);
  const newHeight = Math.max(1, offsetOfPage(anchorPage + 1) - newTop - PAGE_GAP);
  viewer.scrollTop = newTop + newHeight * fraction - viewer.clientHeight / 2;
  state.lastViewerWidth = viewer.clientWidth;
  state.lastViewerHeight = viewer.clientHeight;
  settleRender();
  reportState();
}

function handleRatioChange(): void {
  const ratio = window.devicePixelRatio || 1;
  if (ratio === state.lastRatio) {
    return;
  }
  state.lastRatio = ratio;
  releaseWindowPages();
  scheduleWindowRefresh();
}

let resizeTimer: ReturnType<typeof setTimeout> | null = null;

function handleViewerResize(): void {
  if (
    viewer.clientWidth === state.lastViewerWidth &&
    viewer.clientHeight === state.lastViewerHeight
  ) {
    return;
  }
  state.lastViewerWidth = viewer.clientWidth;
  state.lastViewerHeight = viewer.clientHeight;
  state.resizePending = true;
  if (resizeTimer !== null) {
    clearTimeout(resizeTimer);
  }
  resizeTimer = setTimeout(() => {
    resizeTimer = null;
    state.resizePending = false;
    scheduleWindowRefresh();
  }, 150);
}

async function handleMessage(event: MessageEvent): Promise<void> {
  const message = parseIncoming(event.data);
  if (!message) {
    return;
  }
  switch (message.type) {
    case 'open':
      await openBook(message.data, message.position, message.zoom);
      break;
    case 'zoom':
      applyZoom(message.value);
      break;
    case 'goto': {
      closeNoteMenu();
      stopEditing();
      const value = message.value || {};
      let anchor: { page?: number } | null = null;
      if (typeof value.anchor === 'string') {
        try {
          anchor = JSON.parse(value.anchor) as { page?: number };
        } catch (error) {
          anchor = null;
        }
      }
      if (typeof value.noteId === 'string' && value.noteId) {
        if (anchor && anchor.page) {
          gotoPage(anchor.page);
        }
        gotoNote(value.noteId);
      } else if (typeof value.page === 'number') {
        gotoPage(value.page);
      } else if (anchor && anchor.page) {
        gotoPage(anchor.page);
      }
      break;
    }
    case 'note-menu-action': {
      const value = message.value || {};
      if (value.action === 'cancel') {
        stopEditing();
        post({ type: 'note-edit-end' });
        break;
      }
      const note = value.noteId ? noteById(state.notes, value.noteId) : null;
      closeNoteMenu();
      if (!note) {
        break;
      }
      if (value.action === 'move') {
        startMove(note);
      } else if (value.action === 'resize') {
        startResize(note, state.notes);
      }
      break;
    }
    case 'notes':
      state.notes = message.value;
      redrawAllNotes(state.notes);
      break;
    case 'tool':
      closeNoteMenu();
      stopEditing();
      state.tool = message.value;
      document.body.dataset.tool = state.tool.type;
      break;
    case 'reader-theme': {
      const applied = applyReaderTheme(message.value);
      state.readerTheme = applied.theme;
      state.paintKey = applied.paintKey;
      state.pageColors = applied.pageColors;
      repaintDirtyPages();
      redrawAllNotes(state.notes);
      break;
    }
    case 'show':
      wakeViewerScroll();
      scheduleWindowRefresh();
      break;
    case 'search':
      await searchBook(message.value.query ?? '', {
        caseSensitive: message.value.caseSensitive,
        wholeWord: message.value.wholeWord,
      });
      break;
    case 'search-goto':
      gotoSearchHit(message.value.index ?? 0);
      break;
    case 'search-step':
      stepSearch(message.value.delta === -1 ? -1 : 1);
      break;
    case 'hotkey-bindings':
      state.bindings = message.value;
      break;
    case 'command':
      runCommand(message.value.id ?? '');
      break;
    case 'reader-locale':
      setViewerLocale(message.value);
      status.textContent = viewerText('opening');
      break;
    case 'thumbs-reset':
      void resetThumbsQueued();
      break;
    case 'thumbs':
      void sendThumbs(message.value.pages ?? [], message.value.width ?? 96);
      break;
  }
}

function bindEvents(): void {
  viewer.addEventListener('scroll', handleScroll, { passive: true });
  pagesEl.addEventListener('pointerup', handleSelectionPointer);
  viewer.addEventListener('mouseup', handleSelectionOrGesture);
  viewer.addEventListener('pointerdown', handlePointerDown);
  pagesEl.addEventListener('pointerdown', handlePagesPointerDown);
  pagesEl.addEventListener('pointermove', handlePointerMove);
  pagesEl.addEventListener('pointerup', finishGesture);
  pagesEl.addEventListener('pointercancel', finishGesture);
  pagesEl.addEventListener('pointerup', endTextSelection);
  pagesEl.addEventListener('pointercancel', endTextSelection);
  viewer.addEventListener('mouseup', endTextSelection);
  document.addEventListener('selectionchange', clampTextSelection);
  document.addEventListener('selectionchange', handleSelectionChange);
  pagesEl.addEventListener('click', handlePagesClick);
  addEventListener('keydown', handleKeyDown);
  addEventListener('resize', handleRatioChange);
  addEventListener('resize', handleViewerResize);
  new ResizeObserver(() => {
    if (viewer.clientWidth > 0 && viewer.clientHeight > 0) {
      handleViewerResize();
    }
  }).observe(viewer);
}

function handleKeyDown(event: KeyboardEvent): void {
  if (!state.doc || event.defaultPrevented || event.isComposing || isTextEntry(event.target)) {
    return;
  }
  const binding = matchBinding(state.bindings, event);
  if (!binding) {
    return;
  }
  event.preventDefault();
  postHotkey(binding.id);
}

function runCommand(id: string): void {
  if (!state.doc) {
    return;
  }
  switch (id) {
    case 'reader.screen.next':
      viewer.scrollTop = viewer.scrollTop + viewer.clientHeight;
      handleScroll();
      break;
    case 'reader.screen.prev':
      viewer.scrollTop = Math.max(0, viewer.scrollTop - viewer.clientHeight);
      handleScroll();
      break;
    case 'reader.book.start':
      pageToEdge('start');
      break;
    case 'reader.book.end':
      pageToEdge('end');
      break;
  }
}

function start(): void {
  state.lastRatio = window.devicePixelRatio || 1;
  state.lastViewerWidth = viewer.clientWidth;
  state.lastViewerHeight = viewer.clientHeight;
  bindEvents();
  addEventListener('message', (event) => {
    void handleMessage(event);
  });
  post({ type: 'capabilities', value: { zoom: true, pages: true, selection: true, thumbnails: true, bookmarks: true } });
  post({ type: 'ready' });
}

start();
