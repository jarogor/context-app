
import { chaptersEl, scrollProgress, scrollRoot, status } from './dom';
import { applyReaderTheme, bookStyle, CHAPTER_CLASS, forceRepaint } from './document';
import {
  createAnchor,
  chapterTextOf,
  offsetsFromRange,
  parseAnchor,
  rangeFromOffsets,
  resolveAnchorRange,
  type QuoteAnchor,
} from './anchor';
import { clearNoteMarks, highlightTextRange } from './highlight';
import {
  NOTE_OVERLAY_CLASS,
  clearNoteOverlays,
  parseGeometry,
  renderShape,
  renderTextCard,
  serializeGeometry,
} from './overlay';
import { chapterAt, charOffset, clamp01, pointFraction, rangeHandleRect } from './geometry';
import { applyZoom } from './zoom-anchor';
import { anchorTarget, parseBookLink } from './book-link';
import {
  FOOTNOTE_BACK_CLASS,
  bookFootnote,
  footnoteContentHtml,
  installFootnoteReturns,
} from './footnote';
import { clearSelectionLayer, renderSelection, selectionStyleOf } from './selection';
import { flashNote } from './flash';
import {
  clearSearchHighlights,
  highlightSearchHits,
  SEARCH_ACTIVE_CLASS,
} from './search-mark';
import { searchBook, type SearchHit, type SearchOptions } from './search';
import { setViewerLocale, viewerText } from './locale';
import { NOTE_CLASS, FOOTNOTE_FLASH_CLASS } from './document';
import { decodeText, parseIncoming, post, type ViewerBinding, type ViewerNote, type ViewerTool } from './protocol';

const state = {
  chapters: [] as { title?: string | null; html: string }[],
  notes: [] as ViewerNote[],
  tool: { type: 'quote', shape: 'line', color: 'yellow' } as ViewerTool,
  zoom: 100,
  progress: 0,
  hits: [] as SearchHit[],
  activeHit: null as number | null,
  query: '',
  bindings: [] as ViewerBinding[],
  selectionStyle: selectionStyleOf({}),
  opened: false,
  title: '',
  theme: null as import('./document').ReaderThemeMessage | null,
};

function bookDocument(): Document {
  return chaptersEl.ownerDocument;
}

function chapterSection(index: number): Element | null {
  return chaptersEl.querySelector(`.${CHAPTER_CLASS}[data-chapter="${index}"]`);
}

function chapterSections(): Element[] {
  return Array.from(chaptersEl.querySelectorAll(`.${CHAPTER_CLASS}`));
}

function resolveQuotePlace(
  anchor: QuoteAnchor,
): { section: Element; range: Range; start: number; end: number } | null {
  if (anchor.kind !== 'text') {
    return null;
  }
  const section = chapterSection(anchor.chapter);
  if (section) {
    const resolved = resolveAnchorRange(section, anchor);
    if (resolved) {
      return { section, range: resolved.range, start: resolved.start, end: resolved.end };
    }
  }
  for (const candidate of chapterSections()) {
    if (candidate === section) {
      continue;
    }
    const resolved = resolveAnchorRange(candidate, anchor);
    if (resolved) {
      return { section: candidate, range: resolved.range, start: resolved.start, end: resolved.end };
    }
  }
  return null;
}

function applyTool(): void {
  const body = bookDocument().body;
  body.dataset.tool = state.tool.type;
}

function highlightNote(note: ViewerNote, anchorOverride?: QuoteAnchor): void {
  const anchor = anchorOverride ?? parseAnchor(note.anchor ?? '');
  if (!anchor || note.type !== 'quote') {
    return;
  }
  const place = resolveQuotePlace(anchor);
  if (!place) {
    return;
  }
  highlightTextRange(
    place.section,
    place.start,
    place.end,
    NOTE_CLASS,
    note.id,
    note.color ?? 'yellow',
  );
}

