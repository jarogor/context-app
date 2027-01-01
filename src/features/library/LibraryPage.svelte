<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import {
    BookCover,
    Button,
    Checkbox,
    FilterList,
    EmptyState,
    ErrorState,
    Icon,
    ScrollArea,
    SearchField,
    SegmentedControl,
    SortControl,
    SidePanel,
    Skeleton,
    PathField,
  } from '@context/ui';
  import BookPage from './BookPage.svelte';
  import LibrarySwitcher from './LibrarySwitcher.svelte';
  import {
    activeLibraryEntry,
    loadLibraryHistory,
    type ActiveLibraryEntry,
    type LibraryHistoryEntry,
  } from './library-history';
  import { listAllSets } from '../notes/client';
  import { bookKey, type NoteSet } from '../notes/notes';
  import {
    applyBookProperties,
    loadBookProperties,
    saveBookProperties,
    type BookPropertyEntry,
    type BookPropertyMap,
  } from './book-properties';
  import { currentLocale, t } from '@context/i18n';
  import { invokeCommand, listenEvent, openDialog } from '../../shared/app-bridge';
  import { logEvent } from '../../shared/app-log';
  import { lastSegment } from '../../shared/path';
  import {
    activeFilterCount,
    bookFacets,
    emptyFilters,
    FACET_IDS,
    FACET_LABELS,
    filterBooks,
    sortBooks,
    SORT_FIELDS,
    sortField as sortFieldInfo,
    toggleFacet,
    withWithoutCover,
    type BookFilters,
    type FacetId,
    type SortDirection,
    type SortField,
  } from './fields';
  import {
    absoluteBookPath,
    activeLibraryPath,
    LIBRARY_PAGE_SIZE,
    listBooks,
    loadCovers,
    openBookFile,
    openBookFolder,
    readerFormats,
    type Book,
    type BookFile,
    type BookFormatInfo,
    type BookWithCover,
  } from './library';
    import type { ActiveLibrary } from '../lifecycle/bootstrap';
  import appConfig from './app-config.json';

  interface Props {
    initialActiveLibrary: ActiveLibrary | null;
    visible?: boolean;
    targetProjectName?: string | null;
    onOpenInProject: (book: { path: string; title: string; format: string }) => void;
    onBookChange?: (title: string | null) => void;
    addTargetName?: string | null;
    addedCount?: number;
    addBlocked?: boolean;
    onReturnToProject?: () => void;
    onRailChange?: (open: boolean) => void;
    onActiveLibrary?: (entry: ActiveLibraryEntry | null) => void;
  }

  let {
    initialActiveLibrary,
    visible = true,
    targetProjectName = null,
    onOpenInProject,
    onBookChange,
    addTargetName = null,
    addedCount = 0,
    addBlocked = false,
    onReturnToProject,
    onRailChange,
    onActiveLibrary,
  }: Props = $props();

  const addingToProject = $derived(addTargetName !== null);

  let noteSets: NoteSet[] = $state([]);

  let noteSetsLoaded = $state(false);

  const openBookNotes = $derived.by(() => {
    const path = openedBook ? bookPath(openedBook) : '';
    if (!path) {
      return { count: 0, sets: 0 };
    }
    const key = bookKey(path);
    const sets = noteSets.filter((set) => set.bookKey === key);
    return {
      count: sets.reduce((total, set) => total + set.notes.length, 0),
      sets: sets.length,
    };
  });

  async function loadNoteSets() {
    if (noteSetsLoaded) {
      return;
    }
    try {
      noteSets = await listAllSets();
      noteSetsLoaded = true;
    } catch {
    }
  }

  let switcherOpen = $state(
    untrack(() => initialActiveLibrary?.path == null && visible),
  );

  let librarySelected = $state(untrack(() => initialActiveLibrary?.path != null));

  let hadLibrary = untrack(() => initialActiveLibrary?.path != null);

  $effect(() => {
    const selected = librarySelected;
    const shown = visible;
    untrack(() => {
      if (!shown) {
        hadLibrary = selected;
        return;
      }
      if (!selected) {
        switcherOpen = true;
      } else if (!hadLibrary) {
        switcherOpen = false;
      }
      hadLibrary = selected;
    });
  });

  const switcherRequired = $derived(!librarySelected && visible);

  let switcher = $state<LibrarySwitcher | undefined>();

  let railEntries: LibraryHistoryEntry[] = $state([]);

  let railLoading = $state(false);

  let detailsPath: string | null = $state(null);

  let railOpening = $state<string | null>(null);

  const railOpeningCatalog = $derived(railOpening !== null && !librarySelected);

  let books: BookWithCover[] = $state([]);

  let properties: BookPropertyMap = $state({});

  let coverUris = $state<Record<string, string | null>>({});

  let loading = $state(false);

  let error: string | null = $state(null);

  let railError: string | null = $state(null);

  let searchQuery = $state('');

  let openedBook: BookWithCover | null = $state(null);

  let supportedFormats: string[] = $state<string[]>([]);

  let formatsLoaded = $state(false);

  let formatsLoading = $state(false);

  let libraryRoot = $state('');

  let libraryRootUsed = $state('');

  let viewMode = $state<'grid' | 'list'>('grid');

  const viewModeItems = $derived([
    { value: 'grid', label: t('app.library.mode.tiles'), icon: 'grid' as const },
    { value: 'list', label: t('app.library.mode.list'), icon: 'list' as const },
  ]);

  let sortField = $state<SortField>('title');

  let sortDirection = $state<SortDirection>('asc');

  let filters = $state<BookFilters>(emptyFilters());

  let filtersOpen = $state(false);

  let expandedFacets = $state<Record<string, boolean>>({});

  const facetElements: Record<string, HTMLElement | undefined> = {};

  function registerFacet(node: HTMLElement, id: FacetId) {
    facetElements[id] = node;
    return {
      destroy: () => {
        delete facetElements[id];
      },
    };
  }

  let pendingFacet: FacetId | null = $state(null);

  let filterSections: HTMLElement | null = $state(null);

  let highlightedFacet: FacetId | null = $state(null);

  let highlightTimer: ReturnType<typeof setTimeout> | undefined;


  let page = $state(1);

  let listTop: HTMLElement | null = $state(null);

  const sortOptions = $derived(
    SORT_FIELDS.map((field) => ({ value: field.id, label: t(field.labelKey) })),
  );

  function authorNames(book: Book): string {
    return book.authors.map((author) => author.name).join(', ');
  }

  const mergedBooks = $derived(applyBookProperties(books, properties, bookPath));

  const facets = $derived(bookFacets(mergedBooks, currentLocale()));

  const filterCount = $derived(activeFilterCount(filters));

  const viewBooks = $derived(sortBooks(filterBooks(mergedBooks, filters), sortField, sortDirection, currentLocale()));

  const libraryPath = $derived(libraryRootUsed || libraryRoot);

  const totalPages = $derived(Math.max(1, Math.ceil(viewBooks.length / LIBRARY_PAGE_SIZE)));

  const currentPage = $derived(Math.min(page, totalPages));

  const pageBooks = $derived(
    viewBooks.slice((currentPage - 1) * LIBRARY_PAGE_SIZE, currentPage * LIBRARY_PAGE_SIZE),
  );

  const pageBooksWithCovers = $derived(
    pageBooks.map((book) =>
      coverUris[book.id] ? { ...book, coverUri: coverUris[book.id] as string } : book,
    ),
  );

  const pageItems = $derived.by((): number[] => {
    const windowSize = 3;
    let start = Math.max(1, currentPage - 1);
    const end = Math.min(totalPages, start + windowSize - 1);
    start = Math.max(1, end - windowSize + 1);
    return Array.from({ length: end - start + 1 }, (_, index) => start + index);
  });

  function goToPage(next: number) {
    const target = Math.min(Math.max(1, next), totalPages);
    if (target === currentPage) {
      return;
    }
    page = target;
    listTop?.scrollIntoView?.({ block: 'start' });
  }

  function chooseSort(field: SortField) {
    sortField = field;
    sortDirection = sortFieldInfo(field).defaultDirection;
    page = 1;
  }

  function onFacetToggle(id: FacetId, value: string) {
    filters = toggleFacet(filters, id, value);
    page = 1;
  }

  function chooseWithoutCover(value: boolean) {
    filters = withWithoutCover(filters, value);
    page = 1;
  }

  function resetFilters() {
    filters = emptyFilters();
    page = 1;
  }

  async function refreshProperties() {
    try {
      properties = await loadBookProperties();
    } catch {
      properties = {};
    }
  }

  async function saveProperties(entry: BookPropertyEntry) {
    if (!openedBook) {
      return;
    }
    const path = bookPath(openedBook);
    properties = await saveBookProperties(path, entry);
    const source = books.find((book) => book.id === openedBook?.id) ?? openedBook;
    openedBook = applyBookProperties([source], properties, bookPath)[0];
  }

  function filterBy(kind: 'author' | 'format' | 'language' | 'tag', value: string) {
    openedBook = null;
    const facet =
      kind === 'author'
        ? 'authors'
        : kind === 'format'
          ? 'formats'
          : kind === 'language'
            ? 'languages'
            : 'tags';
    filters = { ...emptyFilters(), [facet]: [kind === 'format' ? value.toLowerCase() : value] };
    page = 1;
    expandedFacets = { ...expandedFacets, [facet]: true };
    pendingFacet = facet;
    filtersOpen = true;
    highlightFacet(facet);
  }

  function highlightFacet(id: FacetId) {
    highlightedFacet = id;
    clearTimeout(highlightTimer);
    highlightTimer = setTimeout(() => (highlightedFacet = null), 2000);
  }

  function isFacetExpanded(id: FacetId): boolean {
    return expandedFacets[id] === true;
  }

  function toggleFacetSection(id: FacetId) {
    expandedFacets = { ...expandedFacets, [id]: !isFacetExpanded(id) };
  }

  $effect(() => {
    const facet = pendingFacet;
    if (facet === null || !filtersOpen) {
      return;
    }
    untrack(() => {
      const section = facetElements[facet];
      if (!section) {
        return;
      }
      pendingFacet = null;
      const container = filterSections;
      if (!container) {
        return;
      }
      const top = section.getBoundingClientRect().top - container.getBoundingClientRect().top;
      if (typeof container.scrollTo === 'function') {
        container.scrollTo({ top: container.scrollTop + top, behavior: 'auto' });
      }
    });
  });

  async function resetProperties() {
    await saveProperties({});
  }

  function chooseViewMode(mode: 'grid' | 'list') {
    viewMode = mode;
    rememberViewMode(mode);
  }

  function rememberViewMode(mode: 'grid' | 'list') {
    try {
      localStorage.setItem('library-view-mode', mode);
    } catch {
    }
  }

  const SEARCH_DEBOUNCE_MS = 300;

  let searchTimer: ReturnType<typeof setTimeout> | undefined;

  function onSearchInput() {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      void load();
    }, SEARCH_DEBOUNCE_MS);
  }

  async function load() {
    if (!librarySelected) {
      loading = false;
      books = [];
      return;
    }
    loading = true;
    error = null;
    page = 1;
    try {
      const list = await listBooks(searchQuery);
      books = list;
    } catch (cause) {
      error = t('app.library.empty.loadFailed');
      void logEvent({
        message: `Каталог библиотеки не прочитан: ${String(cause)}`,
        severity: 'error',
        source: 'library',
      }).catch(() => undefined);
    } finally {
      loading = false;
    }
  }

  async function loadPageCovers(ids: string[]) {
    try {
      const covers = await loadCovers(ids);
      coverUris = { ...coverUris, ...covers };
    } catch {
    }
  }

  async function ensureFormats() {
    if (formatsLoaded) {
      return;
    }
    formatsLoaded = true;
    formatsLoading = true;
    try {
      const formats = await readerFormats();
      supportedFormats = [...new Set(formats.map((value) => value.toLowerCase()))];
    } catch {
      supportedFormats = [];
    } finally {
      formatsLoading = false;
    }
  }

  async function onCatalogChanged(value?: unknown) {
    const payload = value as ActiveLibrary | null;
    const nextRoot = payload?.path ?? '';
    if (payload?.path) {
      libraryRoot = payload.path;
    } else {
      try {
        libraryRoot = await activeLibraryPath();
      } catch {
        libraryRoot = '';
      }
    }
    if (nextRoot === '' && libraryRoot === '') {
      librarySelected = false;
      libraryRootUsed = '';
      books = [];
      coverUris = {};
      searchQuery = '';
      clearTimeout(searchTimer);
      openedBook = null;
      page = 1;
      error = null;
      return;
    }
    if (librarySelected && nextRoot !== '' && nextRoot === libraryRootUsed && books.length > 0) {
      return;
    }
    libraryRootUsed = libraryRoot;
    librarySelected = true;
    coverUris = {};
    searchQuery = '';
    clearTimeout(searchTimer);
    openedBook = null;
    void ensureFormats();
    await load();
  }

  async function loadRail() {
    railLoading = true;
    try {
      railEntries = await loadLibraryHistory();
    } catch {
      railEntries = [];
    } finally {
      railLoading = false;
    }
  }

  function openSwitcher() {
    switcherOpen = true;
    void loadRail();
  }

  $effect(() => {
    onRailChange?.(switcherOpen);
  });

  async function openFromRail(path: string) {
    if (path === libraryRootUsed) {
      return;
    }
    railOpening = path;
    detailsPath = null;
    railError = null;
    try {
      const response = (await invokeCommand('select_source_library', {
        path,
        storageRoot: appConfig.state_dir,
      })) as { provider?: string; provider_name?: string } | null;
      if (libraryRootUsed !== path) {
        await onCatalogChanged({
          path,
          provider: String(response?.provider ?? ''),
          provider_name: String(response?.provider_name ?? ''),
        });
      }
      await loadRail();
    } catch (cause) {
      railError = t('app.library.libraries.openFailed');
      void logEvent({
        message: `Библиотека не открыта: ${String(cause)}`,
        severity: 'error',
        source: 'library',
      }).catch(() => undefined);
    } finally {
      railOpening = null;
    }
  }

  async function openRailAdd() {
    try {
      const selected = await openDialog({ directory: true, multiple: false });
      if (typeof selected === 'string') {
        await openFromRail(selected);
      }
    } catch (cause) {
      void logEvent({
        message: `Папка библиотеки не выбрана: ${String(cause)}`,
        severity: 'error',
        source: 'library',
      }).catch(() => undefined);
    }
  }

  function openBook(book: BookWithCover) {
    void ensureFormats();
    void loadNoteSets();
    openedBook = book;
  }

  export function closeBook() {
    openedBook = null;
  }

  export function resetBook() {
    openedBook = null;
  }

  export function showDetails() {
    const path = libraryRootUsed || libraryRoot;
    if (!path) {
      return;
    }
    openedBook = null;
    switcher?.showDetails();
  }

  export function openSwitcherFromHeader() {
    openSwitcher();
  }

  $effect(() => {
    onBookChange?.(openedBook ? openedBook.title : null);
  });

  const activeEntry = $derived.by((): ActiveLibraryEntry | null => {
    const path = libraryRootUsed || libraryRoot;
    if (!path) {
      return null;
    }
    const record = railEntries.find((entry) => entry.path === path);
    if (record) {
      return activeLibraryEntry(record);
    }
    return { path, label: lastSegment(path) };
  });

  $effect(() => {
    onActiveLibrary?.(activeEntry);
  });

  function bookFormats(book: Book): BookFormatInfo[] {
    return book.files
      .filter((file) => file.kind === 'book')
      .map((file) => {
        const format = file.format.toLowerCase();
        return { format, readable: supportedFormats.includes(format) };
      });
  }

  function bookFormat(book: Book): string {
    const formats = bookFormats(book);
    return (formats.find((entry) => entry.readable) ?? formats[0])?.format ?? '';
  }

  function canRead(book: Book): boolean {
    return bookFormats(book).some((entry) => entry.readable);
  }

  function bookFile(book: Book, format?: string): BookFile | undefined {
    if (format) {
      const target = format.toLowerCase();
      return book.files.find(
        (file) => file.kind === 'book' && file.format.toLowerCase() === target,
      );
    }
    const target = bookFormat(book);
    return (
      book.files.find(
        (file) => file.kind === 'book' && file.format.toLowerCase() === target,
      ) ?? book.files.find((file) => file.kind === 'book')
    );
  }

  function bookPath(book: Book, format?: string): string {
    return absoluteBookPath(libraryRoot, bookFile(book, format)?.path ?? '');
  }

  function startReading(book: BookWithCover, format?: string) {
    onOpenInProject({
      path: bookPath(book, format),
      title: book.title,
      format: format || bookFormat(book),
    });
  }

  let openError: string | null = $state(null);

  let openingFormat: string | null = $state(null);

  async function openFormatFile(book: BookWithCover, format: string) {
    openError = null;
    openingFormat = format;
    try {
      await openBookFile(bookPath(book, format));
    } catch (e) {
      openError = String(e);
    } finally {
      openingFormat = null;
    }
  }

  onMount(() => {
    try {
      const stored = localStorage.getItem('library-view-mode');
      if (stored === 'grid' || stored === 'list') {
        viewMode = stored;
      }
    } catch {
    }
    let unlisten: (() => void) | undefined;
    void (async () => {
      unlisten = await listenEvent('source-catalog-changed', (value) => {
        void onCatalogChanged(value);
      });
      try {
        libraryRoot = await activeLibraryPath();
      } catch {
        libraryRoot = '';
      }
      if (libraryRoot) {
        librarySelected = true;
        libraryRootUsed = libraryRoot;
        railOpening = null;
        void ensureFormats();
        await load();
      }
    })();
    void loadRail();
    void refreshProperties();
    return () => {
      clearTimeout(searchTimer);
      unlisten?.();
    };
  });

  $effect(() => {
    const missing = pageBooks
      .filter((book) => book.hasCover !== false && coverUris[book.id] === undefined)
      .map((book) => book.id);
    if (missing.length > 0) {
      void loadPageCovers(missing);
    }
  });

  $effect(() => {
    if (visible) {
      void ensureFormats();
    }
  });
