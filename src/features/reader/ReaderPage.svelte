<script lang="ts">
  import { t } from '@context/i18n';
  import { onMount, untrack } from 'svelte';
  import { Button, EmptyState, ErrorState, Icon, Progress, Spinner } from '@context/ui';
  import ProjectContent from './ProjectContent.svelte';
  import {
    formatFromPath,
    openBookFile,
    selectProjectPlugin,
    type ProjectSelection,
  } from './reader';
  import {
    DEFAULT_READER_FONT,
    DEFAULT_READER_THEME,
    type ReaderFontId,
    type ReaderThemeId,
  } from '@context/ui';
  import type { Note, NoteColor, NoteTool, NoteType, ShapeKind } from '../notes/notes';
  import { logEvent } from '../../shared/app-log';
  import { DEFAULT_NOTE_TOOL } from '../notes/notes';
  import NoteColorMenu from '../notes/NoteColorMenu.svelte';
  import NoteMenu from '../notes/NoteMenu.svelte';
  import NoteTextEditor from './NoteTextEditor.svelte';
  import FootnoteMenu from '../notes/FootnoteMenu.svelte';
  import {
    DEFAULT_SEARCH_OPTIONS,
    EMPTY_SEARCH_STATE,
    stepSearchIndex,
    withSearchIndex,
    type SearchOptions,
    type SearchPlace,
    type SearchPreview,
    type SearchState,
  } from './search-state';
  import { createSearchScheduler, SEARCH_MIN_LENGTH } from './search-scheduler';
  import type { ProjectSearchResult } from './project-protocol';
  import type { QuoteAnchor } from './reader/anchor';
  import { canStepPage, clampPage, pageProgress } from './reader/page-state';
  import { createZoomCoalescer, nextZoom, type ZoomDirection } from './zoom';
  import { hotkeys } from '../hotkeys';
  import { pushDismissLayer } from '../hotkeys/dismiss-layer';
  import {
    emptyProperties,
    mergeFileAnnotations,
    type FileAnnotation,
    type FileAnnotationBatch,
    type FileBookmark,
    type FileChapter,
    type FilePropertiesSnapshot,
  } from './file-properties';
  import type { ProjectFootnote, ProjectThumbnail } from './project-protocol';
  import {
  forgetThumbsCache,
  loadCachedProperties,
  saveCachedProperties,
} from './file-properties-cache';
  import { normalizeBookmarks } from './file-properties';

  interface Props {
    path: string;
    title: string;
    initialZoom?: number;
    initialPosition?: number;
    visible?: boolean;
    onScreen?: boolean;
    panel?: 'books' | 'notes' | 'properties' | 'search' | null;
    notes?: Note[];
    tool?: NoteTool;
    readerTheme?: ReaderThemeId;
    readerFont?: ReaderFontId;
    onStateChange?: (state: { zoom: number; position: number }) => void;
    onFooter?: (snapshot: FooterSnapshot) => void;
    onQuote?: (anchor: QuoteAnchor, color: NoteColor) => void;
    onTextNote?: (anchor: QuoteAnchor, text: string, color: NoteColor) => void;
    onEditNoteText?: (noteId: string, text: string, color: NoteColor) => void;
    onShape?: (anchor: QuoteAnchor, shape: ShapeKind, geometry: string, color: NoteColor) => void;
    onRepoint?: () => void;
    onNoteClick?: (noteId: string) => void;
    onAnnotationClick?: (annotationId: string) => void;
    onPlaceNote?: (noteId: string, anchor: QuoteAnchor, geometry?: string) => void;
    onProperties?: (snapshot: FilePropertiesSnapshot) => void;
    onPress?: () => void;
  }

  export interface FooterSnapshot {
    project: boolean;
    projectZoom: boolean;
    projectPages: boolean;
    flowing: boolean;
    page: number | null;
    pageCount: number | null;
    zoom: number;
    minZoom: number;
    maxZoom: number;
    progress: number;
    searchOpen: boolean;
    searchQuery: string;
    searchState: SearchState;
    searchOptions: SearchOptions;
    searchHits: SearchPreview[];
    searchPlaces: SearchPlace[];
    searchBusy: boolean;
    searchError: string | null;
  }

  let {
    path,
    title,
    initialZoom = 100,
    initialPosition = 0,
    visible = true,
    onScreen = visible,
    panel = null,
    notes = [],
    tool = DEFAULT_NOTE_TOOL,
    readerTheme = DEFAULT_READER_THEME,
    readerFont = DEFAULT_READER_FONT,
    onStateChange,
    onFooter,
    onQuote,
    onTextNote,
    onEditNoteText,
    onShape,
    onRepoint,
    onNoteClick,
    onAnnotationClick,
    onPlaceNote,
    onProperties,
    onPress,
  }: Props = $props();

  const TEXT_MIN_ZOOM = 60;
  const TEXT_MAX_ZOOM = 220;
  const PAGE_MIN_ZOOM = 5;
  const PAGE_MAX_ZOOM = 1000;

  let project: ProjectSelection | null = $state(null);
  let loading = $state(true);
  let error: string | null = $state(null);
  let unsupported = $state(false);
  let unavailable = $state(false);
  let zoom = $state(untrack(() => initialZoom));
  let appliedZoom = $state(untrack(() => initialZoom));
  let pluginZoomTaken = $state(false);
  let progress = $state(untrack(() => initialPosition));
  let projectZoom = $state(true);
  let projectPages = $state(false);
  let flowing = $state(false);
  let projectFootnote = $state<ProjectFootnote | null>(null);
  let loadProgress = $state<number | null>(null);
  const minZoom = $derived(projectPages ? PAGE_MIN_ZOOM : TEXT_MIN_ZOOM);
  const maxZoom = $derived(projectPages ? PAGE_MAX_ZOOM : TEXT_MAX_ZOOM);
  let projectPage = $state<number | null>(null);
  let projectPageCount = $state<number | null>(null);
  let projectContent:
    | {
        gotoPage: (page: number) => void;
        gotoChapter: (index: number) => void;
        gotoAnchor: (anchor: string, noteId?: string) => void;
        noteMenuAction: (noteId: string, action: 'move' | 'resize' | 'cancel') => void;
        clearSelection: () => void;
        closeFootnote: () => void;
        search: (query: string, options?: SearchOptions) => void;
        gotoSearchHit: (index: number) => void;
        stepSearch: (delta: 1 | -1) => void;
        sendCommand: (id: string) => void;
        requestThumbs: (pages: number[], width: number) => void;
        analyzeAnnotations: () => void;
        stopAnnotations: () => void;
        resetThumbs: () => void;
      }
    | undefined = $state();
  let pendingAnchor: QuoteAnchor | null = $state(null);
  let menuPosition: { x: number; y: number } | null = $state(null);
  let noteMenu: {
    noteId: string;
    noteType: NoteType;
    left: number;
    top: number;
    bottom: number;
  } | null = $state(null);
  let noteEditing = $state(false);
  let pendingTextAnchor: QuoteAnchor | null = $state(null);

  let pendingTextPoint: { x: number; y: number } | null = $state(null);
  let editingTextNote:
    | {
        noteId: string;
        text: string;
        color: NoteColor;
        point: { x: number; y: number } | null;
      }
    | null = $state(null);
  let readerArea: HTMLDivElement | undefined = $state();
  let readerAreaWidth = $state(0);
  let readerAreaHeight = $state(0);
  const readerAreaRect = $derived.by(() => {
    void readerAreaWidth;
    void readerAreaHeight;
    const box = readerArea?.getBoundingClientRect();
    return box
      ? { left: box.left, top: box.top, width: box.width, height: box.height }
      : null;
  });
  let searchOpen = $state(false);
  let searchQuery = $state('');
  let searchState: SearchState = $state(EMPTY_SEARCH_STATE);
  let searchBusy = $state(false);
  let searchError: string | null = $state(null);
  let searchOptions: SearchOptions = $state({ ...DEFAULT_SEARCH_OPTIONS });
  let searchHits: SearchPreview[] = $state([]);
  let searchPlaces: SearchPlace[] = $state([]);
  let properties: FilePropertiesSnapshot = $state(emptyProperties());
  let shownAnnotations: string[] = $state([]);

  function quoteMenuStyle(): string {
    const width = readerAreaWidth;
    const height = readerAreaHeight;
    const menuWidth = 132;
    const menuHeight = 40;
    const x = Math.max(8, Math.min(menuPosition?.x ?? 0, Math.max(8, width - menuWidth - 8)));
    const preferred = (menuPosition?.y ?? 0) + 6;
    const y =
      height > 0 && preferred + menuHeight > height
        ? Math.max(8, (menuPosition?.y ?? 0) - menuHeight - 6)
        : preferred;
    return `left: ${x}px; top: ${y}px;`;
  }

  const zoomApply = createZoomCoalescer((value) => {
    appliedZoom = value;
  });

  function reportState() {
    onStateChange?.({ zoom, position: progress });
  }

  function goToPage(page: number) {
    projectContent?.gotoPage(clampPage(page, projectPageCount));
  }

  function stepPage(delta: number) {
    if (projectPage !== null && canStepPage(projectPage, projectPageCount, delta)) {
      projectContent?.gotoPage(projectPage + delta);
    }
  }

  function toggleSearch() {
    searchOpen = !searchOpen;
    if (!searchOpen) {
      resetSearch();
    }
  }

  $effect(() => {
    if (!searchOpen) {
      return;
    }
    return pushDismissLayer(() => {
      searchOpen = false;
      resetSearch();
    });
  });

  $effect(() => {
    if (!pendingAnchor) {
      return;
    }
    return pushDismissLayer(dismissProjectMenu);
  });

  $effect(() => {
    if (!menuPosition || !pendingAnchor) {
      return;
    }
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest('[data-testid="quote-menu"]')) {
        return;
      }
      dismissProjectMenu();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  });

  let lastPanel = $state(untrack(() => panel));
  $effect(() => {
    const current = panel;
    if (current === lastPanel) {
      return;
    }
    lastPanel = current;
    noteMenu = null;
    dismissProjectMenu();
  });

  $effect(() => {
    if (!noteMenu) {
      return;
    }
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest('[data-testid="note-menu"]')) {
        return;
      }
      closeNoteMenu();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  });

  $effect(() => {
    if (!noteEditing) {
      return;
    }
    return pushDismissLayer(cancelNoteEditing);
  });

  $effect(() => {
    if (!noteEditing) {
      return;
    }
    const onClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) {
        return;
      }
      if (
        target.closest('[data-testid="project-reading"]') ||
        target.closest('[data-testid="note-menu"]')
      ) {
        return;
      }
      cancelNoteEditing();
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  });

  $effect(() => {
    if (!noteMenu) {
      return;
    }
    return pushDismissLayer(closeNoteMenu);
  });

  $effect(() => {
    if (!pendingTextAnchor && !editingTextNote) {
      return;
    }
    return pushDismissLayer(() => {
      if (pendingTextAnchor) {
        pendingTextAnchor = null;
      }
      if (editingTextNote) {
        editingTextNote = null;
      }
    });
  });

  const searchScheduler = createSearchScheduler({
    run: (needle) => applySearch(needle),
    onReset: () => clearSearchResults(),
  });

  function clearSearchResults() {
    searchState = EMPTY_SEARCH_STATE;
    searchHits = [];
    searchPlaces = [];
    searchBusy = false;
    projectContent?.search('');
  }

  function resetSearch() {
    searchScheduler.cancel();
    searchQuery = '';
    searchError = null;
    clearSearchResults();
  }

  function changeSearch(query: string) {
    searchQuery = query;
    searchError = null;
    searchScheduler.change(query);
  }

  function changeSearchOptions(next: SearchOptions) {
    searchOptions = next;
    const needle = searchQuery.trim();
    if (needle.length < SEARCH_MIN_LENGTH) {
      return;
    }
    searchScheduler.cancel();
    applySearch(needle);
  }

  function applySearch(needle: string) {
    if (projectContent) {
      searchBusy = true;
      searchState = EMPTY_SEARCH_STATE;
      searchHits = [];
      searchPlaces = [];
      projectContent.search(needle, searchOptions);
      return;
    }
    searchBusy = true;
  }

  function stepSearch(delta: 1 | -1) {
    if (searchScheduler.flush()) {
      return;
    }
    const next = stepSearchIndex(searchState, delta);
    if (next === null) {
      return;
    }
    searchState = withSearchIndex(searchState, next);
    projectContent?.stepSearch(delta);
  }

  function handleProjectSearch(result: ProjectSearchResult) {
    if (result.query.trim() !== searchQuery.trim()) {
      return;
    }
    searchBusy = false;
    searchHits = result.hits ?? [];
    searchPlaces = (result.places ?? []).map((place) => ({
      page: place.page,
      percent: place.percent,
    }));
    searchState = {
      total: result.total,
      index: result.index,
      truncated: result.truncated === true,
    };
  }

  export function goToSearchHit(index: number) {
    searchState = withSearchIndex(searchState, index);
    projectContent?.gotoSearchHit(index);
  }

  let searchAreaReady = $state(false);
  $effect(() => {
    const ready = projectContent !== undefined;
    if (!ready || searchAreaReady) {
      return;
    }
    untrack(() => {
      searchAreaReady = true;
      if (searchQuery.trim().length < SEARCH_MIN_LENGTH) {
        return;
      }
      applySearch(searchQuery.trim());
    });
  });

  function confirmProjectQuote(color: NoteColor) {
    const anchor = pendingAnchor;
    dismissProjectMenu();
    if (anchor) {
      onQuote?.(anchor, color);
    }
  }

  function dismissProjectMenu() {
    pendingAnchor = null;
    menuPosition = null;
  }

  function closeNoteMenu() {
    noteMenu = null;
  }

  function runNoteMenuAction(action: 'move' | 'resize') {
    const menu = noteMenu;
    noteMenu = null;
    if (menu) {
      noteEditing = true;
      projectContent?.noteMenuAction(menu.noteId, action);
    }
  }

  function cancelNoteEditing() {
    if (!noteEditing) {
      return;
    }
    noteEditing = false;
    projectContent?.noteMenuAction('', 'cancel');
  }

  function finishNoteEditing() {
    noteEditing = false;
  }

  function startEditNoteText() {
    const menu = noteMenu;
    noteMenu = null;
    if (menu) {
      openNoteTextEditor(menu.noteId, { x: menu.left, y: menu.top });
    }
  }

  function openNoteTextEditor(noteId: string, at?: { x: number; y: number }) {
    const note = notes.find((candidate) => candidate.id === noteId);
    if (!note || note.type !== 'text') {
      return;
    }
    editingTextNote = {
      noteId: note.id,
      text: note.text,
      color: note.color,
      point: at ? areaPoint(at) : null,
    };
  }

  function areaPoint(at: { x: number; y: number }): { x: number; y: number } {
    const box = readerArea?.getBoundingClientRect();
    if (!box) {
      return at;
    }
    return { x: box.left + at.x, y: box.top + at.y };
  }

  function commitEditNoteText(text: string, color: NoteColor) {
    const editing = editingTextNote;
    editingTextNote = null;
    if (editing) {
      onEditNoteText?.(editing.noteId, text, color);
    }
  }

  function cancelEditNoteText() {
    editingTextNote = null;
  }

  function startTextCard(anchor: QuoteAnchor, point?: { x: number; y: number }) {
    pendingTextAnchor = anchor;
    pendingTextPoint = point ?? null;
  }

  function commitTextCard(text: string, color: NoteColor) {
    const anchor = pendingTextAnchor;
    pendingTextAnchor = null;
    pendingTextPoint = null;
    if (anchor) {
      onTextNote?.(anchor, text, color);
    }
  }

  function cancelTextCard() {
    pendingTextAnchor = null;
    pendingTextPoint = null;
  }

  async function load(value: string) {
    loading = true;
    error = null;
    unsupported = false;
    unavailable = false;
    project = null;
    const format = formatFromPath(value);
    properties = {
      ...emptyProperties(format),
      flowing: false,
    };
    try {
      if (!format) {
        unsupported = true;
        return;
      }
      const selection = await selectProjectPlugin(value);
      if (selection) {
        project = selection;
        await applyCachedProperties(value);
      } else {
        unsupported = true;
      }
    } catch (e) {
      unavailable = true;
      error = String(e);
      void logEvent({
        message: `Книга не открыта: ${String(e)}`,
        severity: 'error',
        source: 'reader',
      }).catch(() => undefined);
    } finally {
      loading = false;
    }
  }

  async function applyCachedProperties(value: string) {
    const cached = await loadCachedProperties(value);
    if (!cached) {
      return;
    }
    properties = {
      ...properties,
      bookmarks: normalizeBookmarks(cached.bookmarks),
      bookmarksSupported: true,
      pageCount: cached.pageCount ?? properties.pageCount,
      thumbs: { ...properties.thumbs, ...cached.thumbs },
      annotations: cached.annotations,
      annotationsSupported: cached.annotations.length > 0 || properties.annotationsSupported,
      annotationsDone: cached.annotations.length > 0,
      annotationsProcessed: cached.annotations.length > 0 ? (cached.pageCount ?? 0) : 0,
      annotationsTotal: cached.pageCount,
      annotationsCached: cached.annotations.length > 0,
    };
  }

  function changeZoom(direction: ZoomDirection) {
    pluginZoomTaken = true;
    zoom = nextZoom(zoom, direction, minZoom, maxZoom);
    reportState();
    zoomApply.request(zoom);
  }

  function recheck() {
    void load(path);
  }

  async function openFile() {
    error = null;
    try {
      await openBookFile(path);
    } catch (e) {
      error = String(e);
      void logEvent({
        message: `Файл книги не открыт программой: ${String(e)}`,
        severity: 'error',
        source: 'reader',
      }).catch(() => undefined);
    }
  }

  onMount(() => {
    void load(path);
  });

  export function footerSnapshot(): FooterSnapshot {
    return {
      project: project !== null,
      projectZoom,
      projectPages,
      flowing,
      page: projectPage,
      pageCount: projectPageCount,
      zoom,
      minZoom,
      maxZoom,
      progress,
      searchOpen,
      searchQuery,
      searchState,
      searchOptions,
      searchHits,
      searchPlaces,
      searchBusy,
      searchError,
    };
  }

  export function changeFooterZoom(direction: ZoomDirection) {
    changeZoom(direction);
  }

  export function setFooterZoom(value: number) {
    if (!Number.isFinite(value)) {
      return;
    }
    pluginZoomTaken = true;
    zoom = Math.max(minZoom, Math.min(maxZoom, Math.round(value)));
    reportState();
    zoomApply.request(zoom);
  }

  export function openFooterSearch() {
    if (!searchOpen) {
      toggleSearch();
    }
  }

  export function closeFooterSearch() {
    if (searchOpen) {
      toggleSearch();
    }
  }

  export function setFooterSearchQuery(query: string) {
    changeSearch(query);
  }

  export function setFooterSearchOptions(options: SearchOptions) {
    changeSearchOptions(options);
  }

  export function runFooterSearch(query: string, options: SearchOptions) {
    searchScheduler.cancel();
    searchQuery = query;
    searchError = null;
    searchOptions = options;
    const needle = query.trim();
    if (needle.length < SEARCH_MIN_LENGTH) {
      clearSearchResults();
      return;
    }
    applySearch(needle);
  }

  export function stepFooterSearch(delta: 1 | -1) {
    stepSearch(delta);
  }

  export function stepFooterPage(delta: number) {
    stepPage(delta);
  }

  export function gotoFooterPage(page: number) {
    goToPage(page);
  }

  export function toggleFooterSearch() {
    toggleSearch();
  }
  const readerReady = $derived(projectContent !== undefined);

  function scrollScreen(direction: 1 | -1) {
    if (projectContent) {
      projectContent.sendCommand(direction > 0 ? 'reader.screen.next' : 'reader.screen.prev');
      return;
    }
  }

  function scrollEdge(edge: 'start' | 'end') {
    if (projectContent) {
      projectContent.sendCommand(edge === 'start' ? 'reader.book.start' : 'reader.book.end');
      return;
    }
  }

  const READER_HOTKEYS = {
    'reader.search': () => {
      if (!readerReady) {
        return false;
      }
      if (!searchOpen) {
        toggleSearch();
      }
      return true;
    },
    'reader.search.next': () => {
      if (!readerReady) {
        return false;
      }
      if (!searchOpen) {
        toggleSearch();
        return true;
      }
      stepSearch(1);
      return true;
    },
    'reader.search.prev': () => {
      if (!readerReady || !searchOpen) {
        return false;
      }
      stepSearch(-1);
      return true;
    },
    'reader.zoom.in': () => {
      if (!readerReady) {
        return false;
      }
      changeZoom(1);
      return true;
    },
    'reader.zoom.out': () => {
      if (!readerReady) {
        return false;
      }
      changeZoom(-1);
      return true;
    },
    'reader.screen.next': () => {
      if (!readerReady) {
        return false;
      }
      scrollScreen(1);
      return true;
    },
    'reader.screen.prev': () => {
      if (!readerReady) {
        return false;
      }
      scrollScreen(-1);
      return true;
    },
    'reader.book.start': () => {
      if (!readerReady) {
        return false;
      }
      scrollEdge('start');
      return true;
    },
    'reader.book.end': () => {
      if (!readerReady) {
        return false;
      }
      scrollEdge('end');
      return true;
    },
  } as const;

  $effect(() => {
    if (!visible) {
      return;
    }
    return hotkeys.register('reader', READER_HOTKEYS);
  });

  $effect(() => {
    const snapshot = footerSnapshot();
    untrack(() => onFooter?.(snapshot));
  });

  $effect(() => {
    const value = properties;
    const shown = shownAnnotations;
    untrack(() => onProperties?.({ ...value, shownAnnotations: shown }));
  });

  export function goToChapter(chapter: FileChapter) {
    projectContent?.gotoChapter(chapter.index);
  }

  export function goToFilePage(page: number) {
    goToPage(page);
  }

  export function goToBookmark(bookmark: FileBookmark) {
    if (bookmark.page !== null) {
      goToPage(bookmark.page);
    }
  }

  export function requestThumbs(pages: number[], width: number) {
    projectContent?.requestThumbs(pages, width);
  }

  export function analyzeAnnotations() {
    if (!project) {
      return;
    }
    properties = { ...properties, annotationsDone: false, annotationsError: '' };
    projectContent?.analyzeAnnotations();
  }

  export function stopAnnotations() {
    projectContent?.stopAnnotations();
  }

  export function toggleAnnotation(annotation: FileAnnotation, shown: boolean) {
    shownAnnotations = shown
      ? [...shownAnnotations.filter((id) => id !== annotation.id), annotation.id]
      : shownAnnotations.filter((id) => id !== annotation.id);
  }

  export function showOnlyAnnotation(annotation: FileAnnotation) {
    shownAnnotations = [annotation.id];
  }

  export async function regenerateThumbs() {
    properties = { ...properties, thumbs: {}, thumbsEpoch: properties.thumbsEpoch + 1 };
    await forgetThumbsCache(path);
    projectContent?.resetThumbs();
  }

  function handleFileAnnotations(batch: FileAnnotationBatch) {
    properties = {
      ...properties,
      annotations: mergeFileAnnotations(properties.annotations, batch),
      annotationsDone: batch.done,
      annotationsError: batch.error,
      annotationsProcessed: batch.processed,
      annotationsTotal: batch.total,
    };
    if (batch.done) {
      void saveCachedProperties(path, {
        annotations: { annotations: properties.annotations },
      });
    }
  }

  let thumbQueue: ProjectThumbnail[] = [];
  let thumbSaveTimer: ReturnType<typeof setTimeout> | null = null;

  function flushThumbQueue() {
    thumbSaveTimer = null;
    const batch = thumbQueue;
    thumbQueue = [];
    if (batch.length === 0) {
      return;
    }
    void saveCachedProperties(path, { thumbs: batch });
  }

  function handleThumbs(thumbnails: ProjectThumbnail[]) {
    if (thumbnails.length === 0) {
      return;
    }
    const thumbs = { ...properties.thumbs };
    for (const thumbnail of thumbnails) {
      thumbs[thumbnail.page] = thumbnail.dataUrl;
    }
    properties = { ...properties, thumbs };
    thumbQueue.push(...thumbnails);
    if (thumbSaveTimer === null) {
      thumbSaveTimer = setTimeout(flushThumbQueue, 600);
    }
  }

  export function goto(note: Note) {
    noteMenu = null;
    if (project) {
      projectContent?.gotoAnchor(note.anchor, note.id);
    }
  }
