<script lang="ts">
  import { currentLocale, t } from '@context/i18n';
  import { onMount } from 'svelte';
  import {
    Button,
    EmptyState,
    ErrorState,
    ErrorToast,
    Icon,
    IconButton,
    Input,
    MetaList,
    PageShell,
    SearchField,
    SidePanel,
    Skeleton,
    SortControl,
    Spinner,
    createAsyncState,
    type MetaItem,
    type SortDirection,
  } from '@context/ui';
  import { formatDateTime } from '../../shared/format';
  import { NARROW_MAX_WIDTH } from '../../shared/breakpoints';
  import NoteEntry from '../notes/NoteEntry.svelte';
  import {
    bindNoteSetBook,
    completeNoteSetImport,
    exportNoteSet,
    pickBookFile,
    prepareNoteSetImport,
    type NoteSet,
  } from '../notes/notes';
  import { bookChoices, type BookChoice } from '../library/library';
  import SetBookDialog, { type SetBookTarget } from './SetBookDialog.svelte';
  import { bookFileName, librarySets, noteCountLabel } from './notes-library';

  interface ProjectOption {
    id: string;
    name: string;
  }

  interface Props {
    sets: NoteSet[];
    projects?: ProjectOption[];
    projectHistory?: Record<string, string[]>;
    loading?: boolean;
    error?: string;
    onOpenSet?: (set: NoteSet, projectId: string) => void;
    onCreateProject?: (set: NoteSet, name: string) => void;
  }

  let {
    sets,
    projects = [],
    projectHistory = {},
    loading = false,
    error = '',
    onOpenSet,
    onCreateProject,
  }: Props = $props();

  const fileState = createAsyncState();

  let bindTarget = $state<SetBookTarget | null>(null);

  let bindBooks = $state<BookChoice[]>([]);

  let booksLoading = $state(false);

  let booksError = $state('');

  let query = $state('');

  let expandedIds = $state<string[]>([]);

  let selectedSetId = $state<string | null>(null);

  let narrowWindow = $state(false);

  let panelOpen = $state(true);

  let projectQuery = $state('');

  let otherProjectsOpen = $state(false);

  let creating = $state(false);

  let newProjectName = $state('');

  const view = $derived(librarySets(sets, query));

  let sortField = $state<'changed' | 'name'>('changed');

  let sortDirection = $state<SortDirection>('desc');

  const sortOptions = $derived([
    { value: 'changed', label: t('app.notes.library.sort.changed') },
    { value: 'name', label: t('app.notes.library.sort.name') },
  ]);

  function chooseSort(value: string) {
    sortField = value === 'name' ? 'name' : 'changed';
    sortDirection = sortField === 'name' ? 'asc' : 'desc';
    rememberSort();
  }

  function chooseSortDirection(next: SortDirection) {
    sortDirection = next;
    rememberSort();
  }

  function rememberSort() {
    try {
      localStorage.setItem('notes-library-sort', sortField);
      localStorage.setItem('notes-library-sort-direction', sortDirection);
    } catch {
    }
  }

  const visibleSets = $derived.by(() => {    const factor = sortDirection === 'asc' ? 1 : -1;
    return [...view].sort((left, right) => {
      if (sortField === 'name') {
        return factor * left.name.localeCompare(right.name, currentLocale());
      }
      const leftDate = left.updatedAtMillis || left.createdAtMillis;
      const rightDate = right.updatedAtMillis || right.createdAtMillis;
      const delta = leftDate - rightDate;
      return delta !== 0
        ? factor * delta
        : left.name.localeCompare(right.name, currentLocale());
    });
  });

  const searching = $derived(query.trim().length > 0);

  const totalNotes = $derived(
    view.reduce((sum, set) => sum + set.noteItems.length, 0),
  );

  const summary = $derived(
    [
      t('app.notes.library.summaryNotes', { count: totalNotes }),
      t('app.notes.library.summaryBooks', {
        count: new Set(view.filter((set) => set.hasBook).map((set) => set.bookKey)).size,
      }),
    ].join(' · '),
  );

  const projectNames = $derived(new Map(projects.map((item) => [item.id, item.name])));

  const selectedSet = $derived(sets.find((set) => set.id === selectedSetId) ?? null);

  const selectedView = $derived(view.find((set) => set.id === selectedSetId) ?? null);

  const showPanel = $derived(panelOpen || !narrowWindow);

  onMount(() => {
    const narrowQuery = window.matchMedia(NARROW_MAX_WIDTH);
    narrowWindow = narrowQuery.matches;
    panelOpen = !narrowQuery.matches;
    const onNarrowChange = () => {
      narrowWindow = narrowQuery.matches;
      if (narrowQuery.matches) {
        panelOpen = false;
      }
    };
    narrowQuery.addEventListener('change', onNarrowChange);
    return () => {
      narrowQuery.removeEventListener('change', onNarrowChange);
    };
  });

  const history = $derived.by(() => {
    const ids = selectedSetId ? projectHistory[selectedSetId] ?? [] : [];
    const byId = new Map(projects.map((item) => [item.id, item]));
    return ids.map((id) => byId.get(id)).filter((item): item is ProjectOption => !!item);
  });

  const otherProjects = $derived.by(() => {
    const known = new Set(history.map((item) => item.id));
    return projects.filter((item) => !known.has(item.id));
  });

  function matchesProject(item: ProjectOption): boolean {
    const needle = projectQuery.trim().toLowerCase();
    return !needle || item.name.toLowerCase().includes(needle);
  }

  const filteredHistory = $derived(history.filter(matchesProject));
  const filteredOthers = $derived(otherProjects.filter(matchesProject));

  const projectNotFound = $derived(
    projectQuery.trim().length > 0 &&
      filteredHistory.length === 0 &&
      filteredOthers.length === 0,
  );

  function lastProjectName(set: (typeof view)[number]): string {
    for (const id of projectHistory[set.id] ?? []) {
      const name = projectNames.get(id);
      if (name) {
        return name;
      }
    }
    return '';
  }

  function isExpanded(id: string): boolean {
    return searching || expandedIds.includes(id);
  }

  function selectSet(id: string) {
    const alreadyOpen = selectedSetId === id && expandedIds.includes(id);
    if (alreadyOpen) {
      expandedIds = expandedIds.filter((candidate) => candidate !== id);
      return;
    }
    selectedSetId = id;
    projectQuery = '';
    otherProjectsOpen = false;
    creating = false;
    newProjectName = '';
    expandedIds = [id];
    panelOpen = true;
  }

  function closePanel() {
    selectedSetId = null;
    panelOpen = false;
    otherProjectsOpen = false;
    creating = false;
    newProjectName = '';
  }


  async function runExport(set: (typeof view)[number]) {
    await fileState.run(() => exportNoteSet(set.id, set.bookName));
  }

  async function runImport() {
    const prepared = await fileState.run(() => prepareNoteSetImport());
    if (!prepared) {
      return;
    }
    await fileState.run(() => completeNoteSetImport(prepared));
  }

  async function openBind(set: (typeof view)[number]) {
    bindTarget = {
      id: set.id,
      name: set.name,
      noteCount: set.noteItems.length,
      bookHint: set.bookHint || set.bookName,
    };
    await loadBooks();
  }

  async function loadBooks() {
    booksLoading = true;
    booksError = '';
    try {
      bindBooks = await bookChoices();
    } catch (cause) {
      booksError = String(cause);
    } finally {
      booksLoading = false;
    }
  }

  async function acceptBind(book: { key: string; title: string }) {
    const target = bindTarget;
    if (!target) {
      return;
    }
    const updated = await fileState.run(() => bindNoteSetBook(target.id, book));
    if (updated) {
      closeBind();
    }
  }

  async function pickBindBookFile() {
    const book = await fileState.run(() => pickBookFile());
    if (book) {
      await acceptBind(book);
    }
  }

  function closeBind() {
    bindTarget = null;
    bindBooks = [];
    booksError = '';
  }

  function chooseProject(projectId: string) {
    const set = selectedSet;
    if (!set) {
      return;
    }
    onOpenSet?.(set, projectId);
  }

  function createProject() {
    const set = selectedSet;
    const name = newProjectName.trim();
    if (!set || !name) {
      return;
    }
    onCreateProject?.(set, name);
  }

  function startCreating() {
    creating = true;
    newProjectName = '';
  }

  function cancelCreating() {
    creating = false;
    newProjectName = '';
  }

  function metaItems(set: (typeof view)[number]): MetaItem[] {
    const changed = formatDateTime(set.updatedAtMillis);
    const created = formatDateTime(set.createdAtMillis);
    const items: MetaItem[] = [];
    if (changed) {
      items.push({
        icon: 'calendar',
        value: changed,
        title: t('app.notes.library.changed', { date: changed }),
      });
    } else if (created) {
      items.push({
        icon: 'calendar',
        value: created,
        title: t('app.notes.library.created', { date: created }),
      });
    }
    const project = lastProjectName(set);
    if (project) {
      items.push({
        icon: 'project',
        value: project,
        title: t('app.notes.library.project', { name: project }),
        testId: 'notes-library-project',
      });
    }
    items.push({
      icon: 'book',
      value: set.hasBook ? set.bookName : t('app.notes.library.noBook'),
      title: set.hasBook ? set.bookName : t('app.notes.library.noBookHint'),
      strong: !set.hasBook,
      mono: set.hasBook,
      breakBefore: true,
      testId: set.hasBook ? 'notes-library-book' : 'notes-library-no-book',
    });
    return items;
  }
