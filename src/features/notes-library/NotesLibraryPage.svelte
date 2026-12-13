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
    /** Создать проект и открыть в нём набор. */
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

  /** При непустом поиске наборы раскрываются, чтобы были видны найденные заметки. */
  const searching = $derived(query.trim().length > 0);

  /** Общее число заметок в реестре. */
  const totalNotes = $derived(
    view.reduce((sum, set) => sum + set.noteItems.length, 0),
  );

  /** Сводка реестра: заметки и книги.
   *
   * Число наборов уже показывает поле поиска («2 из 2»), поэтому в сводке его
   * нет: повтор того же значения удлинял строку без нового сведения.
   */
  const summary = $derived(
    [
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

  /** Тот же набор в виде строки реестра: имя файла, заметки и наличие книги. */
  const selectedView = $derived(view.find((set) => set.id === selectedSetId) ?? null);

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

  /** Выбор набора: раскрытие заметок и панель проекта — одно действие строки.
   *
   * Раскрытие больше не отдельный пункт меню: строка показывает свои заметки
   * сразу, как только её выбрали. Повторное нажатие по уже выбранной строке
   * сворачивает её — так заметки можно убрать, не выбирая другой набор.
   *
   * Набор без книги раскрывается так же: заметки принадлежат набору и читаются
   * без книги. Панель выбора проекта для него не открывается — открывать нечего,
   * а книгу указывают кнопкой рядом с названием.
   */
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
    // Раскрыт один набор: раскрытые заметки занимают место, и несколько
    // раскрытых наборов отодвигали бы друг друга без пользы.
    expandedIds = [id];
    panelOpen = true;
  }

  /**
   * Открытие набора в проекте прямо из строки.
   *
   * Выбор строки уже раскрыл заметки и панель: здесь остаётся только переход,
   * и он не срабатывает сам по себе — иначе выбор места был бы невозможен.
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

  /** Закрытие панели; пользователь остаётся в реестре.
   *
   * Закрывается и сама панель: на узком окне она накладная и закрывает список.
   * Прежнее закрытие сбрасывало только набор, панель оставалась «открытой»,
   * список под ней — скрытым, и страница оказывалась пустой.
   */
  function closePanel() {
    selectedSetId = null;
    panelOpen = false;
    otherProjectsOpen = false;
    creating = false;
    newProjectName = '';
  }

  /** Пункты порядка и действий больше не зависят от строки: меню набора нет.
   *
   * «Указать другую книгу» и «Экспорт» стоят в панели набора: это действия над
   * выбранным набором, а не над любой строкой списка, и в контекстном меню
   * каждой строки они были на виду у набора, который ещё не выбран.
   */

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

  /** Открытие набора в указанном месте. */
  function chooseProject(projectId: string) {
    const set = selectedSet;
    if (!set) {
      return;
    }
    onOpenSet?.(set, projectId);
  }

  /** Создание проекта для выбранного набора. */
  function createProject() {
    const set = selectedSet;
    const name = newProjectName.trim();
    if (!set || !name) {
      return;
    }
    onCreateProject?.(set, name);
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

  /** Метаинформация набора: дата, проект и книга — каждое своей строкой.
   *
   * Значения разного смысла и в строке сливались в одно предложение: набор,
   * который открывали в проекте и у книги, читался как одна длинная подпись.
   * Столбиком видно сразу, что где, и строки не перескакивают при разной длине
   * имени проекта и имени файла.
   */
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
      // Без книги набор не открыть: надпись выделена, чтобы это было видно сразу.
      strong: !set.hasBook,
      mono: set.hasBook,
      testId: set.hasBook ? 'notes-library-book' : 'notes-library-no-book',
    });
    return items;
  }
