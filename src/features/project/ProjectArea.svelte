<script lang="ts">
  import { untrack } from 'svelte';
  import { t } from '@context/i18n';
  import ProjectTabPage, { type TabReader } from './ProjectTabPage.svelte';
  import ActiveTabBar from './ActiveTabBar.svelte';
  import OpenBooksPanel from './OpenBooksPanel.svelte';
  import AddBookPanel from './AddBookPanel.svelte';
  import NotesPanel from '../notes/NotesPanel.svelte';
  import BookBar from '../reader/BookBar.svelte';
  import type { FooterSnapshot } from '../reader/ReaderPage.svelte';
  import ProjectSwitcher from './ProjectSwitcher.svelte';
  import { PROJECT_COLOR_SWATCHES } from './project-appearance';
  import { Button, EmptyState, Icon } from '@context/ui';
  import type { IconName } from '@context/ui';
  import type { MessageKey } from '@context/i18n';
  import {
    activeTab,
    DEFAULT_PANE_LIMIT,
    visiblePanes,
    type PaneDirection,
    type ProjectLayout,
  } from './project';
  import { tabColorMark, tabStripLabel, tabTooltip } from './tab-appearance';
  import FilePropertiesPanel from '../reader/FilePropertiesPanel.svelte';
  import SearchPanel from '../reader/SearchPanel.svelte';
  import { emptyProperties } from '../reader/file-properties';
  import { formatFromPath } from '../reader/reader';
  import type {
    FileAnnotation,
    FileBookmark,
    FileChapter,
    FilePropertiesSnapshot,
    PropertiesTabId,
  } from '../reader/file-properties';
  import type { TabAppearancePatch } from './project';
  import type { TabColor } from './project';
  import type { ProjectTab } from './project';
  import type { ProjectAppearancePatch } from './project-registry';
  import type { ProjectRecord } from './project-registry';
  import { NARROW_MAX_WIDTH } from '../../shared/breakpoints';
  import type { Note, NoteListItem, NoteSetSummary, NoteType, ShapeKind } from '../notes/notes';
  import {
    DEFAULT_NOTE_TOOL,
    FLOWING_NOTE_TYPES,
    NOTE_TYPES,
    bookKey,
    getSet,
    loadSets,
    normalizeNoteTool,
    resolveActiveSetId,
    type NoteTool,
  } from '../notes/notes';
  import NoteToolMenu from '../notes/NoteToolMenu.svelte';
  import ReaderFontToggle from '../reader/ReaderFontToggle.svelte';
  import type { QuoteAnchor } from '../reader/reader/anchor';
  import type { NoteColor } from '../notes/notes';
  import {
    EMPTY_SEARCH_STATE,
    DEFAULT_SEARCH_OPTIONS,
    EMPTY_SEARCH_PLACE,
    stepMatchIndex,
  } from '../reader/search-state';
  import type { SearchMatch, SearchOptions, SearchScope, SearchState } from '../reader/search-state';
  import { createSearchScheduler, SEARCH_MIN_LENGTH } from '../reader/search-scheduler';
  import { hotkeys } from '../hotkeys';
  import {
    DEFAULT_READER_FONT,
    DEFAULT_READER_THEME,
    readerThemeTokens,
    type ReaderFontId,
    type ReaderThemeId,
  } from '@context/ui';

  interface Props {
    project: ProjectRecord | null;
    projects: ProjectRecord[];
    currentProjectId: string | null;
    booksOpen: boolean;
    notesOpen: boolean;
    propertiesOpen?: boolean;
    searchOpen?: boolean;
    addBookOpen?: boolean;
    onAddFromPanel?: (book: { path: string; title: string; format: string }) => void;
    onOpenLibrary?: () => void;
    onCloseAddBook?: () => void;
    onOpenSearchPanel?: () => void;
    onCloseSearch?: () => void;
    propertiesTab?: PropertiesTabId | null;
    revealAnnotationId?: string | null;
    propertiesByTab?: Record<string, FilePropertiesSnapshot>;
    onToggleProperties?: () => void;
    onSelectPropertiesTab?: (tab: PropertiesTabId) => void;
    notes: NoteListItem[];
    noteSets: NoteSetSummary[];
    activeSetId: string | null;
    notesRevision?: number;
    selectedNoteId?: string | null;
    notesLoading: boolean;
    hasBook: boolean;
    visible: boolean;
    onSelectTab: (id: string) => void;
    onCloseTab: (id: string) => void;
    onDuplicateTab: (id: string) => void;
    onReorderTab: (id: string, toIndex: number) => void;
    onAddPane?: (id: string, direction: PaneDirection) => void;
    onRemovePane?: (id: string) => void;
    paneLimit?: number;
    onEditTabAppearance: (id: string, patch: TabAppearancePatch) => void;
    onAddBook: () => void;
    onAddFile: () => void;
    onToggleBooks: () => void;
    onChangeLayout?: (layout: ProjectLayout) => void;
    onToggleNotes: () => void;
    onCloseNotes: () => void;
    onQuote: (anchor: QuoteAnchor, color: NoteColor) => void;
    onTextNote: (anchor: QuoteAnchor, text: string, color: NoteColor) => void;
    onEditNoteText: (noteId: string, text: string, color: NoteColor) => void;
    onShape: (anchor: QuoteAnchor, shape: ShapeKind, geometry: string, color: NoteColor) => void;
    openTabsLimit: number;
    readerTheme?: ReaderThemeId;
    onChangeReaderTheme?: (theme: ReaderThemeId) => void;
    onDeleteNote: (noteId: string) => void;
    onChangeNoteColor: (noteId: string, color: NoteColor) => void;
    onEditNote: (noteId: string, details: { title: string; comment: string }) => void;
    onGoToNote: (note: Note) => void;
    onSelectNote: (noteId: string) => void;
    onSelectAnnotation?: (annotationId: string) => void;
    onPlaceNote?: (noteId: string, anchor: QuoteAnchor, geometry?: string) => void;
    onSelectSet: (setId: string) => void;
    onCreateSet: (name: string) => void;
    onRenameSet: (setId: string, name: string) => void;
    onRemoveSet: (setId: string) => void;
    onTabState: (id: string, state: { zoom: number; position: number }) => void;
    onFlowingChange?: (flowing: boolean) => void;
    onRepointTab: (id: string) => void;
    readerFont?: ReaderFontId;
    onChangeReaderFont?: (font: ReaderFontId) => void;
    focusMode?: boolean;
    onToggleFocus?: () => void;
    onCreateProject: (name: string) => void;
    onOpenProject: (id: string) => void;
    onRenameProject: (id: string, name: string) => void;
    onRemoveProject: (id: string) => void;
    onEditProjectAppearance: (id: string, patch: ProjectAppearancePatch) => void;
  }

  let {
    project,
    projects,
    currentProjectId,
    booksOpen,
    notesOpen,
    propertiesOpen = false,
    searchOpen = false,
    addBookOpen = false,
    onAddFromPanel,
    onOpenLibrary,
    onCloseAddBook,
    onOpenSearchPanel,
    onCloseSearch,
    propertiesTab = null,
    revealAnnotationId = null,
    propertiesByTab = {},
    onToggleProperties,
    onSelectPropertiesTab,
    notes,
    noteSets,
    activeSetId,
    notesRevision = 0,
    notesLoading,
    hasBook,
    visible,
    selectedNoteId = null,
    onSelectTab,
    onCloseTab,
    onDuplicateTab,
    onReorderTab,
    onAddPane,
    onRemovePane,
    paneLimit = DEFAULT_PANE_LIMIT,
    onEditTabAppearance,
    onAddBook,
    onAddFile,
    onToggleBooks,
    onChangeLayout,
    onToggleNotes,
    onCloseNotes,
    onQuote,
    onTextNote,
    onEditNoteText,
    onShape,
    openTabsLimit,
    readerTheme = DEFAULT_READER_THEME,
    readerFont = DEFAULT_READER_FONT,
    onChangeReaderFont,
    onChangeReaderTheme,
    onDeleteNote,
    onChangeNoteColor,
    onEditNote,
    onGoToNote,
    onSelectNote,
    onSelectAnnotation,
    onPlaceNote,
    onSelectSet,
    onCreateSet,
    onRenameSet,
    onRemoveSet,
    onTabState,
    onFlowingChange,
    onRepointTab,
    focusMode = false,
    onToggleFocus,
    onCreateProject,
    onOpenProject,
    onRenameProject,
    onRemoveProject,
    onEditProjectAppearance,
  }: Props = $props();

  const LAYOUT_BUTTONS: { layout: ProjectLayout; icon: IconName; label: MessageKey }[] = [
    { layout: 'single', icon: 'pane', label: 'app.project.layout.single' },
    { layout: 'columns', icon: 'columns', label: 'app.project.layout.columns' },
    { layout: 'rows', icon: 'rows', label: 'app.project.layout.rows' },
  ];

  let narrowWindow = $state(false);

  let switcherOpen = $state(untrack(() => project === null && visible));

  let hadProject = untrack(() => project !== null);

  $effect(() => {
    const hasProject = project !== null;
    const shown = visible;
    untrack(() => {
      if (!shown) {
        hadProject = hasProject;
        return;
      }
      if (!hasProject) {
        switcherOpen = true;
      } else if (!hadProject) {
        switcherOpen = false;
      }
      hadProject = hasProject;
    });
  });

  const switcherRequired = $derived(project === null && visible);

  const projectSwatch = $derived(
    project?.color ? PROJECT_COLOR_SWATCHES[project.color] : undefined,
  );

  function createFromSwitcher(name: string) {
    onCreateProject(name);
  }

  function openFromSwitcher(id: string) {
    onOpenProject(id);
  }

  function openSwitcher() {
    switcherOpen = true;
  }

  let switcher = $state<ProjectSwitcher | undefined>();

  let previewOrder = $state<readonly string[] | null>(null);

  function tabNumber(id: string): number {
    const previewIndex = previewOrder?.indexOf(id) ?? -1;
    if (previewIndex >= 0) {
      return previewIndex + 1;
    }
    return (project?.tabs ?? []).findIndex((item) => item.id === id) + 1;
  }

  function tabMarkStyle(color: TabColor): string {
    const mark = tabColorMark(color, { active: true });
    return mark ? `--tab-mark-fill: ${mark.fill}; --tab-mark-ink: ${mark.ink};` : '';
  }

  const tab = $derived(
    project ? activeTab({ tabs: project.tabs, activeTabId: project.activeTabId }) : null,
  );

  const readerColors = $derived(readerThemeTokens(readerTheme));

  const activeTabId = $derived(project?.activeTabId ?? null);

  const EMPTY_NOTES: Note[] = [];
  const EMPTY_NOTE_ITEMS: NoteListItem[] = [];

  const tabItems = $derived(activeTabId !== null ? notes : EMPTY_NOTE_ITEMS);

  const openTabNumbers = $derived.by(() => {
    const map: Record<string, number> = {};
    (project?.tabs ?? []).forEach((item, index) => {
      if (!(item.path in map)) {
        map[item.path] = index + 1;
      }
    });
    return map;
  });

  let openedTabIds = $state<string[]>([]);

  $effect(() => {
    const id = project?.activeTabId ?? null;
    if (id && !openedTabIds.includes(id)) {
      openedTabIds = [...openedTabIds, id];
    }
  });

  $effect(() => {
    const ids = paneTabs.map((pane) => pane.id);
    const missing = ids.filter((id) => !openedTabIds.includes(id));
    if (missing.length > 0) {
      openedTabIds = [...openedTabIds, ...missing];
    }
  });

  $effect(() => {
    const ids = new Set((project?.tabs ?? []).map((item) => item.id));
    const kept = openedTabIds.filter((id) => ids.has(id));
    if (kept.length !== openedTabIds.length) {
      openedTabIds = kept;
    }
  });

  const tabNotes = $derived(tabItems.map((item) => item.note));

  const pageTabs = $derived.by(() => {
    const byId = new Map((project?.tabs ?? []).map((item) => [item.id, item]));
    const ids = [...openedTabIds];
    const activeId = project?.activeTabId ?? null;
    if (activeId && !ids.includes(activeId) && byId.has(activeId)) {
      ids.push(activeId);
    }
    return ids.flatMap((id) => {
      const item = byId.get(id);
      return item ? [item] : [];
    });
  });

  $effect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const query = window.matchMedia(NARROW_MAX_WIDTH);
    const sync = () => {
      narrowWindow = query.matches;
    };
    sync();
    query.addEventListener('change', sync);
    return () => query.removeEventListener('change', sync);
  });

  $effect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    const onBlur = () => {
      const active = document.activeElement;
      if (!(active instanceof HTMLIFrameElement)) {
        return;
      }
      const page = active.closest('[data-testid="project-tab-page"]');
      const tabId = page?.closest('[data-tab-id]')?.getAttribute('data-tab-id');
      if (tabId && tabId !== project?.activeTabId) {
        onSelectTab(tabId);
      }
    };
    window.addEventListener('blur', onBlur);
    return () => window.removeEventListener('blur', onBlur);
  });

  const layout = $derived<ProjectLayout>(
    narrowWindow ? 'single' : (project?.layout ?? 'single'),
  );

  const paneTabs = $derived.by(() => {
    if (!project) {
      return [];
    }
    return visiblePanes(
      {
        tabs: project.tabs,
        activeTabId: project.activeTabId,
        layout,
        paneTabIds: project.paneTabIds,
      },
      paneLimit,
    );
  });

  const paneCount = $derived(paneTabs.length);

  let paneNotesByTab = $state<Record<string, Note[]>>({});

  let paneNotesKeys = new Set<string>();

  let paneNotesToken = 0;

  function paneNotesKey(item: ProjectTab): string {
    return `${item.id}\u0000${item.noteSetId ?? ''}`;
  }

  const paneNoteTargets = $derived.by(() => {
    const activeId = tab?.id ?? null;
    const targets: ProjectTab[] = [];
    for (const item of paneTabs) {
      if (item.id !== activeId) {
        targets.push(item);
      }
    }
    return targets;
  });

  $effect(() => {
    const targets = paneNoteTargets;
    void notesRevision;
    const missing = targets.filter((item) => !paneNotesKeys.has(paneNotesKey(item)));
    if (missing.length === 0) {
      return;
    }
    paneNotesKeys = new Set([...paneNotesKeys, ...missing.map(paneNotesKey)]);
    const token = ++paneNotesToken;
    void (async () => {
      const loaded: Record<string, Note[]> = {};
      for (const item of missing) {
        const key = bookKey(item.path);
        try {
          const { sets: bookSets, activeSetId: savedActiveId } = await loadSets(key);
          const activeId = resolveActiveSetId(bookSets, item.noteSetId ?? savedActiveId);
          loaded[item.id] = activeId ? (await getSet(activeId)).notes : [];
        } catch {
          loaded[item.id] = [];
        }
      }
      if (token !== paneNotesToken) {
        return;
      }
      paneNotesByTab = { ...paneNotesByTab, ...loaded };
    })();
  });

  $effect(() => {
    const targets = paneNoteTargets;
    const keys = new Set(targets.map(paneNotesKey));
    const known = Object.keys(paneNotesByTab);
    const stale = known.filter((id) => {
      const item = targets.find((candidate) => candidate.id === id);
      return !item || !keys.has(paneNotesKey(item));
    });
    if (stale.length === 0) {
      return;
    }
    const next: Record<string, Note[]> = {};
    for (const id of known) {
      if (!stale.includes(id)) {
        next[id] = paneNotesByTab[id];
      }
    }
    paneNotesByTab = next;
    paneNotesKeys = new Set([...paneNotesKeys].filter((key) => keys.has(key)));
  });

  function notesForTab(tabId: string): Note[] {
    if (tabId === activeTabId) {
      return tabNotes;
    }
    return paneNotesByTab[tabId] ?? EMPTY_NOTES;
  }

  const readers = new Map<string, TabReader>();

  let footerByTab: Record<string, FooterSnapshot> = $state({});

  let propertiesTabs: Record<string, FilePropertiesSnapshot> = $state({});

  const externalProperties = $derived(propertiesByTab);

  const mergedProperties = $derived({ ...propertiesTabs, ...externalProperties });

  function handleProperties(tabId: string, snapshot: FilePropertiesSnapshot) {
    propertiesTabs = { ...propertiesTabs, [tabId]: snapshot };
  }

  const activeProperties = $derived(tab ? (mergedProperties[tab.id] ?? null) : null);

  const activeFooter = $derived(tab ? (footerByTab[tab.id] ?? null) : null);

  function coversReading(): boolean {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia(NARROW_MAX_WIDTH).matches;
  }


  const flowingBook = $derived(activeFooter?.flowing === true);

  function tabAllowedTypes(tabId: string): readonly NoteType[] {
    const footer = footerByTab[tabId];
    return footer?.flowing ? FLOWING_NOTE_TYPES : NOTE_TYPES;
  }

  let toolsByTab = $state<Record<string, NoteTool>>({});

  function tabTool(tabId: string): NoteTool {
    return normalizeNoteTool(toolsByTab[tabId] ?? DEFAULT_NOTE_TOOL, tabAllowedTypes(tabId));
  }

  function changeTabTool(tabId: string, value: NoteTool) {
    toolsByTab = { ...toolsByTab, [tabId]: value };
  }

  $effect(() => {
    onFlowingChange?.(flowingBook);
  });

  function searchAnswered(tabId: string, query: string, options: SearchOptions): boolean {
    const footer = footerByTab[tabId];
    return (
      footer !== undefined &&
      !footer.searchBusy &&
      footer.searchQuery.trim() === query.trim() &&
      footer.searchOptions.caseSensitive === options.caseSensitive &&
      footer.searchOptions.wholeWord === options.wholeWord
    );
  }

  function registerReader(tabId: string, reader: TabReader | null) {
    if (!reader) {
      readers.delete(tabId);
      return;
    }
    readers.set(tabId, reader);
    if (searchScope === 'all' && searchAllQuery.trim().length >= SEARCH_MIN_LENGTH) {
      if (!searchAnswered(tabId, searchAllQuery, allSearchOptions)) {
        reader.runFooterSearch(searchAllQuery.trim(), allSearchOptions);
      }
    }
  }

  function handleFooter(tabId: string, snapshot: FooterSnapshot) {
    footerByTab = { ...footerByTab, [tabId]: snapshot };
  }

  function changeZoom(direction: 1 | -1) {
    if (tab) {
      readers.get(tab.id)?.changeFooterZoom(direction);
    }
  }

  function stepPage(delta: number) {
    if (tab) {
      readers.get(tab.id)?.stepFooterPage(delta);
    }
  }

  function goToPage(page: number) {
    if (tab) {
      readers.get(tab.id)?.gotoFooterPage(page);
    }
  }

  let searchScope: SearchScope = $state<SearchScope>('book');
  let searchAllQuery = $state('');
  let allSearchOptions: SearchOptions = $state({ ...DEFAULT_SEARCH_OPTIONS });
  let allMatchIndex: number | null = $state<number | null>(null);

  const allSearchScheduler = createSearchScheduler({
    run: (query) => runAllSearch(query),
    onReset: () => runAllSearch(''),
  });

  const listMatches = $derived.by(() => {
    if (searchScope === 'book') {
      if (!tab || !activeFooter) {
        return [] as SearchMatch[];
      }
      return activeFooter.searchHits.map((preview, index) => ({
        tabId: tab.id,
        title: tabStripLabel(tab),
        preview,
        place: activeFooter.searchPlaces[index] ?? EMPTY_SEARCH_PLACE,
        index,
      }));
    }
    const result: SearchMatch[] = [];
    for (const item of project?.tabs ?? []) {
      const footer = footerByTab[item.id];
      const hits = footer?.searchHits ?? [];
      const stale =
        footer === undefined ||
        footer.searchQuery.trim() !== searchAllQuery.trim() ||
        footer.searchOptions.caseSensitive !== allSearchOptions.caseSensitive ||
        footer.searchOptions.wholeWord !== allSearchOptions.wholeWord;
      if (stale) {
        continue;
      }
      const places = footer.searchPlaces ?? [];
      hits.forEach((preview, index) => {
        result.push({
          tabId: item.id,
          title: tabStripLabel(item),
          preview,
          place: places[index] ?? EMPTY_SEARCH_PLACE,
          index,
        });
      });
    }
    return result;
  });

  const listMatchesTruncated = $derived(
    searchScope === 'all' &&
      (project?.tabs ?? []).some((item) => footerByTab[item.id]?.searchState.truncated === true),
  );

  const matchIndex = $derived(
    searchScope === 'all' ? allMatchIndex : (activeFooter?.searchState.index ?? null),
  );

  const allSearchState = $derived<SearchState>({
    total: listMatches.length,
    index: allMatchIndex,
    truncated: listMatchesTruncated,
  });

  const allSearchBusy = $derived(
    searchScope === 'all' &&
      (project?.tabs ?? []).some((item) => footerByTab[item.id]?.searchBusy === true),
  );

  const searchQuery = $derived(
    searchScope === 'all' ? searchAllQuery : (activeFooter?.searchQuery ?? ''),
  );
  const searchState = $derived(
    searchScope === 'all' ? allSearchState : (activeFooter?.searchState ?? EMPTY_SEARCH_STATE),
  );
  const searchBusy = $derived(
    searchScope === 'all' ? allSearchBusy : (activeFooter?.searchBusy ?? false),
  );
  const searchError = $derived(
    searchScope === 'all' ? null : (activeFooter?.searchError ?? null),
  );
  const searchOptions = $derived(
    searchScope === 'all' ? allSearchOptions : (activeFooter?.searchOptions ?? DEFAULT_SEARCH_OPTIONS),
  );

  function toggleSearchInDock() {
    if (!tab) {
      return;
    }
    if (activeFooter?.searchOpen) {
      closeBookSearch();
      return;
    }
    onOpenSearchPanel?.();
    readers.get(tab.id)?.openFooterSearch();
  }

  function setSearchQuery(value: string) {
    if (searchScope === 'book') {
      if (tab) {
        readers.get(tab.id)?.setFooterSearchQuery(value);
      }
      return;
    }
    searchAllQuery = value;
    allMatchIndex = null;
    allSearchScheduler.change(value);
  }

  function stepSearch(delta: 1 | -1) {
    if (searchScope === 'all') {
      stepAllSearch(delta);
      return;
    }
    if (tab) {
      readers.get(tab.id)?.stepFooterSearch(delta);
    }
  }

  function changeSearchScope(scope: SearchScope) {
    if (scope === searchScope) {
      return;
    }
    searchScope = scope;
    allMatchIndex = null;
    if (scope === 'all') {
      searchAllQuery = activeFooter?.searchQuery ?? searchAllQuery;
      allSearchScheduler.cancel();
      runAllSearch(searchAllQuery);
      return;
    }
    allSearchScheduler.cancel();
    searchAllQuery = '';
    for (const item of project?.tabs ?? []) {
      if (item.id !== tab?.id) {
        readers.get(item.id)?.closeFooterSearch();
      }
    }
    allMatchIndex = null;
  }

  function changeSearchOptions(next: SearchOptions) {
    if (searchScope === 'all') {
      allSearchOptions = next;
      allSearchScheduler.cancel();
      runAllSearch(searchAllQuery);
      return;
    }
    if (tab) {
      readers.get(tab.id)?.setFooterSearchOptions(next);
    }
  }

  function runAllSearch(query: string) {
    const needle = query.trim();
    for (const item of project?.tabs ?? []) {
      const reader = readers.get(item.id);
      if (!reader) {
        continue;
      }
      reader.openFooterSearch();
      if (searchAnswered(item.id, needle, allSearchOptions)) {
        continue;
      }
      reader.runFooterSearch(needle.length >= SEARCH_MIN_LENGTH ? needle : '', allSearchOptions);
    }
  }

  $effect(() => {
    if (searchScope !== 'all') {
      return;
    }
    if (searchAllQuery.trim().length < SEARCH_MIN_LENGTH) {
      return;
    }
    const ids = (project?.tabs ?? []).map((item) => item.id);
    const missing = ids.filter((id) => !openedTabIds.includes(id));
    if (missing.length > 0) {
      openedTabIds = [...openedTabIds, ...missing];
    }
  });

  function stepAllSearch(delta: 1 | -1) {
    const next = stepMatchIndex(listMatches.length, allMatchIndex, delta);
    if (next === null) {
      return;
    }
    selectMatch(listMatches[next], next);
  }

  function selectMatch(match: SearchMatch, index: number) {
    allMatchIndex = searchScope === 'all' ? index : allMatchIndex;
    if (project?.activeTabId !== match.tabId) {
      onSelectTab(match.tabId);
    }
    readers.get(match.tabId)?.openFooterSearch();
    readers.get(match.tabId)?.goToSearchHit(match.index);
  }

  function resetSearchScope() {
    allSearchScheduler.cancel();
    searchScope = 'book';
    searchAllQuery = '';
    allMatchIndex = null;
  }

  function closeAllSearch() {
    for (const item of project?.tabs ?? []) {
      readers.get(item.id)?.closeFooterSearch();
    }
    resetSearchScope();
  }

  let searchWasOpen = $state(false);
  $effect(() => {
    const open = activeFooter?.searchOpen === true;
    if (open && !searchWasOpen) {
      onOpenSearchPanel?.();
    }
    if (!open && searchWasOpen && searchOpen && searchScope !== 'all') {
      onCloseSearch?.();
    }
    searchWasOpen = open;
  });

  export function goto(note: Note) {
    if (tab) {
      readers.get(tab.id)?.goto(note);
    }
  }

  export function closeBookSearch() {
    if (searchScope === 'all') {
      closeAllSearch();
      return;
    }
    resetSearchScope();
    if (tab) {
      readers.get(tab.id)?.closeFooterSearch();
    }
  }

  function goToChapter(chapter: FileChapter) {
    if (tab) {
      readers.get(tab.id)?.goToChapter(chapter);
    }
    if (coversReading()) {
      onToggleProperties?.();
    }
  }

  function goToFilePage(page: number) {
    if (tab) {
      readers.get(tab.id)?.goToFilePage(page);
    }
    if (coversReading()) {
      onToggleProperties?.();
    }
  }

  function goToBookmark(bookmark: FileBookmark) {
    if (tab) {
      readers.get(tab.id)?.goToBookmark(bookmark);
    }
    if (coversReading()) {
      onToggleProperties?.();
    }
  }

  function requestThumbs(pages: number[], width: number) {
    if (tab) {
      readers.get(tab.id)?.requestThumbs(pages, width);
    }
  }

  function analyzeAnnotations() {
    if (tab) {
      readers.get(tab.id)?.analyzeAnnotations();
    }
  }

  function stopAnnotations() {
    if (tab) {
      readers.get(tab.id)?.stopAnnotations();
    }
  }

  function regenerateThumbs() {
    if (tab) {
      readers.get(tab.id)?.regenerateThumbs();
    }
  }

  function toggleAnnotation(annotation: FileAnnotation, shown: boolean) {
    if (tab) {
      readers.get(tab.id)?.toggleAnnotation(annotation, shown);
    }
    if (shown && coversReading()) {
      onToggleProperties?.();
    }
  }

  export function selectAnnotation(annotationId: string) {
    if (!tab) {
      return;
    }
    const annotation = (mergedProperties[tab.id]?.annotations ?? []).find(
      (item) => item.id === annotationId,
    );
    if (!annotation) {
      return;
    }
    readers.get(tab.id)?.showOnlyAnnotation(annotation);
  }

  function selectNoteInPanel(note: Note) {
    onGoToNote(note);
    if (coversReading()) {
      onCloseNotes();
    }
  }

  function selectTabInPanel(id: string) {
    onSelectTab(id);
    if (coversReading()) {
      onToggleBooks();
    }
  }

  function stepTab(delta: 1 | -1): boolean {
    const tabs = project?.tabs ?? [];
    if (tabs.length < 2) {
      return false;
    }
    const index = tabs.findIndex((item) => item.id === project?.activeTabId);
    if (index < 0) {
      return false;
    }
    const next = (index + delta + tabs.length) % tabs.length;
    onSelectTab(tabs[next].id);
    return true;
  }

  const PROJECT_HOTKEYS = {
    'project.books': () => {
      if (!tab) {
        return false;
      }
      onToggleBooks();
    },
    'project.notes': () => {
      if (!tab) {
        return false;
      }
      onToggleNotes();
    },
    'project.properties': () => {
      if (!tab) {
        return false;
      }
      onToggleProperties?.();
    },
    'project.focus': () => {
      if (!tab) {
        return false;
      }
      onToggleFocus?.();
    },
    'project.tab.next': () => stepTab(1),
    'project.tab.prev': () => stepTab(-1),
    'project.add.book': () => {
      onAddFile();
    },
  } as const;

  $effect(() => {
    if (!visible) {
      return;
    }
    return hotkeys.register('project', PROJECT_HOTKEYS);
  });