function drawOverlay(note: ViewerNote, anchorOverride?: QuoteAnchor, geometryOverride?: string): void {
  const anchor = anchorOverride ?? parseAnchor(note.anchor ?? '');
  if (!anchor) {
    return;
  }
  const section = chapterSection(anchor.chapter);
  if (!section) {
    return;
  }
  const placed = { ...note, anchor: JSON.stringify(anchor) } as Parameters<typeof renderTextCard>[1];
  if (note.type === 'text') {
    renderTextCard(section, placed);
  } else if (note.type === 'shape') {
    renderShape(section, { ...placed, geometry: geometryOverride ?? note.geometry });
  }
}

function clearNote(noteId: string): void {
  const doc = bookDocument();
  clearNoteMarks(doc, `mark.${NOTE_CLASS}[data-note-id="${noteId}"]`);
  clearNoteOverlays(doc, `.${NOTE_OVERLAY_CLASS}[data-note-id="${noteId}"]`);
}

function drawNotes(): void {
  const doc = bookDocument();
  clearNoteMarks(doc, `mark.${NOTE_CLASS}`);
  clearNoteOverlays(doc, `.${NOTE_OVERLAY_CLASS}`);
  for (const note of state.notes) {
    if (note.type === 'quote' || note.type === undefined) {
      highlightNote(note);
    } else {
      drawOverlay(note);
    }
  }
}

function syncNotes(previous: ViewerNote[]): void {
  const current = new Map(state.notes.map((note) => [note.id, note]));
  for (const note of previous) {
    if (!current.has(note.id)) {
      clearNote(note.id);
    }
  }
  for (const note of state.notes) {
    const was = previous.find((candidate) => candidate.id === note.id);
    const unchanged =
      was !== undefined &&
      was.type === note.type &&
      was.anchor === note.anchor &&
      was.color === note.color;
    if (unchanged) {
      continue;
    }
    clearNote(note.id);
    if (note.type === 'quote' || note.type === undefined) {
      highlightNote(note);
    } else {
      drawOverlay(note);
    }
  }
}

function scrollToTarget(target: number, margin: number): void {
  const root = scrollRoot();
  const height = root.clientHeight;
  const top = Math.max(0, target - margin);
  const visible = top >= root.scrollTop && top <= root.scrollTop + height - margin;
  if (visible) {
    return;
  }
  const distance = Math.abs(top - root.scrollTop);
  root.scrollTo({ top, behavior: distance > height * 1.5 ? 'auto' : 'smooth' });
}

function gotoPercent(percent: number): void {
  const root = scrollRoot();
  const max = root.scrollHeight - root.clientHeight;
  if (max > 0) {
    root.scrollTo({ top: max * (Math.max(0, Math.min(100, percent)) / 100) });
  }
}

function gotoAnchor(note: ViewerNote): void {
  const anchor = parseAnchor(note.anchor ?? '');
  const quote = anchor ? resolveQuotePlace(anchor) : null;
  const section = quote?.section ?? (anchor ? chapterSection(anchor.chapter) : null);
  if (anchor?.kind === 'point' && section) {
    const rect = section.getBoundingClientRect();
    scrollToTarget(rect.top + scrollRoot().scrollTop, 120);
  } else if (quote) {
    const target = quote.range.getBoundingClientRect().top + scrollRoot().scrollTop;
    scrollToTarget(target, 80);
  } else if (anchor && anchor.percent > 0) {
    gotoPercent(anchor.percent);
  }
  flashNote(bookDocument, note.id);
}

function gotoChapter(index: number): void {
  const section = chapterSection(index);
  if (!section) {
    return;
  }
  const target = section.getBoundingClientRect().top + scrollRoot().scrollTop;
  scrollToTarget(target, 80);
  reportProgress();
}

function highlightSearch(): void {
  const doc = bookDocument();
  clearSearchHighlights(doc);
  const active = state.activeHit === null ? null : state.hits[state.activeHit];
  if (!active) {
    return;
  }
  const section = chapterSection(active.chapter);
  if (section) {
    highlightSearchHits(section, [active], active.start);
  }
}