</script>

  <PageShell
    testId="notes-library"
    title={t('app.notes.library.title')}
    subtitle={t('app.notes.library.hint')}
    panel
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
          <!--
            Сводка стоит после поиска: она про весь реестр, а не про найденное.
            Число наборов сюда не входит — его показывает поле поиска, и повтор
            только удлинял строку.
          -->
          <p
            class="m-0 flex-none role-caption text-[var(--muted-foreground)]"
            data-testid="notes-summary"
          >
            {summary}
          </p>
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
      onSelect={(set) => selectSet(set.id)}
      metaItems={metaItems}
      metaDirection="column"
      metaTestId="notes-library-set-meta"
      class="bg-[var(--panel)] p-2"
      rowStyle={(set) =>
        selectedSetId === set.id
          ? '--row-fill-selected: var(--card); --row-ink-selected: var(--foreground); --row-fill-hover: var(--card); --row-ink-hover: var(--foreground)'
          : '--row-fill: transparent; --row-fill-hover: var(--surface-hover)'}
    >
      {#snippet titleContent(set)}
        <!--
          Стрелка — только признак раскрытия: своего цвета и подложки у неё нет,
          меняется лишь направление. Плашка и акцент делали из неё подобие
          кнопки, а раскрывает строка целиком.
        -->
        <span class="flex shrink-0 items-center" aria-hidden="true">
          <Icon
            name={isExpanded(set.id) ? 'chevron-down' : 'chevron-right'}
            class="h-3.5 w-3.5"
          />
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
            <!-- Пустой набор — та же область раскрытия: тот же тон, что у
                 выбранной строки, иначе под ней появлялась полоса другого цвета. -->
            <p
              class="m-0 rounded-b-[var(--radius)] bg-[var(--card)] px-4 pb-3 role-body text-[var(--muted-foreground)]"
              data-testid="notes-library-set-empty">
              {t('app.notes.library.noNotesInSet')}
            </p>
          {:else}
            <!--
              Область раскрытия — продолжение выбранной строки: тот же тон и
              скругление только снизу, сверху оно не рисуется, чтобы не было
              резкой границы со строкой.

              Порядок ступеней — как у списка вкладок: подложка списка `--panel`,
              выбранная строка и её раскрытие `--card`. Так выбранный набор
              виден и на подложке списка, и внутри раскрытия заметки лежат на
              углублённой `--panel`, а не сливаются с ним одним пятном.

              Поля слева и справа одинаковые, высота ограничена.
            -->
            <div
              class="rounded-b-[var(--radius)] bg-[var(--card)] px-4 pt-1 pb-3"
              data-testid="notes-library-notes"
            >
              <div
                class="max-h-[min(50vh,17rem)] overflow-y-auto rounded-[var(--radius)] bg-[var(--panel)] p-2"
                data-testid="notes-library-notes-list"
              >
                <ul class="m-0 flex list-none flex-col gap-1 p-0">
                  {#each set.noteItems as item (item.note.id)}
                    <NoteEntry {item} static />
                  {/each}
                </ul>
              </div>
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
          {#snippet banner()}
            <!--
              Книга набора стоит выше поиска: поиск ищет проекты для этой книги,
              и без неё непонятно, что именно открывается. Файл показан целиком,
              потому что книг с одинаковым именем в разных папках бывает больше
              одной.
            -->
            <code
              class="block break-all rounded-[var(--radius)] bg-[var(--code-surface)] px-3 py-2 font-mono role-caption text-[var(--foreground)]"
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
              <!--
                У набора нет книги: открывать в проекте нечего, поэтому вместо
                списка мест здесь сказано, что сделать. Книгу указывают кнопкой
                внизу панели.
              -->
              <p class="m-0 role-body text-[var(--muted-foreground)]" data-testid="notes-set-no-book">
                {t('app.notes.library.noBookHint')}
              </p>
            {:else}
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
            {/if}

            <div class="mt-auto flex flex-col gap-2 pt-3">
              <!--
                Действия над набором стоят в панели, а не в контекстном меню
                строки: книга и файл — свойства выбранного набора, и менять их
                логично там, где набор выбран. Обе кнопки одной ширины, порядок
                постоянен: «указать книгу» — над «экспортом».
              -->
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