</script>

<div class="flex min-h-0 min-w-0 flex-1 flex-col" data-testid="project-area">
  
  <ActiveTabBar
    projectName={project?.name ?? null}
    projectIcon={project?.icon}
    projectColor={projectSwatch}
    onOpenProjects={openSwitcher}
    {focusMode}
    {booksOpen}
    {notesOpen}
    {propertiesOpen}
    onToggleFocus={onToggleFocus}
    onToggleBooks={onToggleBooks}
    onToggleNotes={onToggleNotes}
    onToggleProperties={() => onToggleProperties?.()}
    searchOpen={searchOpen}
    onToggleSearch={toggleSearchInDock}
  />
  {#if project && !focusMode}
    
    <div
      class="tabs flex-none overflow-x-auto bg-base-200 px-2 py-1 large-tablet:hidden"
      data-testid="mobile-tab-strip"
    >
      {#each project.tabs as item, index (item.id)}
        <button
          type="button"
          class="tab shrink-0 gap-1.5 bg-transparent px-2 text-base-content/70"
          title={tabTooltip(item)}
          style={item.color ? tabMarkStyle(item.color) : undefined}
          data-testid="mobile-tab"
          data-active={item.id === project.activeTabId ? 'true' : 'false'}
          onclick={() => onSelectTab(item.id)}
        >
          <span
            class="badge badge-sm size-4 shrink-0 p-0 text-[10px] font-semibold {item.color
              ? 'border-0 bg-[var(--tab-mark-fill)] text-[var(--tab-mark-ink)]'
              : 'badge-ghost'}"
            >{index + 1}</span
          >
          <span class="max-w-[9rem] truncate role-caption">{tabStripLabel(item)}</span>
        </button>
      {/each}
      {#if project.tabs.length < openTabsLimit}
        <button
          type="button"
          class="btn btn-ghost btn-sm btn-square shrink-0 hover:bg-base-content/10"
          title={t('app.project.area.mobileAdd')}
          aria-label={t('app.project.area.mobileAdd')}
          data-testid="mobile-tab-add"
          onclick={onAddBook}
        >
          <Icon name="plus" />
        </button>
      {/if}
    </div>
    {/if}
  
  <div class="relative flex min-h-0 min-w-0 flex-1">
  
  {#if visible}
  <ProjectSwitcher
    bind:this={switcher}
    bind:open={switcherOpen}
    required={switcherRequired}
    projects={projects.map((item) => ({
      id: item.id,
      name: item.name,
      createdAtMillis: item.createdAtMillis,
      openedAtMillis: item.openedAtMillis,
      bookPaths: item.tabs.map((tab) => tab.path),
      description: item.description,
      icon: item.icon,
      color: item.color,
    }))}
    currentId={currentProjectId}
    onCreate={createFromSwitcher}
    onOpen={openFromSwitcher}
    onRename={onRenameProject}
    onRemove={onRemoveProject}
    onAppearance={onEditProjectAppearance}
  />
  {/if}
  <div class="flex min-h-0 min-w-0 flex-1 flex-col">
  {#if project === null}
    <div class="flex min-h-0 min-w-0 flex-1 flex-col gap-3 px-4 pt-4 tablet:px-6 tablet:pt-5">
      {#if projects.length === 0}
        <EmptyState
          icon="project"
          title={t('app.project.empty.title')}
          description={t('app.project.empty.description')}
          testId="projects-empty"
        />
      {:else}
        <EmptyState
          icon="project"
          title={t('app.project.notSelected.title')}
          description={t('app.project.notSelected.description')}
          testId="project-not-selected"
        />
      {/if}
    </div>
  {:else}
    <div
      class="flex min-h-0 min-w-0 flex-1 flex-col"
      data-testid="project-tabs-layer"
      data-shown="true"
    >
    <div class="relative flex min-h-0 flex-1 flex-col">
      
      <div class="relative flex min-h-0 flex-1">
        
        {#if !focusMode}
        {#if booksOpen}
          <OpenBooksPanel
            tabs={project.tabs}
            activeTabId={project.activeTabId}
            {openTabsLimit}
            {layout}
            paneTabIds={paneTabs.map((pane) => pane.id)}
            {paneLimit}
            onAddPane={onAddPane}
            onAddBook={onAddBook}
            onAddFile={onAddFile}
            onSelect={selectTabInPanel}
            onClose={onCloseTab}
            onDuplicate={onDuplicateTab}
            onReorder={onReorderTab}
            onPreviewOrder={(order) => (previewOrder = order)}
            onEditAppearance={onEditTabAppearance}
            onClosePanel={onToggleBooks}
          />
        {/if}
        {/if}
        <div
          class="relative flex min-h-0 min-w-0 flex-1 flex-col bg-base-200"
          data-testid="project-reading"
        >
        {#if addBookOpen}
          
          <div class="absolute inset-y-0 left-0 z-[var(--layer-panel)] w-[min(100%,var(--notes-panel-width))]">
            <AddBookPanel
              open={addBookOpen}
              openPaths={openTabNumbers}
              tabCount={project.tabs.length}
              {openTabsLimit}
              onAdd={(book) => onAddFromPanel?.(book)}
              onOpenLibrary={() => onOpenLibrary?.()}
              {onAddFile}
              onClose={() => onCloseAddBook?.()}
            />
          </div>
        {/if}
        
        {#if project.tabs.length === 0}
          <div class="flex h-full items-center justify-center p-6" data-testid="project-empty">
            <EmptyState
              icon="project"
              title={t('app.project.area.empty.title')}
              description={t('app.project.area.empty.description')}
            />
          </div>
        {:else}
          
          
          <div
            class="flex min-h-0 min-w-0 flex-1 gap-1.5 px-2 overflow-hidden bg-base-200 {!focusMode && booksOpen
              ? 'large-tablet:pl-0'
              : ''} {!focusMode && (notesOpen || propertiesOpen || searchOpen)
              ? 'large-tablet:pr-0'
              : ''}"
            class:flex-col={layout === 'rows'}
            data-testid="project-panes"
            data-layout={layout}
          >
            {#each pageTabs as item (item.id)}
              {@const shown = paneTabs.some((pane) => pane.id === item.id)}
              {@const mounted = shown || (searchScope === 'all' && openedTabIds.includes(item.id))}
              
              {@const paneIndex = paneTabs.findIndex((pane) => pane.id === item.id)}
              <div
                class="min-h-0 min-w-0 overflow-hidden rounded-box {item.id === project.activeTabId
                  ? 'outline outline-1 -outline-offset-1'
                  : ''}"
                class:flex-1={shown}
                class:flex={shown}
                class:flex-col={shown}
                class:gap-0.5={shown}
                class:hidden={!shown}
                style="{paneIndex >= 0 ? `order: ${paneIndex};` : ''} background: {readerColors.background}; {item.id ===
                project.activeTabId
                  ? `outline-color: color-mix(in oklab, ${readerColors.muted} 35%, transparent);`
                  : ''}"
                data-testid="project-pane"
                data-tab-id={item.id}
                data-active={item.id === project.activeTabId ? 'true' : 'false'}
                role="presentation">
                {#if shown}
                  
                  <div
                    class="flex h-[var(--pane-strip-height)] flex-none items-center gap-1 rounded-t-field bg-transparent p-0.5 text-current"
                    style="color: {readerColors.muted};">
                    
                    <button
                      type="button"
                      class="flex min-w-0 flex-1 cursor-pointer items-center gap-2 px-1 text-left [font-family:inherit]"
                      title={tabTooltip(item)}
                      style={item.color ? tabMarkStyle(item.color) : undefined}
                      data-testid="project-pane-head"
                      onclick={() => onSelectTab(item.id)}>
                      <span
                        class="flex size-5 shrink-0 items-center justify-center rounded-full role-caption font-medium tabular-nums {item.color
                          ? 'bg-[var(--tab-mark-fill)] text-[var(--tab-mark-ink)]'
                          : 'opacity-70'}">
                        {tabNumber(item.id)}
                      </span>
                      <span class="flex min-w-0 flex-1 items-center gap-1.5">
                        {#if item.icon}
                          <Icon name={item.icon} class="h-3.5 w-3.5 shrink-0" />
                        {/if}
                        <span
                          class="min-w-0 truncate role-caption"
                          data-testid="project-tab">{tabStripLabel(item)}</span>
                      </span>
                    </button>
                    
                    {#if paneCount > 1 && onRemovePane}
                      <Button
                        variant="ghost"
                        size="icon"
                        class="size-7 shrink-0 text-current"
                        title={t('app.project.pane.remove')}
                        ariaLabel={t('app.project.pane.remove')}
                        testId="project-pane-remove"
                        onclick={() => onRemovePane?.(item.id)}
                      >
                        <Icon name="close" />
                      </Button>
                    {/if}
                  </div>
                {/if}
                <div
                  class="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
                  class:hidden={!shown}
                  data-testid="project-tab-page"
                  data-active={item.id === project.activeTabId ? 'true' : 'false'}
                  onfocusin={() => {
                    if (item.id !== project.activeTabId) {
                      onSelectTab(item.id);
                    }
                  }}>
                  {#if mounted}
                    {#key `${item.id}:${item.path}`}
                      <ProjectTabPage
                        tabId={item.id}
                        path={item.path}
                        title={item.title}
                        zoom={item.zoom}
                        position={item.position}
                        notes={notesForTab(item.id)}
                        tool={tabTool(item.id)}
                        {readerTheme}
                        {readerFont}
                        active={item.id === project.activeTabId}
                        visible={visible && shown}
                        panel={
                          notesOpen
                            ? 'notes'
                            : searchOpen
                              ? 'search'
                              : propertiesOpen
                                ? 'properties'
                                : booksOpen
                                  ? 'books'
                                  : null
                        }
                        onReader={registerReader}
                        onStateChange={(state) => onTabState(item.id, state)}
                        onFooter={(snapshot) => handleFooter(item.id, snapshot)}
                        onQuote={onQuote}
                        onTextNote={onTextNote}
                        onEditNoteText={onEditNoteText}
                        onShape={onShape}
                        onNoteClick={onSelectNote}
                        onAnnotationClick={onSelectAnnotation}
                        onPlaceNote={onPlaceNote}
                        onRepoint={() => onRepointTab(item.id)}
                        onProperties={(snapshot) => handleProperties(item.id, snapshot)}
                        onPress={() => {
                          if (item.id !== project.activeTabId) {
                            onSelectTab(item.id);
                          }
                        }}
                      />
                    {/key}
                  {/if}
                  
                  {#if shown && footerByTab[item.id]}
                    {#if footerByTab[item.id]?.flowing}
                      {#if onChangeReaderFont}
                        <ReaderFontToggle
                          {readerFont}
                          onToggle={() =>
                            onChangeReaderFont?.(readerFont === 'serif' ? 'sans' : 'serif')}
                          onActivate={() => onSelectTab(item.id)}
                        />
                      {/if}
                    {:else if tabAllowedTypes(item.id).length > 1}
                      <NoteToolMenu
                        tool={tabTool(item.id)}
                        allowedTypes={tabAllowedTypes(item.id)}
                        onToolChange={(tool) => changeTabTool(item.id, tool)}
                        onActivate={() => onSelectTab(item.id)}
                        active={item.id === project.activeTabId}
                      />
                    {/if}
                  {/if}
                </div>
              </div>
            {/each}
          </div>
        {/if}
        </div>
        
        {#if !focusMode && searchOpen}
          <SearchPanel
            query={searchQuery}
            state={searchState}
            options={searchOptions}
            scope={searchScope}
            matches={listMatches}
            {matchIndex}
            busy={searchBusy}
            error={searchError}
            onQuery={setSearchQuery}
            onStep={stepSearch}
            onOptions={changeSearchOptions}
            onScope={changeSearchScope}
            onSelectMatch={selectMatch}
            onClose={() => (onCloseSearch ? onCloseSearch() : closeBookSearch())}
          />
        {:else if !focusMode && propertiesOpen}
          
          {#key tab?.id}
            <FilePropertiesPanel
              snapshot={activeProperties ?? emptyProperties(formatFromPath(tab?.path ?? ''))}
              tab={propertiesTab}
              {revealAnnotationId}
              currentPage={activeFooter?.page ?? null}
              onGoToChapter={goToChapter}
              onGoToBookmark={goToBookmark}
              onGoToPage={goToFilePage}
              onSelectTab={(next) => onSelectPropertiesTab?.(next)}
              onRequestThumbs={requestThumbs}
              onAnalyzeAnnotations={analyzeAnnotations}
              onStopAnnotations={stopAnnotations}
              onToggleAnnotation={toggleAnnotation}
              onRegenerateThumbs={regenerateThumbs}
              onClose={onToggleProperties}
            />
          {/key}
        {:else if !focusMode && notesOpen}
          <NotesPanel
            items={tabItems}
            sets={noteSets}
            activeSetId={activeSetId}
            loading={notesLoading}
            {hasBook}
            selectedId={selectedNoteId}
            onGoToNote={selectNoteInPanel}
            onDeleteNote={onDeleteNote}
            onChangeColor={onChangeNoteColor}
            onEditNote={onEditNote}
            onSelectSet={onSelectSet}
            onCreateSet={onCreateSet}
            onRenameSet={onRenameSet}
            onRemoveSet={onRemoveSet}
            onClose={onCloseNotes}
          />
        {/if}
      </div>
      
      {#if project.tabs.length > 0 && !focusMode}
        <BookBar
          pages={activeFooter?.projectPages ?? false}
          page={activeFooter?.page ?? null}
          pageCount={activeFooter?.pageCount ?? null}
          progress={activeFooter?.progress ?? 0}
          zoom={activeFooter?.zoom ?? 100}
          minZoom={activeFooter?.minZoom ?? 60}
          maxZoom={activeFooter?.maxZoom ?? 220}
          showZoom={activeFooter?.projectZoom ?? true}
          paneCount={paneCount}
          {readerTheme}
          onToggleTheme={() =>
            onChangeReaderTheme?.(readerTheme === 'dark' ? 'light' : 'dark')}
          onStepPage={stepPage}
          onGoToPage={goToPage}
          onStepZoom={changeZoom}
        >
          {#snippet lead()}
            {#if onChangeLayout}
              <span
                class="flex items-center gap-0.5 max-large-tablet:hidden"
                data-testid="project-layout"
              >
                {#each LAYOUT_BUTTONS as item (item.layout)}
                  <Button
                    variant={layout === item.layout ? 'primary' : 'ghost'}
                    size="icon"
                    title={t(item.label)}
                    ariaLabel={t(item.label)}
                    ariaPressed={layout === item.layout}
                    testId="project-layout-{item.layout}"
                    onclick={() => onChangeLayout?.(item.layout)}
                  >
                    <Icon name={item.icon} />
                  </Button>
                {/each}
              </span>
            {/if}
          {/snippet}
        </BookBar>
      {/if}
    </div>
    </div>
  {/if}
  </div>
  </div>
</div>