function selectSearchHit(next: number): void {
  state.activeHit = next;
  highlightSearch();
  const hit = state.hits[next];
  const section = chapterSection(hit.chapter);
  const active = section?.querySelector(`mark.${SEARCH_ACTIVE_CLASS}`);
  if (!active) {
    return;
  }
  const target = active.getBoundingClientRect().top + scrollRoot().scrollTop;
  scrollToTarget(target, 120);
}

function reportSearch(): void {
  post({
    type: 'search',
    value: {
      query: state.query,
      total: state.hits.length,
      index: state.activeHit,
      truncated: false,
      hits: state.hits.map((hit) => hit.preview),
      places: state.hits.map((hit) => ({ page: null, percent: hitPercent(hit) })),
    },
  });
}

function searchBookContent(query: string, options: SearchOptions = {}): void {
  state.query = query.trim();
  if (!state.query) {
    state.hits = [];
    state.activeHit = null;
    clearSearchHighlights(bookDocument());
    post({ type: 'search', value: { query: '', total: 0, index: null, hits: [], places: [] } });
    return;
  }
  const result = searchBook(chapterSections(), state.query, chapterTextOf, undefined, options);
  state.hits = result.hits;
  state.activeHit = null;
  highlightSearch();
  post({
    type: 'search',
    value: {
      query: state.query,
      total: result.hits.length,
      index: null,
      truncated: result.truncated,
      hits: result.hits.map((hit) => hit.preview),
      places: result.hits.map((hit) => ({ page: null, percent: hitPercent(hit) })),
    },
  });
}

function hitPercent(hit: SearchHit): number | null {
  let total = 0;
  let before = 0;
  for (const section of chapterSections()) {
    const chapter = Number((section as HTMLElement).dataset.chapter ?? '-1');
    const raw = chapterTextOf(section) ?? '';
    if (chapter < hit.chapter) {
      before += raw.length;
    }
    total += raw.length;
  }
  if (total <= 0) {
    return null;
  }
  return Math.max(0, Math.min(100, ((before + hit.start) / total) * 100));
}

function gotoSearchHit(index: number): void {
  if (state.hits.length === 0) {
    return;
  }
  const next = Math.max(0, Math.min(state.hits.length - 1, index));
  selectSearchHit(next);
  reportSearch();
}

function stepSearch(delta: number): void {
  if (state.hits.length === 0) {
    return;
  }
  const next =
    state.activeHit === null
      ? (delta > 0 ? 0 : state.hits.length - 1)
      : (state.activeHit + delta + state.hits.length) % state.hits.length;
  selectSearchHit(next);
  reportSearch();
}

function reportProgress(): void {
  state.progress = scrollProgress();
  post({ type: 'progress', value: state.progress });
}

function openBook(chapters: { title?: string | null; html: string }[], position: number): void {
  state.chapters = chapters;
  const doc = bookDocument();
  let style = doc.getElementById('context-book-style') as HTMLStyleElement | null;
  if (!style) {
    style = doc.createElement('style');
    style.id = 'context-book-style';
    doc.head.appendChild(style);
  }
  style.textContent = bookStyle();
  chaptersEl.innerHTML = chapters
    .map(
      (chapter, index) =>
        `<section class="${CHAPTER_CLASS}" data-chapter="${index}">${chapter.html}</section>`,
    )
    .join('\n');
  if (state.theme) {
    applyReaderTheme(bookDocument().documentElement, state.theme);
  }
  state.opened = true;
  status.hidden = true;
  applyTool();
  drawNotes();
  if (position > 0) {
    gotoPercent(position);
  }
  installFootnoteReturns(bookDocument());
  reportProgress();
  post({ type: 'state', value: { page: null, pages: null } });
  post({
    type: 'contents',
    value: chapters.map((chapter, index) => ({
      index,
      title: chapter.title ?? `Глава ${index + 1}`,
    })),
  });
  post({
    type: 'capabilities',
    value: { zoom: true, pages: false, selection: true, flowing: true },
  });
}

function applyToolMessage(tool: ViewerTool): void {
  state.tool = tool;
  applyTool();
}