</script>

  <PageShell
    testId="notes-library"
    panel
    width="full"
    panelOpen={showPanel}
    {loading}
    {error}
    empty={!loading && !error && view.length === 0}
    emptyIcon="note"
    emptyTitle={query ? t('app.notes.library.notFound.title') : t('app.notes.library.empty.title')}
    emptyTestId="notes-library-empty"
  >
    {#snippet loadingContent()}
      <div class="p-4" data-testid="notes-library-loading">
        <Skeleton rows={5} />
      </div>
    {/snippet}

    {#snippet errorContent()}
      <div class="p-4">
        <ErrorState message={error} testId="notes-library-error" />
      </div>
    {/snippet}

    {#snippet emptyContent()}
      <EmptyState
        icon="note"
        title={query ? t('app.notes.library.notFound.title') : t('app.notes.library.empty.title')}
        description={query
          ? t('app.search.changeQuery')
          : t('app.notes.library.empty.description')}
        testId="notes-library-empty"
      />
    {/snippet}

    {#snippet controls()}
      
      <div class="flex w-full min-w-0 flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          size="icon"
          disabled={fileState.loading}
          title={t('app.notes.library.importHint')}
          ariaLabel={t('app.notes.library.import')}
          onclick={runImport}
        >
          {#if fileState.loading}
            <Spinner class="h-4 w-4" />
          {/if}
          <Icon name="download" />
        </Button>
        <SearchField
          bind:value={query}
          placeholder={t('app.search.notes.placeholder')}
          ariaLabel={t('app.search.notes.placeholder')}
          shown={view.length}
          total={sets.length}
          counterTestId="notes-filter-counter"
          clearable
          class="min-w-0 flex-1 tablet:max-w-[22rem]"
        />
        {#if sets.length > 0}
          
          <p
            class="m-0 flex-none role-caption text-base-content/70"
            data-testid="notes-summary"
          >
            {summary}
          </p>
        {/if}
        
        <div class="flex w-full min-w-0 items-center justify-end gap-2 tablet:ml-auto tablet:w-auto">
          <div class="min-w-0 tablet:flex-none">
            <SortControl
              items={sortOptions}
              value={sortField}
              direction={sortDirection}
              ariaLabel={t('app.notes.library.sort.label')}
              testId="notes-library-sort"
              class="min-w-0"
              selectClass="min-w-0 tablet:w-[12rem] tablet:shrink-0"
              onchange={(value) => chooseSort(value)}
              ondirection={(next) => chooseSortDirection(next)}
            />
          </div>
        </div>
      </div>
    {/snippet}

    
    <ul class="m-0 flex list-none flex-col gap-3 p-0" data-testid="notes-library-sets">
      {#each visibleSets as set (set.id)}
        {@const expanded = isExpanded(set.id)}
        {@const selected = selectedSetId === set.id}
        <li
          class="card overflow-hidden text-base-content transition-colors {selected
            ? 'bg-primary/15 text-base-content'
            : 'bg-base-100'}"
          data-testid="notes-library-set"
          data-selected={selected ? 'true' : 'false'}
        >
          <div class="flex items-stretch">
            <button
              type="button"
              class="flex min-w-0 flex-1 cursor-pointer items-start gap-2 px-3.5 py-3 text-left transition-colors [font-family:inherit] {selected
                ? ''
                : 'hover:bg-base-content/10'}"
              data-testid="notes-library-set-toggle"
              aria-expanded={expanded}
              aria-current={selected ? 'true' : undefined}
              onclick={() => selectSet(set.id)}
            >
              <span class="flex shrink-0 items-center pt-0.5" aria-hidden="true">
                <Icon
                  name={expanded ? 'chevron-down' : 'chevron-right'}
                  class="h-3.5 w-3.5 opacity-70"
                />
              </span>
              <span class="flex min-w-0 flex-1 flex-col gap-1">
                <span class="flex min-w-0 items-center gap-2">
                  <span class="min-w-0 flex-1 truncate role-title" data-testid="notes-library-set-name">
                    {set.name}
                  </span>
                  <span
                    class="shrink-0 role-caption opacity-70"
                    data-testid="notes-library-count"
                  >
                    {noteCountLabel(set.noteItems.length)}
                  </span>
                </span>
                <span class="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1" data-testid="notes-library-set-meta">
                  <MetaList items={metaItems(set)} direction="row" />
                </span>
              </span>
            </button>
            {#if !set.hasBook}
              <div class="flex shrink-0 items-center pr-2">
                <Button
                  variant="secondary"
                  size="sm"
                  testId="notes-library-bind"
                  onclick={() => openBind(set)}
                >
                  <Icon name="book" />
                  {t('app.notes.library.bindBook')}
                </Button>
              </div>
            {/if}
          </div>
          {#if expanded}
            
            <div
              class="bg-base-200 p-3 text-base-content"
              data-testid="notes-library-notes"
            >
              <div class="notes-scroll max-h-[min(50vh,17rem)] overflow-y-auto">
                {#if set.noteItems.length === 0}
                  <p
                    class="m-0 role-body text-base-content/70"
                    data-testid="notes-library-set-empty"
                  >
                    {t('app.notes.library.noNotesInSet')}
                  </p>
                {:else}
                  <ul class="m-0 flex list-none flex-col gap-2 p-0">
                    {#each set.noteItems as item (item.note.id)}
                      <NoteEntry {item} static />
                    {/each}
                  </ul>
                {/if}
              </div>
            </div>
          {/if}
        </li>
      {/each}
    </ul>

    {#snippet side()}
    {#if selectedSet && showPanel}
        
        <SidePanel
          title={selectedSet.name}
          flush
          testId="notes-set-panel"
          onClose={closePanel}
          class="w-[var(--section-panel-width)] max-large-tablet:w-auto"
        >
          {#snippet banner()}
            
            <code
              class="block break-all rounded-field bg-base-100 px-3 py-2 font-mono role-caption text-base-content"
              data-testid="notes-set-book"
            >
              {bookFileName(selectedSet.bookKey)}
            </code>
          {/snippet}

          {#snippet search()}
            <Input
              bind:value={projectQuery}
              placeholder={t('app.notes.library.projectSearch')}
              ariaLabel={t('app.notes.library.projectSearch')}
              icon="search"
              clearable
            />
          {/snippet}

          <div class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-3">
            {#if !selectedView?.hasBook}
              
              <p class="m-0 role-body text-base-content/70" data-testid="notes-set-no-book">
                {t('app.notes.library.noBookHint')}
              </p>
            {:else}
            {#if filteredHistory.length > 0}
              <section class="flex flex-col gap-2">
                <h3 class="role-subtitle text-base-content/70">
                  {t('app.notes.library.history')}
                </h3>
                <ul class="m-0 flex list-none flex-col gap-1.5 p-0">
                  {#each filteredHistory as item, index (item.id)}
                    <li>
                      {#if index === 0}
                        
                        <Button
                          variant="primary"
                          class="w-full justify-start text-left"
                          testId="notes-set-history-item"
                          onclick={() => chooseProject(item.id)}
                        >
                          <Icon name="project" class="h-4 w-4" />
                          <span class="min-w-0 flex-1 truncate">{item.name}</span>
                        </Button>
                      {:else}
                        <button
                          type="button"
                          class="flex w-full cursor-pointer items-center gap-2 rounded-field px-3 py-1.5 text-left role-body text-base-content/70 transition-colors [font-family:inherit] hover:bg-base-content/10 hover:text-base-content"
                          data-testid="notes-set-history-item"
                          onclick={() => chooseProject(item.id)}
                        >
                          <Icon name="project" class="h-4 w-4 shrink-0" />
                          <span class="min-w-0 flex-1 truncate">{item.name}</span>
                        </button>
                      {/if}
                    </li>
                  {/each}
                </ul>
              </section>
            {/if}

            {#if filteredOthers.length > 0}
              <section class="flex flex-col gap-2">
                
                <button
                  type="button"
                  class="flex cursor-pointer items-center gap-1.5 rounded-field px-1 py-1 text-left role-subtitle text-base-content/70 transition-colors [font-family:inherit] hover:text-base-content focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                  aria-expanded={otherProjectsOpen}
                  data-testid="notes-set-others-toggle"
                  onclick={() => (otherProjectsOpen = !otherProjectsOpen)}
                >
                  <Icon
                    name={otherProjectsOpen ? 'chevron-down' : 'chevron-right'}
                    class="h-3.5 w-3.5 shrink-0"
                  />
                  {t('app.notes.library.allProjects')}
                </button>
                {#if otherProjectsOpen}
                  <ul class="m-0 flex list-none flex-col gap-1.5 p-0">
                    {#each filteredOthers as item (item.id)}
                      <li>
                        <button
                          type="button"
                          class="flex w-full cursor-pointer items-center gap-2 rounded-field px-3 py-1.5 text-left role-body text-base-content/70 transition-colors [font-family:inherit] hover:bg-base-content/10 hover:text-base-content"
                          data-testid="notes-set-project-item"
                          onclick={() => chooseProject(item.id)}
                        >
                          <Icon name="project" class="h-4 w-4 shrink-0" />
                          <span class="min-w-0 flex-1 truncate">{item.name}</span>
                        </button>
                      </li>
                    {/each}
                  </ul>
                {/if}
              </section>
            {/if}

            {#if projectNotFound}
              <p class="text-base-content/70" data-testid="notes-set-project-empty">
                {t('app.notes.library.noProjectsFound')}
              </p>
            {/if}
            {/if}

            <div class="mt-auto flex flex-col gap-2 pt-3">
              
              <Button
                variant="secondary"
                class="w-full justify-start text-left"
                disabled={fileState.loading}
                testId="notes-set-bind"
                onclick={() => selectedView && void openBind(selectedView)}
              >
                <Icon name="book" class="h-4 w-4" />
                {selectedView?.hasBook
                  ? t('app.notes.library.rebindBook')
                  : t('app.notes.library.bindBook')}
              </Button>
              <Button
                variant="secondary"
                class="w-full justify-start text-left"
                disabled={fileState.loading}
                testId="notes-set-export"
                onclick={() => selectedView && void runExport(selectedView)}
              >
                <Icon name="download" class="h-4 w-4" />
                {t('app.notes.library.export')}
              </Button>
              {#if creating}
                <div class="flex items-center gap-2">
                  <Input
                    bind:value={newProjectName}
                    placeholder={t('app.notes.library.newProject')}
                    ariaLabel={t('app.notes.library.newProject')}
                    class="min-w-0 flex-1"
                    onkeydown={(event) => {
                      if (event.key === 'Enter') {
                        createProject();
                      }
                    }}
                  />
                  <IconButton
                    action="add"
                    title={t('app.notes.library.create')}
                    ariaLabel={t('app.notes.library.create')}
                    disabled={!newProjectName.trim()}
                    onclick={createProject}
                  />
                  <button
                    type="button"
                    class="flex h-8 w-8 flex-none cursor-pointer items-center justify-center rounded-field text-base-content/70 transition-colors hover:bg-base-content/10 hover:text-base-content"
                    title={t('app.notes.library.cancelCreate')}
                    aria-label={t('app.notes.library.cancelCreate')}
                    onclick={cancelCreating}
                  >
                    <Icon name="close" class="h-4 w-4" />
                  </button>
                </div>
              {:else}
                <button
                  type="button"
                  class="flex cursor-pointer items-center gap-2 rounded-field px-1 py-1 text-left role-body text-base-content/70 transition-colors [font-family:inherit] hover:text-base-content"
                  data-testid="notes-set-create-project"
                  onclick={startCreating}
                >
                  <Icon name="plus" class="h-4 w-4 shrink-0" />
                  {t('app.notes.library.createProject')}
                </button>
              {/if}
            </div>
          </div>
        </SidePanel>
      {/if}
  {/snippet}

</PageShell>

<SetBookDialog
  open={bindTarget !== null}
  target={bindTarget}
  books={bindBooks}
  loading={booksLoading}
  error={booksError}
  onSelect={acceptBind}
  onPickFile={pickBindBookFile}
  onClose={closeBind}
/>

<ErrorToast message={fileState.error} />
