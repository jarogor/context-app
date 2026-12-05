<script lang="ts">
  import { currentLocale, t } from '@context/i18n';
  import { onMount } from 'svelte';
  import {
    Button,
    EmptyState,
    EntityList,
    ErrorState,
    ErrorToast,
    Icon,
    IconButton,
    Input,
    PageShell,
    SearchField,
    SidePanel,
    Skeleton,
    SortControl,
    Spinner,
    createAsyncState,
    type MenuAction,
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
    type Note,
  } from '../notes/notes';
  import { bookChoices, type BookChoice } from '../library/library';
  import SetBookDialog, { type SetBookTarget } from './SetBookDialog.svelte';
  import { bookFileName, librarySets, noteCountLabel } from './notes-library';

  /** Проект для выбора проекта открытия набора. */
  interface ProjectOption {
    /** Идентификатор проекта. */
    id: string;
    /** Человекочитаемое имя. */
    name: string;
  }

  /** Реестр наборов заметок всех книг. */
  interface Props {
    /** Наборы всех книг (агрегат `list_all_sets`). */
    sets: NoteSet[];
    /** Проекты реестра. */
    projects?: ProjectOption[];
    /** Где открывали наборы: набор → проекты, свежие первыми. */
    projectHistory?: Record<string, string[]>;
    /** Загружается ли реестр. */
    loading?: boolean;
    /** Ошибка загрузки реестра, иначе пустая строка. */
    error?: string;
    /** Открыть набор в выбранном проекте. */
    onOpenSet?: (set: NoteSet, projectId: string) => void;
    /** Открыть заметку набора в выбранном проекте. */
    onOpenNote?: (set: NoteSet, note: Note, projectId: string) => void;
    /** Создать проект и открыть в нём набор. */
    onCreateProject?: (set: NoteSet, name: string, note: Note | null) => void;
  }

  let {
    sets,
    projects = [],
    projectHistory = {},
    loading = false,
    error = '',
    onOpenSet,
    onOpenNote,
    onCreateProject,
  }: Props = $props();

  /** Состояние импорта, экспорта и привязки книги. */
  const fileState = createAsyncState();

  /** Набор, которому пользователь указывает книгу (диалог открыт). */
  let bindTarget = $state<SetBookTarget | null>(null);

  /** Книги библиотеки для диалога выбора. */
  let bindBooks = $state<BookChoice[]>([]);

  /** Загружаются ли книги библиотеки. */
  let booksLoading = $state(false);

  /** Ошибка загрузки книг библиотеки, иначе пустая строка. */
  let booksError = $state('');

  /** Запрос поиска по реестру. */
  let query = $state('');

  /** Идентификаторы раскрытых наборов. */
  let expandedIds = $state<string[]>([]);

  /** Набор, для которого открыта панель выбора проекта. */
  let selectedSetId = $state<string | null>(null);

  /** Узкая компоновка: панель набора накладная. */
  let narrowWindow = $state(false);

  /** Показана ли панель на узком окне; на широком панель видна всегда. */
  let panelOpen = $state(true);

  /** Заметка, которая откроется в выбранном проекте. */
  let selectedNoteId = $state<string | null>(null);

  /** Запрос поиска проекта в панели. */
  let projectQuery = $state('');

  /** Раскрыт ли список остальных проектов: он за дополнительным шагом. */
  let otherProjectsOpen = $state(false);

  /** Показана ли форма создания проекта. */
  let creating = $state(false);

  /** Черновик имени нового проекта. */
  let newProjectName = $state('');

  /** Наборы реестра с учётом поиска. */
  const view = $derived(librarySets(sets, query));

  /** Поле порядка наборов: по дате изменения или по имени. */
  let sortField = $state<'changed' | 'name'>('changed');

  /** Направление порядка. */
  let sortDirection = $state<SortDirection>('desc');

  /** Варианты порядка наборов. */
  const sortOptions = $derived([
    { value: 'changed', label: t('app.notes.library.sort.changed') },
    { value: 'name', label: t('app.notes.library.sort.name') },
  ]);

  /** Смена поля порядка: направление берётся удобное для поля. */
  function chooseSort(value: string) {
    sortField = value === 'name' ? 'name' : 'changed';
    sortDirection = sortField === 'name' ? 'asc' : 'desc';
    rememberSort();
  }

  /** Переключение направления порядка. */
  function chooseSortDirection(next: SortDirection) {
    sortDirection = next;
    rememberSort();
  }

  /** Запоминание порядка в браузере: он переживает перезапуск. */
  function rememberSort() {
    try {
      localStorage.setItem('notes-library-sort', sortField);
      localStorage.setItem('notes-library-sort-direction', sortDirection);
    } catch {
      /* Хранилище недоступно — порядок остаётся в состоянии страницы. */
    }
  }

  /** Наборы после поиска, в выбранном порядке. */
  const visibleSets = $derived.by(() => {
    const factor = sortDirection === 'asc' ? 1 : -1;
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

  /** При непустом поиске наборы раскрываются, чтобы были видны найденные заметки. */
  const searching = $derived(query.trim().length > 0);

  /** Общее число заметок в реестре. */
  const totalNotes = $derived(
    view.reduce((sum, set) => sum + set.noteItems.length, 0),
  );

  /** Сводка реестра: наборы, заметки и книги. */
  const summary = $derived(
    [
      t('app.notes.library.summarySets', { count: sets.length }),
      t('app.notes.library.summaryNotes', { count: totalNotes }),
      t('app.notes.library.summaryBooks', {
        count: new Set(view.filter((set) => set.hasBook).map((set) => set.bookKey)).size,
      }),
    ].join(' · '),
  );

  /** Текущие имена проектов реестра. */
  const projectNames = $derived(new Map(projects.map((item) => [item.id, item.name])));

  /** Набор, для которого открыта панель. */
  const selectedSet = $derived(sets.find((set) => set.id === selectedSetId) ?? null);

  /** Показывать ли панель: на широком окне всегда, на узком — по выбору. */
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

  /** Места, где набор уже открывали (только существующие, свежие первыми). */
  const history = $derived.by(() => {
    const ids = selectedSetId ? projectHistory[selectedSetId] ?? [] : [];
    const byId = new Map(projects.map((item) => [item.id, item]));
    return ids.map((id) => byId.get(id)).filter((item): item is ProjectOption => !!item);
  });

  /** Остальные проекты, где набор ещё не открывали. */
  const otherProjects = $derived.by(() => {
    const known = new Set(history.map((item) => item.id));
    return projects.filter((item) => !known.has(item.id));
  });

  /** Совпадение проекта с запросом панели. */
  function matchesProject(item: ProjectOption): boolean {
    const needle = projectQuery.trim().toLowerCase();
    return !needle || item.name.toLowerCase().includes(needle);
  }

  const filteredHistory = $derived(history.filter(matchesProject));
  const filteredOthers = $derived(otherProjects.filter(matchesProject));

  /** Поиск проекта не дал результатов при непустом запросе. */
  const projectNotFound = $derived(
    projectQuery.trim().length > 0 &&
      filteredHistory.length === 0 &&
      filteredOthers.length === 0,
  );

  /** Последний проект набора, если он ещё существует. */
  function lastProjectName(set: (typeof view)[number]): string {
    for (const id of projectHistory[set.id] ?? []) {
      const name = projectNames.get(id);
      if (name) {
        return name;
      }
    }
    return '';
  }

  /** Раскрыт ли набор: раскрытые пользователем или поиск по содержимому. */
  function isExpanded(id: string): boolean {
    return searching || expandedIds.includes(id);
  }

  /** Переключение раскрытия набора. */
  function toggle(id: string) {
    expandedIds = expandedIds.includes(id)
      ? expandedIds.filter((candidate) => candidate !== id)
      : [...expandedIds, id];
  }

  /** Открытие панели выбора проекта для набора; набор без книги не открывается. */
  function selectSet(id: string) {
    if (!bookBound(id)) {
      return;
    }
    selectedSetId = id;
    selectedNoteId = null;
    panelOpen = true;
    projectQuery = '';
    otherProjectsOpen = false;
    creating = false;
    newProjectName = '';
  }

  /**
   * Открытие набора в проекте прямо из строки.
   *
   * Если набор открывали раньше, он идёт туда же (история свежая первой) —
   * это самый частый случай. Без истории открывается панель выбора проекта.
   */
  function openSet(set: (typeof view)[number]) {
    const target = sets.find((item) => item.id === set.id);
    if (!target) {
      return;
    }
    const place = projectHistory[set.id]?.[0];
    if (place) {
      onOpenSet?.(target, place);
      return;
    }
    selectSet(set.id);
  }

  /** Выбор заметки: панель выбора проекта открывается для её набора. */
  function selectNote(setId: string, note: Note) {
    if (!bookBound(setId)) {
      return;
    }
    selectedSetId = setId;
    selectedNoteId = note.id;
    panelOpen = true;
    otherProjectsOpen = false;
    creating = false;
  }

  /** Указана ли у набора книга: без неё набор нельзя открыть в проекте. */
  function bookBound(setId: string): boolean {
    return view.some((set) => set.id === setId && set.hasBook);
  }

  /** Закрытие панели; пользователь остаётся в реестре. */
  function closePanel() {
    selectedSetId = null;
    selectedNoteId = null;
    otherProjectsOpen = false;
    creating = false;
    newProjectName = '';
  }

  /** Пункты меню набора: заметки, книга и экспорт. */
  function actionsFor(set: (typeof view)[number]): MenuAction[] {
    return [
      {
        id: 'toggle',
        label: isExpanded(set.id)
          ? t('app.notes.library.hideNotes')
          : t('app.notes.library.showNotes'),
      },
      {
        id: 'bind',
        label: set.hasBook
          ? t('app.notes.library.rebindBook')
          : t('app.notes.library.bindBook'),
        icon: 'book',
        separatorBefore: true,
        disabled: fileState.loading,
      },
      {
        id: 'export',
        label: t('app.notes.library.export'),
        icon: 'upload',
        disabled: fileState.loading,
      },
    ];
  }

  /** Выполнение пункта меню набора. */
  function runSetAction(set: (typeof view)[number], action: string) {
    if (action === 'export') {
      void runExport(set);
      return;
    }
    if (action === 'bind') {
      void openBind(set);
      return;
    }
    toggle(set.id);
  }

  /** Экспорт набора в файл: содержимое готовит плагин, сохраняет ядро. */
  async function runExport(set: (typeof view)[number]) {
    await fileState.run(() => exportNoteSet(set.id, set.bookName));
  }

  /** Импорт набора: набор принимается всегда, книга указывается позже. */
  async function runImport() {
    const prepared = await fileState.run(() => prepareNoteSetImport());
    if (!prepared) {
      return;
    }
    await fileState.run(() => completeNoteSetImport(prepared));
  }

  /** Открытие диалога указания книги для набора. */
  async function openBind(set: (typeof view)[number]) {
    bindTarget = {
      id: set.id,
      name: set.name,
      noteCount: set.noteItems.length,
      bookHint: set.bookHint || set.bookName,
    };
    await loadBooks();
  }

  /** Загрузка книг библиотеки для диалога выбора. */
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

  /** Привязка набора к выбранной книге этого хранилища. */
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

  /** Указание файла книги, которой нет в библиотеке. */
  async function pickBindBookFile() {
    const book = await fileState.run(() => pickBookFile());
    if (book) {
      await acceptBind(book);
    }
  }

  /** Закрытие диалога указания книги. */
  function closeBind() {
    bindTarget = null;
    bindBooks = [];
    booksError = '';
  }

  /** Открытие набора (и выбранной заметки) в указанном месте. */
  function chooseProject(projectId: string) {
    const set = selectedSet;
    if (!set) {
      return;
    }
    const note = selectedNoteId ? set.notes.find((item) => item.id === selectedNoteId) ?? null : null;
    if (note) {
      onOpenNote?.(set, note, projectId);
    } else {
      onOpenSet?.(set, projectId);
    }
  }

  /** Создание проекта для выбранного набора. */
  function createProject() {
    const set = selectedSet;
    const name = newProjectName.trim();
    if (!set || !name) {
      return;
    }
    const note = selectedNoteId ? set.notes.find((item) => item.id === selectedNoteId) ?? null : null;
    onCreateProject?.(set, name, note);
  }

  /** Показ формы создания проекта. */
  function startCreating() {
    creating = true;
    newProjectName = '';
  }

  /** Скрытие формы создания. */
  function cancelCreating() {
    creating = false;
    newProjectName = '';
  }

  /** Метаинформация набора: дата, файл книги и последний проект. */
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
    items.push({
      icon: 'book',
      value: set.hasBook ? set.bookName : t('app.notes.library.noBook'),
      title: set.hasBook ? set.bookName : t('app.notes.library.noBookHint'),
      // Без книги набор не открыть: надпись выделена, чтобы это было видно сразу.
      strong: !set.hasBook,
      mono: set.hasBook,
      testId: set.hasBook ? 'notes-library-book' : 'notes-library-no-book',
    });
    const project = lastProjectName(set);
    if (project) {
      items.push({
        icon: 'project',
        value: project,
        title: t('app.notes.library.project', { name: project }),
        testId: 'notes-library-project',
      });
    }
    return items;
  }
</script>

  <PageShell
    testId="notes-library"
    title={t('app.notes.library.title')}
    subtitle={summary}
    panel
    panelOpen={showPanel}
    {loading}
    {error}
    empty={!loading && !error && view.length === 0}
    emptyIcon="note"
    emptyTitle={query ? t('app.notes.library.notFound.title') : t('app.notes.library.empty.title')}
    emptyTestId="notes-library-empty"
  >
    {#snippet actions()}
      <p class="m-0 max-w-[46ch] role-caption text-[var(--muted-foreground)]">
        {t('app.notes.library.hint')}
      </p>
    {/snippet}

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
      <!--
        Полоса управления как в списках библиотек: импорт — слева от поиска,
        справа — порядок наборов. Счётчик найденного живёт внутри поля поиска,
        общее число заметок — рядом с ним.
      -->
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
          <!-- Общее число заметок стоит рядом с поиском: оно про весь реестр,
               а не про найденное по запросу. -->
          <dl
            class="flex flex-none items-center gap-1.5 role-caption text-[var(--muted-foreground)]"
            data-testid="notes-total-counter"
          >
            <dt>{t('app.notes.library.notes')}</dt>
            <dd>{totalNotes}</dd>
          </dl>
        {/if}
        <!--
          Порядок всегда справа. На узком окне группа занимает всю ширину, но
          прижата к правому краю.
        -->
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

    <EntityList
      items={visibleSets}
      key={(set) => set.id}
      container="div"
      itemTestId="notes-library-set"
      buttonTestId="notes-library-set-toggle"
      expanded={(set) => isExpanded(set.id)}
      selected={(set) => selectedSetId === set.id}
      disabled={(set) => !set.hasBook}
      onSelect={(set) => selectSet(set.id)}
      metaItems={metaItems}
      metaTestId="notes-library-set-meta"
      actions={actionsFor}
      actionsLabel={t('app.notes.library.actionsLabel')}
      onAction={(set, action) => runSetAction(set, action)}
    >
      {#snippet titleContent(set)}
        <span
          class="inline-flex size-5 shrink-0 items-center justify-center rounded-[var(--radius)] bg-[var(--background)] text-[var(--muted-foreground)] transition-transform"
          class:text-[var(--primary)]={isExpanded(set.id)}
          class:rotate-90={isExpanded(set.id)}
        >
          <Icon name="chevron-right" class="h-3.5 w-3.5" />
        </span>
        <span class="min-w-0 flex-1 truncate role-title" data-testid="notes-library-set-name">
          {set.name}
        </span>
      {/snippet}

      {#snippet trailing(set)}
        <span class="flex shrink-0 items-center gap-2">
          <span class="role-caption text-[var(--muted-foreground)]" data-testid="notes-library-count">
            {noteCountLabel(set.noteItems.length)}
          </span>
          {#if set.hasBook}
            <Button
              variant="secondary"
              size="sm"
              testId="notes-library-open"
              onclick={() => openSet(set)}
            >
              <Icon name="project" />
              {t('app.notes.library.openInProject')}
            </Button>
          {:else}
            <Button
              variant="secondary"
              size="sm"
              testId="notes-library-bind"
              onclick={() => openBind(set)}
            >
              <Icon name="book" />
              {t('app.notes.library.bindBook')}
            </Button>
          {/if}
        </span>
      {/snippet}

      {#snippet body(set)}
        {#if isExpanded(set.id)}
          {#if set.noteItems.length === 0}
            <p class="px-3 role-body text-[var(--muted-foreground)]" data-testid="notes-library-set-empty">
              {t('app.notes.library.noNotesInSet')}
            </p>
          {:else}
            <div
              class="bg-[var(--surface-inset)] p-2 pl-4"
              data-testid="notes-library-notes"
            >
              <ul class="m-0 flex list-none flex-col gap-1 p-0">
                {#each set.noteItems as item (item.note.id)}
                  <NoteEntry
                    {item}
                    selected={selectedNoteId === item.note.id}
                    onclick={(note) => selectNote(set.id, note)}
                  />
                {/each}
              </ul>
            </div>
          {/if}
        {/if}
      {/snippet}
    </EntityList>

    <!--
      Подсказка внизу реестра: набор одинаков для любого формата, потому что
      принадлежит книге, а не файлу. Импортированный набор привязывается к
      книге хранилища.
    -->
    <p
      class="m-0 px-1 role-caption text-[var(--muted-foreground)]"
      data-testid="notes-library-hint"
    >
      {t('app.notes.library.formatsHint')}
    </p>

    {#snippet side()}
    {#if selectedSet && showPanel}
        <!--
          Панель — отдельная колонка справа на всю высоту раздела, как главное
          меню: шапка, поиск и список наборов остаются слева. Внутри — где
          открывали набор и остальные проекты; вид общий с панелями библиотеки
          и проекта. На узком окне панель накладная и занимает область целиком.
        -->
        <SidePanel
          title={selectedSet.name}
          flush
          testId="notes-set-panel"
          onClose={closePanel}
          class="w-[var(--section-panel-width)] max-large-tablet:w-auto"
        >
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
            <code
              class="block break-all rounded-[var(--radius)] bg-[var(--code-surface)] px-2 py-1.5 font-mono role-caption text-[var(--foreground)]"
              data-testid="notes-set-book"
            >
              {bookFileName(selectedSet.bookKey)}
            </code>

            {#if filteredHistory.length > 0}
              <section class="flex flex-col gap-2">
                <h3 class="role-subtitle text-[var(--muted-foreground)]">
                  {t('app.notes.library.history')}
                </h3>
                <ul class="m-0 flex list-none flex-col gap-1.5 p-0">
                  {#each filteredHistory as item, index (item.id)}
                    <li>
                      {#if index === 0}
                        <!--
                          Главное действие панели: набор в основном открывают там,
                          где его открывали в последний раз. Кнопка основного веса
                          отличается от остальных мест, которые остаются тихими
                          строками.
                        -->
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
                          class="flex w-full cursor-pointer items-center gap-2 rounded-[var(--radius)] px-3 py-1.5 text-left role-body text-[var(--muted-foreground)] transition-colors [font-family:inherit] hover:bg-[var(--surface-hover)] hover:text-[var(--foreground)]"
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
                <!--
                  Остальные проекты — редкий путь, поэтому они за дополнительным
                  шагом: раздел свёрнут, пока пользователь его не раскрыл. Место
                  из истории остаётся основным и не прячется.
                -->
                <button
                  type="button"
                  class="flex cursor-pointer items-center gap-1.5 rounded-[var(--radius)] px-1 py-1 text-left role-subtitle text-[var(--muted-foreground)] transition-colors [font-family:inherit] hover:text-[var(--foreground)] focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:outline-none"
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
                          class="flex w-full cursor-pointer items-center gap-2 rounded-[var(--radius)] px-3 py-1.5 text-left role-body text-[var(--muted-foreground)] transition-colors [font-family:inherit] hover:bg-[var(--surface-hover)] hover:text-[var(--foreground)]"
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
              <p class="text-[var(--muted-foreground)]" data-testid="notes-set-project-empty">
                {t('app.notes.library.noProjectsFound')}
              </p>
            {/if}

            <div class="mt-auto flex flex-col gap-2 pt-3">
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
                    class="flex h-8 w-8 flex-none cursor-pointer items-center justify-center rounded-[var(--radius)] text-[var(--muted-foreground)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--foreground)]"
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
                  class="flex cursor-pointer items-center gap-2 rounded-[var(--radius)] px-1 py-1 text-left role-body text-[var(--muted-foreground)] transition-colors [font-family:inherit] hover:text-[var(--foreground)]"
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