function handleMessage(event: MessageEvent): void {
  const message = parseIncoming(event.data);
  if (!message) {
    return;
  }
  switch (message.type) {
    case 'open': {
      const content = JSON.parse(decodeText(message.data)) as {
        title?: string;
        chapters?: { title?: string | null; html: string }[];
      };
      state.title = String(content.title ?? '');
      state.zoom = message.zoom;
      applyZoom(bookDocument(), message.zoom);
      openBook(content.chapters ?? [], message.position);
      break;
    }
    case 'zoom':
      state.zoom = message.value;
      applyZoom(bookDocument(), message.value);
      clearSelectionLayer(bookDocument());
      break;
    case 'goto': {
      const value = message.value;
      if (value.noteId) {
        const note = state.notes.find((candidate) => candidate.id === value.noteId);
        if (note) {
          gotoAnchor(note);
        }
      } else if (typeof value.chapter === 'number') {
        gotoChapter(value.chapter);
      } else if (typeof value.page === 'number') {
        gotoChapter(value.page);
      } else if (value.anchor) {
        gotoAnchor({ id: '', type: 'quote', anchor: value.anchor, quote: '', color: 'yellow' });
      }
      break;
    }
    case 'note-menu-action':
      if (message.value.action === 'cancel') {
        cancelNoteEditing();
        break;
      }
      runNoteMenuAction(message.value.noteId, message.value.action);
      break;
    case 'notes': {
      const previous = state.notes;
      state.notes = message.value;
      if (previous.length === 0) {
        drawNotes();
      } else {
        syncNotes(previous);
      }
      break;
    }
    case 'tool':
      applyToolMessage(message.value);
      break;
    case 'reader-theme': {
      const previousFont = state.theme?.fontId ?? state.theme?.font ?? '';
      const nextFont = message.value.fontId ?? message.value.font ?? '';
      const progress = state.progress;
      state.theme = message.value;
      applyReaderTheme(bookDocument().documentElement, message.value);
      state.selectionStyle = selectionStyleOf(message.value.tokens ?? {});
      if (previousFont !== nextFont) {
        const root = scrollRoot();
        const max = root.scrollHeight - root.clientHeight;
        if (max > 0) {
          root.scrollTop = (max * Math.max(0, Math.min(100, progress))) / 100;
        }
      }
      break;
    }
    case 'reader-locale':
      setViewerLocale(message.value);
      break;
    case 'show':
      forceRepaint(bookDocument().documentElement);
      reportProgress();
      break;
    case 'footnote-close':
      openFootnoteMarker = null;
      break;
    case 'clear-selection': {
      const doc = bookDocument();
      doc.getSelection()?.removeAllRanges();
      clearSelectionLayer(doc);
      break;
    }
    case 'search':
      searchBookContent(message.value.query, {
        caseSensitive: message.value.caseSensitive,
        wholeWord: message.value.wholeWord,
      });
      break;
    case 'search-goto':
      gotoSearchHit(message.value.index);
      break;
    case 'search-step':
      stepSearch(message.value.delta < 0 ? -1 : 1);
      break;
    case 'hotkey-bindings':
      state.bindings = message.value;
      break;
    case 'command':
      runCommand(message.value.id);
      break;
    default:
      break;
  }
}

function runCommand(id: string): void {
  switch (id) {
    case 'reader.screen.next':
      scrollRoot().scrollTop += scrollRoot().clientHeight;
      reportProgress();
      break;
    case 'reader.screen.prev':
      scrollRoot().scrollTop = Math.max(0, scrollRoot().scrollTop - scrollRoot().clientHeight);
      reportProgress();
      break;
    case 'reader.book.start':
      scrollRoot().scrollTop = 0;
      reportProgress();
      break;
    case 'reader.book.end':
      scrollRoot().scrollTop = scrollRoot().scrollHeight;
      reportProgress();
      break;
    default:
      break;
  }
}