</script>

{#if openedBook}
  <BookPage
    book={openedBook}
    path={bookPath(openedBook)}
    formats={bookFormats(openedBook)}
    canRead={canRead(openedBook)}
    {formatsLoading}
    {openingFormat}
    {openError}
    {targetProjectName}
    {addingToProject}
    {addBlocked}
    userEntry={properties[bookPath(openedBook)] ?? {}}
    onOpenFolder={() => void openBookFolder(bookPath(openedBook as BookWithCover))}
    onSaveProperties={(entry) => void saveProperties(entry)}
    onResetProperties={() => void resetProperties()}
    onFilterBy={filterBy}
    onAdd={(format) => startReading(openedBook as BookWithCover, format)}
    onOpen={(format) => openFormatFile(openedBook as BookWithCover, format)}
    noteCount={openBookNotes.count}
    noteSetCount={openBookNotes.sets}
  />
{:else}
  
  <div class="relative flex min-h-0 min-w-0 flex-1">
    {#if visible}
    <LibrarySwitcher
      bind:this={switcher}
      bind:open={switcherOpen}
      required={switcherRequired}
      bind:detailsPath
      entries={railEntries}
      activePath={libraryRootUsed || libraryRoot || null}
      openingPath={railOpening}
      loading={railLoading}
      error={railError}
      onOpen={(path: string) => void openFromRail(path)}
      onAdd={() => void openRailAdd()}
      onChanged={() => void loadRail()}
      onReleased={() => void onCatalogChanged(null)}
    />
    {/if}

    <div class="flex min-h-0 min-w-0 flex-1 flex-col">
    {#if librarySelected}
      
      {#if addingToProject}
        
        <div
          class="flex flex-none flex-wrap items-center gap-x-3 gap-y-2 bg-primary px-4 py-2 text-primary-content tablet:px-6"
          data-testid="library-add-target"
        >
          <Icon name="tabs" class="h-4 w-4 shrink-0" />
          <span class="min-w-0 role-body">
            {t('app.library.addTo.banner', { name: addTargetName ?? '' })}
          </span>
          {#if addedCount > 0}
            <span class="role-caption opacity-85" data-testid="library-add-count">
              {t('app.library.addTo.added', { count: addedCount })}
            </span>
          {/if}
          <div class="grow"></div>
          <Button
            variant="ghost"
            size="sm"
            class="text-primary-content hover:bg-primary-content/15"
            testId="library-add-return"
            onclick={() => onReturnToProject?.()}
          >
            {t('app.library.addTo.return')}
          </Button>
        </div>
      {/if}
      <div
        class="flex flex-none flex-col gap-3 border-b border-base-content/10 bg-base-100 px-4 py-3 tablet:flex-row tablet:flex-wrap tablet:items-center tablet:gap-2 tablet:px-6 large-tablet:flex-nowrap"
        data-testid="library-controls"
      >
        <div class="flex min-w-0 items-center gap-2 tablet:min-w-0 tablet:flex-1">
          <Button
            variant={filtersOpen ? 'primary' : 'secondary'}
            testId="library-filters-open"
            title={t('app.library.filters.open')}
            ariaLabel={t('app.library.filters.open')}
            ariaPressed={filtersOpen}
            onclick={() => {
              filtersOpen = !filtersOpen;
            }}
          >
            <Icon name="layers" />
            <span class="max-tablet:hidden">{t('app.library.filters.open')}</span>
            {#if filterCount > 0}
              
              <span
                class="role-caption opacity-75"
                data-testid="library-filters-count">{filterCount}</span>
            {/if}
          </Button>

          <div class="flex min-w-0 flex-1 items-center gap-2">
            <SearchField
              bind:value={searchQuery}
              placeholder={t('app.search.books.placeholder')}
              ariaLabel={t('app.search.books.placeholder')}
              shown={viewBooks.length}
              total={mergedBooks.length}
              counterTestId="library-counter"
              clearable
              class="min-w-0 flex-1 tablet:max-w-[24rem]"
              oninput={onSearchInput}
            />
          </div>
        </div>

        
        <span class="hidden tablet:block tablet:w-6 tablet:flex-none" aria-hidden="true"></span>

        <div
          class="flex w-full min-w-0 items-center justify-end gap-2 tablet:w-auto tablet:flex-none"
        >
          <SortControl
            items={sortOptions}
            value={sortField}
            direction={sortDirection}
            ariaLabel={t('app.library.filters.sort')}
            testId="library-sort"
            selectClass="w-[9.5rem] tablet:w-[11rem]"
            onchange={(value) => chooseSort(value as SortField)}
            ondirection={(next) => (sortDirection = next)}
          />
          <SegmentedControl
            items={viewModeItems}
            value={viewMode}
            ariaLabel={t('app.library.modeLabel')}
            onchange={(next) => chooseViewMode(next as 'grid' | 'list')}
          />
        </div>
      </div>
    {/if}


    <div class="relative flex min-h-0 min-w-0 flex-1">
      {#if filtersOpen}
        <SidePanel
          title={t('app.library.filters.title')}
          testId="library-filters"
          side="left"
          class="w-full large-tablet:w-[19rem]"
          onClose={() => (filtersOpen = false)}
        >
          <div class="flex min-h-0 flex-1 flex-col">
            <div
              class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3 py-2"
              data-testid="library-filter-sections"
              bind:this={filterSections}
            >
              
              <label
                class="flex cursor-pointer items-center gap-2 rounded-field px-2 py-1.5 hover:bg-base-content/10"
              >
                <Checkbox
                  checked={filters.withoutCover}
                  onchange={() => chooseWithoutCover(!filters.withoutCover)}
                />
                <span class="min-w-0 flex-1 truncate role-body">
                  {t('app.library.filters.withoutCover')}
                </span>
              </label>

              {#each FACET_IDS as id (id)}
                {@const values = facets[id]}
                {@const selected = filters[id]}
                {#if values.length > 0}
                  
                  <section
                    class="flex flex-col gap-1 rounded-field transition-colors {highlightedFacet ===
 id
 ? 'bg-base-100 '
 : ''}"
                    use:registerFacet={id}
                    data-testid="library-facet-section-{id}"
                  >
                    <button
                      type="button"
                      class="flex w-full cursor-pointer items-center gap-1.5 rounded-field px-2 py-1 text-left transition-colors [font-family:inherit] hover:bg-base-content/10 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                      aria-expanded={isFacetExpanded(id)}
                      aria-controls="library-facet-{id}"
                      data-testid="library-facet-toggle-{id}"
                      onclick={() => toggleFacetSection(id)}
                    >
                      <Icon
                        name={isFacetExpanded(id) ? 'chevron-down' : 'chevron-right'}
                        class="h-3.5 w-3.5 shrink-0 text-base-content/70"
                      />
                      <span class="min-w-0 flex-1 truncate role-caption text-base-content/70">
                        {t(FACET_LABELS[id])}
                      </span>
                      {#if selected.length > 0}
                        <span
                          class="badge badge-primary badge-xs h-4 min-w-4 p-0"
                          title={t('app.library.filters.selected', { count: selected.length })}
                          data-testid="library-facet-count-{id}"
                        >
                          {selected.length}
                        </span>
                      {/if}
                    </button>
                    {#if isFacetExpanded(id)}
                      <div id="library-facet-{id}">
                        <FilterList
                          items={values}
                          {selected}
                          onToggle={(value) => onFacetToggle(id, value)}
                          searchPlaceholder={t('app.library.filters.search')}
                          emptyText={t('app.library.filters.notFound')}
                          testId="library-facet-{id}"
                        />
                      </div>
                    {/if}
                  </section>
                {/if}
              {/each}
            </div>
            <div
              class="flex flex-none items-center gap-2 px-3 py-2"
            >
              <Button
                variant="ghost"
                size="sm"
                disabled={filterCount === 0}
                onclick={resetFilters}
              >
                {t('app.library.filters.reset')}
              </Button>
            </div>
          </div>
        </SidePanel>
      {/if}

      <ScrollArea testId="library-page" class="mt-4 px-4 tablet:mt-5 tablet:px-6">
        <div bind:this={listTop} aria-hidden="true"></div>
        {#if railOpeningCatalog}
          <Skeleton rows={3} rowClass="h-[calc(var(--spacing)*64)]" testId="library-loading" />
        {:else if !librarySelected}
          <EmptyState
            icon="library"
            title={t('app.library.empty.noLibrary.title')}
            description={t('app.library.empty.noLibrary.description')}
            testId="library-not-selected"
          />
        {:else if loading && books.length === 0}
          <Skeleton rows={3} rowClass="h-[calc(var(--spacing)*64)]" />
        {:else if error}
          <ErrorState message={error} testId="library-error" />
        {:else if books.length === 0}
          <EmptyState
            icon="book"
            title={t('app.library.empty.noBooks.title')}
            description={t('app.library.empty.noBooks.description')}
            testId="library-empty"
          />
        {:else if viewBooks.length === 0}
          <EmptyState
            icon="layers"
            title={t('app.library.empty.filtered.title')}
            description={t('app.library.empty.filtered.description')}
            testId="library-filtered-empty"
          />
        {:else if viewMode === 'grid'}
          <ul
            class="grid list-none gap-4 p-0 [grid-template-columns:repeat(auto-fill,minmax(8rem,1fr))] tablet:gap-6 tablet:[grid-template-columns:repeat(auto-fill,minmax(10rem,1fr))] desktop:[grid-template-columns:repeat(auto-fill,minmax(12rem,1fr))] large-desktop:[grid-template-columns:repeat(auto-fill,minmax(14rem,1fr))]"
            data-testid="library-grid"
          >
            {#each pageBooksWithCovers as book (book.id)}
              
              <li class="flex flex-col">
                <button
                  class="card group flex w-full flex-1 cursor-pointer flex-col gap-2 rounded-box border border-base-content/10 bg-base-100 p-2 text-left transition-colors hover:bg-base-200"
                  type="button"
                  title={book.title}
                  onclick={() => openBook(book)}
                >
                  
                  <span class="relative block overflow-hidden rounded-field">
                    <BookCover
                      src={book.coverUri ?? null}
                    />
                  </span>
                  <div class="min-w-0">
                    <h2 class="line-clamp-2 role-subtitle" title={book.title}>{book.title}</h2>
                    <p class="mt-1 truncate role-caption text-base-content/70">
                      {authorNames(book)}
                    </p>
                  </div>
                </button>
                
                {#if addingToProject && !addBlocked}
                  <Button
                    variant="secondary"
                    size="sm"
                    class="w-full"
                    testId="library-quick-add"
                    onclick={() => startReading(book)}
                  >
                    <Icon name="plus" />
                    {t('app.library.addTo.addTab')}
                  </Button>
                {/if}
              </li>
            {/each}
          </ul>
        {:else}
          <ul
            class="card m-0 flex list-none flex-col divide-y divide-base-content/10 overflow-hidden rounded-box border border-base-content/10 bg-base-100 p-0"
            data-testid="library-list"
          >
            {#each pageBooksWithCovers as book (book.id)}
              <li>
                <button
                  class="flex w-full cursor-pointer items-center gap-3 p-2 text-left transition-colors [font-family:inherit] hover:bg-base-content/10"
                  type="button"
                  title={book.title}
                  onclick={() => openBook(book)}
                >
                  <span class="block h-[calc(var(--spacing)*18)] w-[calc(var(--spacing)*12)] shrink-0">
                    <BookCover src={book.coverUri ?? null} class="h-full w-[calc(var(--spacing)*12)] rounded-selector" />
                  </span>
                  <span class="min-w-0 flex-1">
                    <span class="block truncate role-title">{book.title}</span>
                    <span class="mt-0.5 block truncate role-caption text-base-content/70">
                      {authorNames(book)}
                    </span>
                  </span>
                  <Icon name="chevron-right" class="h-4 w-4 shrink-0 text-base-content/70" />
                </button>
                {#if addingToProject && !addBlocked}
                  <div class="px-2 pb-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      testId="library-quick-add"
                      onclick={() => startReading(book)}
                    >
                      <Icon name="plus" />
                      {t('app.library.addTo.addTab')}
                    </Button>
                  </div>
                {/if}
              </li>
            {/each}
          </ul>
        {/if}
      </ScrollArea>
    </div>

    
    {#if librarySelected}
      
      {#if totalPages > 1}
        <nav
          class="flex h-[var(--book-bar-height)] flex-none items-center gap-2 border-t border-base-content/10 bg-base-100 px-4 tablet:px-6"
          aria-label={t('app.library.page.label')}
          data-testid="library-pagination"
        >
          {#if libraryPath}
            <PathField
              value={libraryPath}
              class="mr-auto max-w-full"
              nowrap
              testId="library-path"
            />
          {/if}
          <span
            class="ml-auto hidden truncate role-caption text-base-content/70 large-tablet:block"
          >
            {t('app.library.page.status', { page: currentPage, total: totalPages })}
          </span>
          <div class="ml-auto flex flex-none items-center gap-0.5 large-tablet:ml-3">
            <Button
              variant="ghost"
              size="icon"
              title={t('app.library.page.first')}
              ariaLabel={t('app.library.page.first')}
              disabled={currentPage <= 1}
              onclick={() => goToPage(1)}
            >
              <Icon name="chevrons-left" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              title={t('app.library.page.prev')}
              ariaLabel={t('app.library.page.prev')}
              disabled={currentPage <= 1}
              onclick={() => goToPage(currentPage - 1)}
            >
              <Icon name="chevron-left" />
            </Button>
            {#each pageItems as item (item)}
              <Button
                variant={item === currentPage ? 'primary' : 'ghost'}
                size="sm"
                class="w-[2.25rem] px-0 {item === currentPage ? '' : 'hidden phone:inline-flex'}"
                title={t('app.library.page.go', { page: item })}
                ariaLabel={t('app.library.page.go', { page: item })}
                ariaCurrent={item === currentPage ? 'page' : undefined}
                onclick={() => goToPage(item)}
              >
                {item}
              </Button>
            {/each}
            <Button
              variant="ghost"
              size="icon"
              title={t('app.library.page.next')}
              ariaLabel={t('app.library.page.next')}
              disabled={currentPage >= totalPages}
              onclick={() => goToPage(currentPage + 1)}
            >
              <Icon name="chevron-right" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              title={t('app.library.page.last')}
              ariaLabel={t('app.library.page.last')}
              disabled={currentPage >= totalPages}
              onclick={() => goToPage(totalPages)}
            >
              <Icon name="chevrons-right" />
            </Button>
          </div>
        </nav>
      {/if}
    {/if}
    </div>
  </div>
{/if}