</script>

<div class="flex min-h-0 flex-1 flex-col">
  <div class="min-h-0 flex-1 overflow-hidden">
    {#if loading}
      <div
        class="flex h-full items-center justify-center gap-2 text-base-content/70"
        data-testid="reader-loading"
      >
        <Spinner />
        <span>{t('app.reader.opening')}</span>
      </div>
    {:else if unavailable}
      <div class="mx-auto max-w-[35rem] p-6" data-testid="reader-unavailable">
        <EmptyState
        icon="book"
        title={title}
        description={t('app.reader.unavailable.description')}
      >
          {#snippet action()}
            <div class="flex flex-wrap justify-center gap-2">
              <Button variant="primary" onclick={recheck}>
                <Icon name="refresh" />
                {t('app.reader.recheck')}
              </Button>
              {#if onRepoint}
                <Button variant="secondary" onclick={onRepoint}>
                  <Icon name="folder" />
                  {t('app.reader.pointFile')}
                </Button>
              {/if}
            </div>
          {/snippet}
        </EmptyState>
      </div>
    {:else if unsupported}
      <div class="mx-auto max-w-[35rem] p-6">
        <EmptyState
          icon="book"
          title={t('app.reader.formatUnsupported.title')}
          description={t('app.reader.formatUnsupported.description')}
        >
          {#snippet action()}
            <Button variant="secondary" onclick={openFile}>{t('app.reader.open')}</Button>
          {/snippet}
        </EmptyState>
      </div>
    {:else if error}
      <div class="mx-auto max-w-[35rem] p-6 text-center" data-testid="reader-error">
        <ErrorState message={t('app.reader.openFailed')} />
      </div>
    {:else if project}
      <div
        class="relative h-full w-full"
        bind:this={readerArea}
        bind:clientWidth={readerAreaWidth}
        bind:clientHeight={readerAreaHeight}
      >
        {#if loadProgress !== null}
          <div
            class="pointer-events-none absolute inset-x-0 top-0 z-20"
            data-testid="reader-load-progress"
          >
            <Progress value={loadProgress} />
          </div>
        {/if}
        <ProjectContent
          bind:this={projectContent}
          pluginId={project.pluginId}
          {path}
          {title}
          zoom={appliedZoom}
          initialPosition={initialPosition}
          {notes}
          {tool}
          {readerTheme}
          {readerFont}
          flowing={project.flowing}
          visible={onScreen}
          onCapabilities={(value) => {
            projectZoom = value.zoom !== false;
            projectPages = value.pages === true;
            flowing = value.flowing === true;
            properties = {
              ...properties,
              thumbnails: value.thumbnails === true,
              annotationsSupported: value.annotations === true,
              bookmarksSupported: value.bookmarks === true,
            };
          }}
          onLoadProgress={(value) => (loadProgress = value)}
          onState={(value) => {
            projectPage = value.page;
            projectPageCount = value.pages;
            if (value.pages !== null && value.pages !== properties.pageCount) {
              properties = { ...properties, pageCount: value.pages };
            }
            if (value.pages && value.page) {
              progress = pageProgress(value.page, value.pages);
            }
            if (!pluginZoomTaken && typeof value.zoom === 'number' && value.zoom > 0) {
              pluginZoomTaken = true;
              if (value.zoom !== zoom) {
                zoom = value.zoom;
                appliedZoom = value.zoom;
              }
            }
            reportState();
          }}
          onProgress={(value) => {
            progress = value;
            reportState();
          }}
          onSelection={(anchor, position) => {
            pendingAnchor = anchor;
            menuPosition = position;
          }}
          onSelectionCleared={dismissProjectMenu}
          onTextPoint={(anchor, _color, point) => startTextCard(anchor, point)}
          onShape={(anchor, shape, geometry, color) =>
            onShape?.(anchor, shape, geometry, color)}
          onNoteClick={(noteId) => onNoteClick?.(noteId)}
          onAnnotationClick={(annotationId) => onAnnotationClick?.(annotationId)}
          onNoteMenu={(menu) => (noteMenu = menu)}
          onNoteMenuClose={closeNoteMenu}
          onNoteEditEnd={finishNoteEditing}
          onPlaceNote={(noteId, anchor, geometry) => onPlaceNote?.(noteId, anchor, geometry)}
          onError={() => (unavailable = true)}
          onPress={() => onPress?.()}
          onSearch={handleProjectSearch}
          onHotkey={(actionId) => hotkeys.handleViewerAction(actionId)}
          onBookmarks={(bookmarks) => {
            properties = {
              ...properties,
              bookmarks,
              pageCount: projectPageCount ?? properties.pageCount,
            };
            void saveCachedProperties(path, {
              properties: { bookmarks, pageCount: projectPageCount ?? properties.pageCount },
            });
          }}
          onThumbs={handleThumbs}
          onFileAnnotations={handleFileAnnotations}
          shownAnnotations={shownAnnotations}
          fileAnnotations={properties.annotations}
          onFootnote={(footnote) => (projectFootnote = footnote)}
          onContents={(chapters) => (properties = { ...properties, chapters })}
        />
        {#if projectFootnote}
          <FootnoteMenu
            html={projectFootnote.html}
            at={{
              left: projectFootnote.left,
              top: projectFootnote.top,
              bottom: projectFootnote.bottom,
            }}
            area={{ width: readerAreaWidth, height: readerAreaHeight }}
            onGoto={() => {
              projectContent?.gotoAnchor(`#${projectFootnote?.anchor ?? ''}`);
              projectFootnote = null;
            }}
            onClose={() => {
              projectFootnote = null;
              projectContent?.closeFootnote();
            }}
          />
        {/if}
        {#if noteMenu}
          <NoteMenu
            type={noteMenu.noteType}
            quote={notes.find((note) => note.id === noteMenu?.noteId)?.quote ?? ''}
            at={{ left: noteMenu.left, top: noteMenu.top, bottom: noteMenu.bottom }}
            area={{ width: readerAreaWidth, height: readerAreaHeight }}
            onMove={() => runNoteMenuAction('move')}
            onResize={() => runNoteMenuAction('resize')}
            onEditText={startEditNoteText}
            onClose={closeNoteMenu}
          />
        {/if}
        {#if menuPosition && pendingAnchor}
          
          <div
            class="absolute z-[var(--layer-popup)] flex items-center"
            data-testid="quote-menu"
            style={quoteMenuStyle()}
          >
            <NoteColorMenu
              labelPrefix={t('app.reader.note.createPrefix')}
              onpick={confirmProjectQuote}
              class="overlay-surface"
            />
          </div>
        {/if}
        {#if pendingTextAnchor}
          <NoteTextEditor
            initialColor={tool.color}
            point={pendingTextPoint}
            area={readerAreaRect}
            {readerTheme}
            onConfirm={commitTextCard}
            onCancel={cancelTextCard}
          />
        {/if}
        {#if editingTextNote}
          <NoteTextEditor
            initialText={editingTextNote.text}
            initialColor={editingTextNote.color}
            point={editingTextNote.point}
            area={readerAreaRect}
            {readerTheme}
            onConfirm={commitEditNoteText}
            onCancel={cancelEditNoteText}
          />
        {/if}
      </div>
    {/if}
  </div>
</div>