function handleKeyDown(event: KeyboardEvent): void {
  if (event.defaultPrevented || event.isComposing) {
    return;
  }
  const target = event.target as HTMLElement | null;
  if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) {
    return;
  }
  const binding = state.bindings.find(
    (item) =>
      (item.code ?? '') === event.code &&
      Boolean(item.ctrl) === event.ctrlKey &&
      Boolean(item.alt) === event.altKey &&
      Boolean(item.shift) === event.shiftKey &&
      Boolean(item.meta) === event.metaKey,
  );
  if (!binding) {
    return;
  }
  event.preventDefault();
  post({ type: 'hotkey', value: { id: binding.id } });
}

function handleSelectionEnd(): void {
  const doc = bookDocument();
  const selection = doc.getSelection();
  renderSelection(
    doc,
    selection && !selection.isCollapsed && selection.rangeCount > 0
      ? selection.getRangeAt(0)
      : null,
    state.selectionStyle,
  );
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
    post({ type: 'selection-cleared' });
    return;
  }
  const range = selection.getRangeAt(0);
  const elementOf = (node: Node | null) =>
    node ? (node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement) : null;
  const start = elementOf(range.startContainer)?.closest(`.${CHAPTER_CLASS}`);
  const end = elementOf(range.endContainer)?.closest(`.${CHAPTER_CLASS}`);
  if (!start || start !== end) {
    post({ type: 'selection-cleared' });
    return;
  }
  const offsets = offsetsFromRange(start, range);
  const quote = range.toString().replace(/\s+/g, ' ').trim();
  if (!offsets || !quote) {
    post({ type: 'selection-cleared' });
    return;
  }
  const rect = range.getBoundingClientRect();
  const height = scrollRoot().scrollHeight;
  const percent =
    height > 0 ? Math.max(0, Math.min(100, ((rect.top + scrollRoot().scrollTop) / height) * 100)) : 0;
  const chapter = Number((start as HTMLElement).dataset.chapter ?? '0');
  const anchor = createAnchor({
    chapter: Number.isFinite(chapter) ? chapter : 0,
    start: offsets.start,
    end: offsets.end,
    quote,
    percent,
    page: null,
  });
  const rects = range.getClientRects();
  const endRect = rects.length > 0 ? rects[rects.length - 1] : rect;
  post({
    type: 'selection',
    value: {
      anchor,
      x: Math.max(8, Math.min(endRect.right, window.innerWidth - 180)),
      y: Math.max(8, endRect.bottom + 6),
    },
  });
}

function percentAt(clientY: number): number {
  const height = scrollRoot().scrollHeight;
  return height > 0
    ? Math.max(0, Math.min(100, ((clientY + scrollRoot().scrollTop) / height) * 100))
    : 0;
}

let openFootnoteMarker: Element | null = null;

function handleClick(event: MouseEvent): void {
  const target = event.target as Element | null;
  const link = target?.closest?.('a[href]') as HTMLAnchorElement | null;
  if (link) {
    event.preventDefault();
    const doc = bookDocument();
    if (link.classList.contains(FOOTNOTE_BACK_CLASS)) {
      const id = (link.getAttribute('href') ?? '').replace(/^#/, '');
      const source = anchorTarget(doc, id);
      if (source) {
        scrollToTarget(
          source.getBoundingClientRect().top + scrollRoot().scrollTop,
          120,
        );
        source.classList.add(FOOTNOTE_FLASH_CLASS);
        setTimeout(() => source.classList.remove(FOOTNOTE_FLASH_CLASS), 600);
      }
      return;
    }
    const parsed = parseBookLink(link.getAttribute('href'));
    if (parsed.kind === 'anchor' && parsed.anchor) {
      const footnote = bookFootnote(link, doc);
      if (footnote) {
        if (openFootnoteMarker === link) {
          openFootnoteMarker = null;
          post({ type: 'footnote-close' });
          return;
        }
        openFootnoteMarker = link;
        const rect = link.getBoundingClientRect();
        post({
          type: 'footnote',
          value: {
            html: footnoteContentHtml(footnote.target),
            anchor: footnote.anchor,
            left: rect.left,
            top: rect.top,
            bottom: rect.bottom,
          },
        });
        return;
      }
      const goal = anchorTarget(doc, parsed.anchor);
      if (goal) {
        scrollToTarget(goal.getBoundingClientRect().top + scrollRoot().scrollTop, 120);
      }
      return;
    }
    if (parsed.kind === 'external') {
      post({ type: 'open-link', value: { href: parsed.href } });
    }
    return;
  }
  const element = target?.closest?.(`mark.${NOTE_CLASS}, .${NOTE_OVERLAY_CLASS}`) as Element | null;
  const noteId = (element as HTMLElement | null)?.dataset.noteId;
  if (noteId && resizeEditing) {
    return;
  }
  if (!noteId) {
    cancelNoteEditing();
    post({ type: 'note-menu-close' });
    return;
  }
  if (noteId && element) {
    const shape = element.querySelector('line,rect,ellipse');
    const rect = (shape ?? element).getBoundingClientRect();
    post({ type: 'note-click', value: { noteId } });
    post({
      type: 'note-menu',
      value: {
        noteId,
        noteType:
          state.notes.find((note) => note.id === noteId)?.type ?? 'quote',
        left: rect.left,
        top: rect.bottom,
        bottom: rect.bottom,
      },
    });
  }
}

function beginResizeDrag(event: MouseEvent): boolean {
  const target = event.target as Element | null;
  const handle = target?.closest?.('[data-note-handle]') as Element | null;
  if (!resizeEditing || !handle) {
    return false;
  }
  event.preventDefault();
  const edge = handle.getAttribute('data-note-handle') === 'start' ? 'start' : 'end';
  const doc = bookDocument();
  const move = (moveEvent: MouseEvent) => {
    const editing = resizeEditing;
    if (!editing) {
      return;
    }
    const section = chapterSection(editing.anchor.chapter);
    if (!section) {
      return;
    }
    const point = offsetAtPoint(section, moveEvent.clientX, moveEvent.clientY);
    if (point === null) {
      return;
    }
    let start = editing.anchor.start;
    let end = editing.anchor.end;
    if (edge === 'start') {
      start = Math.max(0, Math.min(point, end - 1));
    } else {
      end = Math.max(start + 1, point);
    }
    const range = rangeFromOffsets(section, start, end);
    const quote = range ? range.toString().replace(/\s+/g, ' ').trim() : editing.anchor.quote;
    resizeEditing = {
      ...editing,
      anchor: createAnchor({ ...editing.anchor, start, end, quote }),
    };
    const note = state.notes.find((candidate) => candidate.id === editing.noteId);
    if (note) {
      clearNote(note.id);
      highlightNote(note, resizeEditing.anchor);
    }
    renderResizeHandles();
  };
  const up = () => {
    doc.removeEventListener('mousemove', move);
    doc.removeEventListener('mouseup', up);
    removeEventListener('mousemove', move);
    removeEventListener('mouseup', up);
    finishResize();
  };
  doc.addEventListener('mousemove', move);
  doc.addEventListener('mouseup', up);
  addEventListener('mousemove', move);
  addEventListener('mouseup', up);
  return true;
}

function handlePointerDown(event: MouseEvent): void {
  if (beginResizeDrag(event)) {
    return;
  }
  if (resizeEditing) {
    event.preventDefault();
    return;
  }
  if (state.tool.type !== 'text' && state.tool.type !== 'shape') {
    return;
  }
  const target = event.target as Element | null;
  if (target?.closest?.(`mark.${NOTE_CLASS}, .${NOTE_OVERLAY_CLASS}`)) {
    return;
  }
  const section = chapterAt(bookDocument(), event.clientX, event.clientY);
  if (!section) {
    return;
  }
  const point = pointFraction(section, event.clientX, event.clientY);
  const chapter = Number((section as HTMLElement).dataset.chapter ?? '0');
  const anchor = createAnchor({
    kind: 'point',
    chapter: Number.isFinite(chapter) ? chapter : 0,
    x: point.x,
    y: point.y,
    percent: percentAt(event.clientY),
  });
  if (state.tool.type === 'text') {
    post({
      type: 'text-point',
      value: { anchor, color: state.tool.color, x: event.clientX, y: event.clientY },
    });
    return;
  }
  const start = point;
  let end = point;
  const move = (moveEvent: MouseEvent) => {
    end = pointFraction(section, moveEvent.clientX, moveEvent.clientY);
  };
  const up = () => {
    window.removeEventListener('mousemove', move);
    window.removeEventListener('mouseup', up);
    const moved = Math.abs(end.x - start.x) > 0.005 || Math.abs(end.y - start.y) > 0.005;
    if (!moved) {
      return;
    }
    post({
      type: 'shape',
      value: {
        anchor,
        shape: state.tool.shape,
        geometry: serializeGeometry({ x1: start.x, y1: start.y, x2: end.x, y2: end.y }),
        color: state.tool.color,
      },
    });
  };
  window.addEventListener('mousemove', move);
  window.addEventListener('mouseup', up);
}

let scrollFrame: number | null = null;
let resizeTimer: ReturnType<typeof setTimeout> | null = null;
let resizing = false;

function scheduleScrollRefresh(): void {
  if (resizing || scrollFrame !== null) {
    return;
  }
  scrollFrame = requestAnimationFrame(() => {
    scrollFrame = null;
    reportProgress();
  });
}

function handleViewerResize(): void {
  resizing = true;
  if (resizeTimer !== null) {
    clearTimeout(resizeTimer);
  }
  resizeTimer = setTimeout(() => {
    resizeTimer = null;
    const root = scrollRoot();
    const max = root.scrollHeight - root.clientHeight;
    if (max > 0) {
      root.scrollTop = (max * Math.max(0, Math.min(100, state.progress))) / 100;
    }
    resizing = false;
    reportProgress();
  }, 150);
}

let resizeEditing: { noteId: string; anchor: QuoteAnchor; marker: Element | null } | null = null;

function clearResizeHandles(): void {
  for (const handle of Array.from(bookDocument().querySelectorAll('.context-note-handle'))) {
    handle.remove();
  }
}

function renderResizeHandles(): void {
  clearResizeHandles();
  const editing = resizeEditing;
  const anchor = editing?.anchor;
  const section = anchor ? chapterSection(anchor.chapter) : null;
  if (!editing || !anchor || !section) {
    return;
  }
  const startRange = rangeFromOffsets(
    section,
    Math.max(0, anchor.start),
    Math.max(0, anchor.start + 1),
  );
  const endRange = rangeFromOffsets(section, Math.max(0, anchor.end - 1), Math.max(0, anchor.end));
  const startRect = rangeHandleRect(section, startRange, 'start');
  const endRect = rangeHandleRect(section, endRange, 'end');
  if (!startRect || !endRect) {
    return;
  }
  const doc = bookDocument();
  for (const [edge, rect] of [
    ['start', startRect],
    ['end', endRect],
  ] as const) {
    const handle = doc.createElement('div');
    handle.className = 'context-note-handle';
    handle.dataset.noteHandle = edge;
    const scroll = scrollRoot();
    const bounds = section.getBoundingClientRect();
    handle.style.left = `${rect.x + (edge === 'start' ? bounds.left : bounds.left + rect.width)}px`;
    handle.style.top = `${rect.y + bounds.top + rect.height / 2 + scroll.scrollTop}px`;
    doc.body.appendChild(handle);
  }
}

function runNoteMenuAction(noteId: string, action: string): void {
  const note = state.notes.find((candidate) => candidate.id === noteId);
  if (!note || action !== 'resize') {
    return;
  }
  const anchor = editingAnchorOf(note);
  if (!anchor) {
    return;
  }
  resizeEditing = { noteId, anchor, marker: null };
  renderResizeHandles();
}

function editingAnchorOf(note: ViewerNote): QuoteAnchor | null {
  const anchor = parseAnchor(note.anchor ?? '');
  if (!anchor) {
    return null;
  }
  const place = resolveQuotePlace(anchor);
  if (!place) {
    return anchor;
  }
  const chapter = Number((place.section as HTMLElement).dataset.chapter ?? anchor.chapter);
  return createAnchor({
    ...anchor,
    chapter: Number.isFinite(chapter) ? chapter : anchor.chapter,
    start: place.start,
    end: place.end,
    quote: place.range.toString().replace(/\s+/g, ' ').trim() || anchor.quote,
  });
}

function cancelNoteEditing(): void {
  if (!resizeEditing) {
    return;
  }
  resizeEditing = null;
  clearResizeHandles();
  post({ type: 'note-edit-end' });
}

function nearestTextPoint(
  section: Element,
  clientX: number,
  clientY: number,
): { node: Text; offset: number } | null {
  const walker = (section.ownerDocument ?? document).createTreeWalker(section, NodeFilter.SHOW_TEXT);
  let best: { node: Text; vertical: number; horizontal: number } | null = null;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node as Text;
    if (text.data.trim().length === 0) {
      continue;
    }
    const range = (section.ownerDocument ?? document).createRange();
    range.selectNodeContents(text);
    const bounds = range.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) {
      continue;
    }
    const vertical =
      clientY < bounds.top ? bounds.top - clientY : clientY > bounds.bottom ? clientY - bounds.bottom : 0;
    const horizontal =
      clientX < bounds.left ? bounds.left - clientX : clientX > bounds.right ? clientX - bounds.right : 0;
    if (
      !best ||
      vertical < best.vertical ||
      (vertical === best.vertical && horizontal < best.horizontal)
    ) {
      best = { node: text, vertical, horizontal };
    }
  }
  if (!best) {
    return null;
  }
  const range = (section.ownerDocument ?? document).createRange();
  range.selectNodeContents(best.node);
  const bounds = range.getBoundingClientRect();
  const ratio = bounds.width > 0 ? (clientX - bounds.left) / bounds.width : 0;
  return {
    node: best.node,
    offset: Math.max(0, Math.min(best.node.data.length, Math.round(ratio * best.node.data.length))),
  };
}

function offsetAtPoint(section: Element, clientX: number, clientY: number): number | null {
  const doc = bookDocument() as Document & {
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
  };
  const caret = doc.caretRangeFromPoint;
  if (typeof caret !== 'function') {
    return null;
  }
  const range = caret.call(doc, clientX, clientY);
  if (!range) {
    return null;
  }
  const element = (node: Node) =>
    node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
  if (element(range.startContainer)?.closest(`.${CHAPTER_CLASS}`) !== section) {
    return null;
  }
  if (range.startContainer.nodeType === Node.TEXT_NODE) {
    return charOffset(section, range.startContainer, range.startOffset);
  }
  const nearest = nearestTextPoint(section, clientX, clientY);
  return nearest ? charOffset(section, nearest.node, nearest.offset) : null;
}

function finishResize(): void {
  const editing = resizeEditing;
  resizeEditing = null;
  clearResizeHandles();
  if (editing) {
    post({
      type: 'place-note',
      value: {
        noteId: editing.noteId,
        anchor: editing.anchor,
      },
    });
  }
  post({ type: 'note-edit-end' });
}

function start(): void {
  status.textContent = viewerText('opening');
  addEventListener('scroll', scheduleScrollRefresh, { passive: true });
  document.addEventListener('mouseup', handleSelectionEnd);
  document.addEventListener('mousedown', handlePointerDown);
  document.addEventListener('selectionchange', () => {
    const selection = bookDocument().getSelection();
    const range =
      selection && !selection.isCollapsed && selection.rangeCount > 0
        ? selection.getRangeAt(0)
        : null;
    renderSelection(bookDocument(), range, state.selectionStyle);
    if (!range) {
      post({ type: 'selection-cleared' });
    }
  });
  chaptersEl.addEventListener('click', handleClick);
  addEventListener('keydown', handleKeyDown);
  addEventListener('resize', handleViewerResize);
  addEventListener('message', handleMessage);
  document.body.dataset.tool = state.tool.type;
  post({ type: 'capabilities', value: { zoom: true, pages: false, selection: true, flowing: true } });
  post({ type: 'ready' });
}

start();

export { chapterTextOf, rangeFromOffsets, rangeHandleRect, clamp01, charOffset, parseGeometry };
export type { ViewerNote };
