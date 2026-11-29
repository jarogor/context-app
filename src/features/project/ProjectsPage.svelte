<script lang="ts">
  import {
    ActionMenu,
    Badge,
    BookCover,
    Button,
    EmptyState,
    EntityList,
    Icon,
    IconButton,
    Input,
    PageShell,
    SearchField,
    SegmentedControl,
    SortControl,
    type MenuAction,
    type MetaItem,
    type SortDirection,
  } from '@context/ui';
  import { currentLocale, t } from '@context/i18n';
  import { onMount } from 'svelte';
  import { NARROW_MAX_WIDTH, PHONE_MAX_WIDTH } from '../../shared/breakpoints';
  import { formatDateTime } from '../../shared/format';
  import { pushDismissLayer } from '../hotkeys/dismiss-layer';
  import { cachedCovers, loadCovers, type CoverMap } from '../library/covers';

  /** Проект в списке. */
  interface ProjectItem {
    /** Идентификатор проекта. */
    id: string;
    /** Имя проекта. */
    name: string;
    /** Время создания (Unix, мс); необязательно. */
    createdAtMillis?: number;
    /** Время последнего открытия (Unix, мс); 0 — не открывали. */
    openedAtMillis?: number;
    /** Число открытых вкладок проекта. */
    bookCount?: number;
    /** Пути книг открытых вкладок — для превью обложек. */
    bookPaths?: string[];
  }

  interface Props {
    /** Проекты в порядке отображения. */
    projects: ProjectItem[];
    /** Идентификатор текущего (открытого) проекта. */
    currentId: string | null;
    /** Создание проекта с указанным именем. */
    onCreate: (name: string) => void;
    /** Открытие проекта. */
    onOpen: (id: string) => void;
    /** Переименование проекта. */
    onRename: (id: string, name: string) => void;
    /** Удаление проекта. */
    onRemove: (id: string) => void;
  }

  let { projects, currentId, onCreate, onOpen, onRename, onRemove }: Props = $props();

  /**
   * Открыто ли поле создания.
   *
   * На узком экране поле занимает всю ширину полосы управления и оттесняет
   * поиск. Поэтому оно показывается только по нажатию кнопки создания, а по
   * умолчанию на его месте стоит сама кнопка.
   */
  let composerOpen = $state(false);

  /** Узел поля создания: к нему ставится фокус при открытии. */
  let composerField = $state<HTMLInputElement | undefined>();

  onMount(() => {
    const query = window.matchMedia(NARROW_MAX_WIDTH);
    // Смена ширины закрывает поле: в широком окне оно и так всегда видно.
    const onChange = () => {
      composerOpen = false;
    };
    query.addEventListener('change', onChange);
    // Смартфон — подступень узкого окна: там плитка и список неразличимы.
    const phoneQuery = window.matchMedia(PHONE_MAX_WIDTH);
    phoneWindow = phoneQuery.matches;
    const onPhoneChange = (event: MediaQueryListEvent) => {
      phoneWindow = event.matches;
    };
    phoneQuery.addEventListener('change', onPhoneChange);
    // Режим показа и порядок переживают перезапуск: они хранятся в браузере,
    // как у книг и библиотек. По умолчанию порядок — по дате открытия,
    // последний открытый проект первым.
    try {
      const storedView = localStorage.getItem('projects-view-mode');
      if (storedView === 'grid' || storedView === 'list') {
        viewMode = storedView;
      }
      const storedSort = localStorage.getItem('projects-sort');
      if (storedSort === 'name' || storedSort === 'created' || storedSort === 'opened') {
        sortField = storedSort;
        sortDirection = storedSort === 'name' ? 'asc' : 'desc';
      }
      const storedDirection = localStorage.getItem('projects-sort-direction');
      if (storedDirection === 'asc' || storedDirection === 'desc') {
        sortDirection = storedDirection;
      }
    } catch {
      /* Хранилище недоступно — режим и порядок по умолчанию остаются. */
    }
    return () => {
      query.removeEventListener('change', onChange);
      phoneQuery.removeEventListener('change', onPhoneChange);
    };
  });

  /** Показ поля создания на узком окне. */
  function openComposer() {
    composerOpen = true;
  }

  /** Постановка фокуса в поле создания после его появления. */
  $effect(() => {
    if (composerOpen && composerField) {
      composerField.focus();
    }
  });

  /** Скрытие поля создания на узком окне. */
  function closeComposer() {
    composerOpen = false;
    newName = '';
  }

  /** Пункты меню действий проекта. */
  const projectActions: MenuAction[] = $derived([
    { id: 'rename', label: t('app.project.rename') },
    { id: 'delete', label: t('app.project.delete'), destructive: true },
  ]);

  /** Строка поиска по имени проекта. */
  let query = $state('');

  /** Черновик имени создаваемого проекта. */
  let newName = $state('');

  /** Идентификатор переименовываемого проекта. */
  let editingId: string | null = $state(null);

  /** Черновик имени при переименовании. */
  let editingName = $state('');

  /** Регистрация правки имени слоем закрытия: Escape снимает правку, не трогая
   * раздел. Клавиша приходит от общего диспетчера, поэтому собственного
   * обработчика `Escape` у поля нет. */
  $effect(() => {
    if (editingId === null) {
      return;
    }
    return pushDismissLayer(() => {
      editingId = null;
      editingName = '';
    });
  });

  /** Все пути превью книг проектов. */
  function allPreviewPaths(items: ProjectItem[]): string[] {
    const paths: string[] = [];
    for (const item of items) {
      for (const path of previewPaths(item)) {
        if (path && !paths.includes(path)) {
          paths.push(path);
        }
      }
    }
    return paths;
  }

  /** Обложки, догруженные после запуска (сверх кэша бутстрапа). */
  let loadedCovers = $state<CoverMap>({});

  /** Обложки книг по абсолютному пути файла (data URI); `null` — обложки нет.
   *
   * Источник — кэш обложек (`covers.ts`), заполненный на бутстрапе: к первому
   * рендеру обложки уже известны, поэтому `loadedCovers` пуст, а список не
   * пустует. Догруженные обложки сливаются поверх.
   */
  const covers = $derived<CoverMap>({
    ...cachedCovers(allPreviewPaths(projects)),
    ...loadedCovers,
  });

  /** Число превью обложек в одном проекте; остальные — счётчиком.
   *
   * Ограничение подобрано под наименьшую ширину карточки (`17rem`): четыре
   * плитки по `3.4rem` с промежутками помещаются целиком. Когда книг больше,
   * один слот занимает счётчик «ещё N», поэтому весь ряд виден и ничего не
   * обрезается.
   */
  const COVER_PREVIEW_LIMIT = 4;

  /** Поле порядка проектов. */
  type ProjectSortField = 'opened' | 'created' | 'name';

  /** Проекты, отфильтрованные поиском по имени. */
  const filtered = $derived.by(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) {
      return projects;
    }
    return projects.filter((item) => item.name.toLowerCase().includes(needle));
  });

  /** Режим показа: плитка (по умолчанию) или строки. */
  let viewMode = $state<'grid' | 'list'>('grid');

  /** Варианты переключателя режима показа проектов. */
  const viewModeItems = $derived([
    { value: 'grid', label: t('app.library.mode.tiles'), icon: 'grid' as const },
    { value: 'list', label: t('app.library.mode.list'), icon: 'list' as const },
  ]);

  /**
   * Смартфон: плитка и список выглядят одинаково (оба — одна колонка), поэтому
   * переключатель вида на нём скрыт, а список всегда строки. Порог — подступень
   * смартфона, а не «узкое окно»: на маленьком планшете виды различимы и
   * переключатель нужен.
   */
  let phoneWindow = $state(false);

  /** Режим показа с учётом смартфона: там всегда строки. */
  const effectiveViewMode = $derived(phoneWindow ? 'list' : viewMode);

  /** Запоминание режима показа в браузере: он переживает перезапуск. */
  function chooseViewMode(mode: 'grid' | 'list') {
    viewMode = mode;
    try {
      localStorage.setItem('projects-view-mode', mode);
    } catch {
      /* Хранилище недоступно — режим остаётся в состоянии страницы. */
    }
  }

  /** Поле порядка: последнее открытое, имя или дата создания. */
  let sortField = $state<ProjectSortField>('opened');

  /** Направление порядка. */
  let sortDirection = $state<SortDirection>('desc');

  /** Варианты порядка проектов. */
  const sortOptions = $derived([
    { value: 'opened', label: t('app.project.sort.opened') },
    { value: 'created', label: t('app.project.sort.created') },
    { value: 'name', label: t('app.project.sort.name') },
  ]);

  /** Смена поля порядка: направление берётся удобное для поля. */
  function chooseSort(value: string) {
    sortField = value === 'name' || value === 'created' ? value : 'opened';
    sortDirection = sortField === 'name' ? 'asc' : 'desc';
    rememberSort();
  }

  /** Переключение направления порядка; сторона сохраняется вместе с полем. */
  function chooseSortDirection(next: SortDirection) {
    sortDirection = next;
    rememberSort();
  }

  /**
   * Запоминание порядка в браузере.
   *
   * При следующем запуске пользователь получает выбранный им порядок и его
   * сторону, а не значение по умолчанию.
   */
  function rememberSort() {
    try {
      localStorage.setItem('projects-sort', sortField);
      localStorage.setItem('projects-sort-direction', sortDirection);
    } catch {
      /* Хранилище недоступно — порядок остаётся в состоянии страницы. */
    }
  }

  /**
   * Проекты после поиска, в выбранном порядке.
   *
   * По умолчанию — по дате открытия, свежее открытое первым; проект без
   * отметки открытия (ещё не открывали) идёт последним.
   */
  const visible = $derived.by(() => {
    const factor = sortDirection === 'asc' ? 1 : -1;
    return [...filtered].sort((left, right) => {
      const compare =
        sortField === 'name'
          ? factor * left.name.localeCompare(right.name, currentLocale())
          : sortField === 'opened'
            ? factor * ((left.openedAtMillis ?? 0) - (right.openedAtMillis ?? 0))
            : factor * ((left.createdAtMillis ?? 0) - (right.createdAtMillis ?? 0));
      return compare !== 0 ? compare : left.name.localeCompare(right.name, currentLocale());
    });
  });

  /** Подпись числа книг проекта. */
  function bookCountLabel(count: number): string {
    return t('app.project.count', { count });
  }

  /** Подпись числа вкладок проекта. */
  function tabCountLabel(count: number): string {
    return t('app.project.tabsCount', { count });
  }

  /** Число открытых вкладок проекта. */
  function tabCount(item: ProjectItem): number {
    // Вкладка — один путь; повтор книги во вкладках — разные вкладки.
    return (item.bookPaths ?? []).filter((path) => path).length || (item.bookCount ?? 0);
  }

  /** Число различных книг проекта (одна книга в разных вкладках — одна). */
  function bookCount(item: ProjectItem): number {
    const paths = bookPaths(item);
    return paths.length > 0 ? paths.length : (item.bookCount ?? 0);
  }

  /** План полки обложек: показанные пути, число скрытых, всего книг.
   *
   * Когда книг больше лимита, один слот занимает счётчик «ещё N», поэтому
   * показанных обложек на одну меньше лимита: весь ряд помещается в карточку и
   * не обрезается.
   */
  function coverPlan(item: ProjectItem): { paths: string[]; hidden: number } {
    const all = bookPaths(item);
    const total = all.length > 0 ? all.length : (item.bookCount ?? 0);
    const shown = total > COVER_PREVIEW_LIMIT ? COVER_PREVIEW_LIMIT - 1 : total;
    return { paths: all.slice(0, shown), hidden: total - shown };
  }

  /** Обложки для показа: не больше лимита (счётчик занимает слот). */
  function previewPaths(item: ProjectItem): string[] {
    return coverPlan(item).paths;
  }

  /**
   * Метаинформация строки списка: дата, книги и вкладки.
   *
   * Начинается с даты, как в остальных списках; книги и вкладки — рядом,
   * иконками с подсказкой. Метки для тестов те же, что в карточке плитки.
   */
  function projectMeta(item: ProjectItem): MetaItem[] {
    const items: MetaItem[] = [];
    const created = formatDateTime(item.createdAtMillis ?? 0);
    if (created) {
      items.push({ icon: 'calendar', value: created });
    }
    items.push({
      icon: 'book',
      value: bookCountLabel(bookCount(item)),
      testId: 'project-book-count',
    });
    items.push({
      icon: 'tabs',
      value: tabCountLabel(tabCount(item)),
      testId: 'project-tab-count',
    });
    return items;
  }

  /** Сколько книг сверх показанных обложек. */
  function hiddenCount(item: ProjectItem): number {
    return coverPlan(item).hidden;
  }

  /** Все различные пути книг проекта. */
  function bookPaths(item: ProjectItem): string[] {
    const unique: string[] = [];
    for (const path of item.bookPaths ?? []) {
      if (path && !unique.includes(path)) {
        unique.push(path);
      }
    }
    return unique;
  }

  /** Загрузка обложек открытых книг проектов.
   *
   * К моменту первого рендера обложки книг уже посчитаны на бутстрапе и лежат в
   * кэше оболочки, поэтому список рисуется с обложками сразу. Здесь догружаются
   * только пути, которых в кэше ещё нет (например, книга, добавленная после
   * запуска), — одним вызовом ядра. Ошибка не прерывает показ списка.
   */
  async function loadCoversFor(paths: string[]) {
    await loadCovers(paths);
    loadedCovers = { ...loadedCovers, ...cachedCovers(paths) };
  }

  $effect(() => {
    const paths: string[] = [];
    for (const item of projects) {
      for (const path of previewPaths(item)) {
        if (!(path in covers) && !paths.includes(path)) {
          paths.push(path);
        }
      }
    }
    if (paths.length === 0) {
      return;
    }
    void loadCoversFor(paths);
  });

  /** Создание проекта из поля ввода. */
  function createFromField() {
    const name = newName.trim();
    if (!name) {
      return;
    }
    onCreate(name);
    newName = '';
  }

  /** Начало переименования. */
  function startRename(id: string, name: string) {
    editingId = id;
    editingName = name;
  }

  /** Подтверждение переименования. */
  function commitRename() {
    if (editingId === null) {
      return;
    }
    const name = editingName.trim();
    if (name) {
      onRename(editingId, name);
    }
    editingId = null;
    editingName = '';
  }

  /** Обработка действия проекта из меню. */
  function runProjectAction(item: ProjectItem, action: string) {
    if (action === 'rename') {
      startRename(item.id, item.name);
    }
    if (action === 'delete') {
      onRemove(item.id);
    }
  }
</script>

<PageShell
  testId="projects-page"
  empty={projects.length === 0}
  emptyTestId="projects-empty"
>
  {#snippet emptyContent()}
    <EmptyState
      icon="project"
      title={t('app.project.area.empty.title')}
      description={t('app.project.area.empty.description')}
      testId="projects-empty"
    />
  {/snippet}

  {#snippet controls()}
    <!--
      Полоса управления как в списках библиотек: создание — слева от поиска,
      справа — порядок и режим показа. Кнопка создания стоит на месте и при
      вводе имени: рядом с ней появляется поле, а сама она меняет действие
      (пустое поле — закрыть, введённое имя — сохранить).
    -->
    <div class="flex w-full min-w-0 flex-wrap items-center gap-2" data-testid="projects-controls">
      {#if composerOpen}
        {#if newName.trim()}
          <IconButton
            action="add"
            title={t('app.project.create')}
            ariaLabel={t('app.project.saveCreate')}
            onclick={createFromField}
          />
        {:else}
          <Button
            variant="ghost"
            size="icon"
            title={t('app.project.createCancel')}
            ariaLabel={t('app.project.createCancel')}
            onclick={closeComposer}
          >
            <Icon name="close" />
          </Button>
        {/if}
        <div class="relative min-w-0 flex-1 tablet:w-[22rem] tablet:flex-none">
          <Input
            bind:element={composerField}
            bind:value={newName}
            placeholder={t('app.search.newProject.placeholder')}
            ariaLabel={t('app.search.newProject.placeholder')}
            clearable
            class="w-full min-w-0"
            onkeydown={(event) => {
              if (event.key === 'Enter') {
                createFromField();
              }
            }}
          />
        </div>
      {:else}
        <Button
          variant="primary"
          title={t('app.project.create')}
          ariaLabel={t('app.project.create')}
          onclick={openComposer}
        >
          <Icon name="plus" />
          <span class="max-large-tablet:hidden">{t('app.project.createShort')}</span>
        </Button>
      {/if}

      {#if !composerOpen && projects.length > 0}
        <SearchField
          bind:value={query}
          placeholder={t('app.search.project.placeholder')}
          ariaLabel={t('app.search.project.placeholder')}
          shown={filtered.length}
          total={projects.length}
          counterTestId="projects-counter"
          clearable
          class="min-w-0 flex-1 tablet:max-w-[22rem]"
        />
      {/if}

      <!--
        Порядок и вид всегда справа. На узком окне группа занимает всю ширину,
        но её содержимое прижато к правому краю: переключатель вида не обрезается
        и не уезжает влево, сжимается только список порядка.
      -->
      <div
        class="flex w-full min-w-0 items-center justify-end gap-2 tablet:ml-auto tablet:w-auto"
        data-testid="project-composer"
      >
        {#if !composerOpen && projects.length > 0}
          <div class="min-w-0 tablet:flex-none">
            <SortControl
              items={sortOptions}
              value={sortField}
              direction={sortDirection}
              ariaLabel={t('app.project.sort.label')}
              testId="projects-sort"
              class="min-w-0"
              selectClass="min-w-0 tablet:w-[12rem] tablet:shrink-0"
              onchange={(value) => chooseSort(value)}
              ondirection={(next) => chooseSortDirection(next)}
            />
          </div>
          {#if !phoneWindow}
            <SegmentedControl
              items={viewModeItems}
              value={viewMode}
              ariaLabel={t('app.library.modeLabel')}
              onchange={(next) => chooseViewMode(next as 'grid' | 'list')}
            />
          {/if}
        {/if}
      </div>
    </div>
  {/snippet}

  {#if projects.length > 0 && visible.length === 0}
    <EmptyState
      icon="search"
      title={t('app.search.notFound')}
      description={t('app.search.changeQuery')}
      testId="projects-not-found"
    />
  {:else if effectiveViewMode === 'list'}
    <EntityList
      items={visible}
      key={(item) => item.id}
      itemTestId="project-item"
      buttonTestId="project-open"
      selected={(item) => item.id === currentId}
      onSelect={(item) => onOpen(item.id)}
      metaItems={projectMeta}
      metaTestId="project-meta"
      actions={() => projectActions}
      actionsLabel={t('app.project.area.actionsLabel')}
      onAction={(item, action) => runProjectAction(item, action)}
      isEditing={(item) => editingId === item.id}
    >
      {#snippet titleContent(item)}
        <span class="min-w-0 flex-1 truncate role-title" data-testid="project-name">
          {item.name}
        </span>
      {/snippet}

      {#snippet trailing(item)}
        {#if item.id === currentId}
          <Badge testId="project-current">{t('app.project.current')}</Badge>
        {/if}
      {/snippet}

      {#snippet editContent()}
        <div class="flex flex-col gap-2 p-3">
          <span class="role-eyebrow text-[var(--muted-foreground)]"
            >{t('app.project.renameEyebrow')}</span
          >
          <Input
            bind:value={editingName}
            placeholder={t('app.search.newName.placeholder')}
            ariaLabel={t('app.project.newNameLabel')}
            onkeydown={(event) => {
              if (event.key === 'Enter') {
                commitRename();
              }
            }}
          />
          <div class="flex items-center gap-2">
            <Button variant="primary" size="sm" onclick={commitRename}>
              {t('app.action.save')}
            </Button>
            <Button variant="secondary" size="sm" onclick={() => (editingId = null)}>
              {t('app.reader.cancel')}
            </Button>
          </div>
        </div>
      {/snippet}
    </EntityList>
  {:else}
    <ul
      class="grid list-none gap-4 p-0 [grid-template-columns:repeat(auto-fill,minmax(min(100%,17rem),1fr))] desktop:[grid-template-columns:repeat(auto-fill,minmax(min(100%,20rem),1fr))]"
      data-testid="projects-grid"
    >
      {#each visible as item (item.id)}
        <li data-testid="project-item">
          {#if editingId === item.id}
            <div
              class="flex h-full flex-col gap-2 rounded-[var(--radius)] bg-[var(--card)] p-4"
            >
              <span class="role-eyebrow text-[var(--muted-foreground)]"
                >{t('app.project.renameEyebrow')}</span
              >
              <Input
                bind:value={editingName}
                placeholder={t('app.search.newName.placeholder')}
                ariaLabel={t('app.project.newNameLabel')}
                onkeydown={(event) => {
                  if (event.key === 'Enter') {
                    commitRename();
                  }
                }}
              />
              <div class="flex items-center gap-2">
                <Button variant="primary" size="sm" onclick={commitRename}
                  >{t('app.action.save')}</Button
                >
                <Button variant="secondary" size="sm" onclick={() => (editingId = null)}>
                  {t('app.reader.cancel')}
                </Button>
              </div>
            </div>
          {:else}
            <article
              class="group relative flex h-full flex-col overflow-hidden rounded-[var(--radius)] bg-[var(--card)] transition-colors hover:bg-[var(--surface-hover)]"
              data-current={item.id === currentId ? 'true' : 'false'}
            >
              <!--
                Весь пункт кликабелен: невидимая кнопка-наложение кроет карточку
                целиком, поэтому открыть проект можно и по обложкам, и по тексту.
                Меню действий стоит выше наложения и нажатий проекта не перехватывает.
              -->
              <button
                type="button"
                class="absolute inset-0 z-[1] cursor-pointer"
                data-testid="project-open"
                aria-label={t('app.project.openNamed', { name: item.name })}
                title={item.name}
                onclick={() => onOpen(item.id)}
              ></button>

              <!--
                Обложки открытых книг — обложкой проекта: по ней проект
                узнаётся быстрее, чем по имени. Пустая полка подсказывает, что
                проект ещё не заполнен. Счётчик скрытых книг — такой же слот в
                ряду (см. `previewPaths`): число превью уменьшается на один,
                поэтому весь ряд помещается в карточку и не обрезается.
              -->
              <div
                class="pointer-events-none flex h-[calc(var(--spacing)*26)] items-center gap-2 overflow-hidden bg-[var(--card)] px-3"
              >
                {#if previewPaths(item).length > 0}
                  <span
                    class="flex items-center gap-2"
                    data-testid="project-covers"
                  >
                    {#each previewPaths(item) as path (path)}
                      <BookCover
                        src={covers[path]}
                        class="h-[calc(var(--spacing)*20)] w-[calc(var(--spacing)*13.6)] shrink-0 rounded-sm"
                        testId="project-cover"
                      />
                    {/each}
                    {#if hiddenCount(item) > 0}
                      <span
                        class="flex h-[calc(var(--spacing)*20)] w-[calc(var(--spacing)*13.6)] shrink-0 items-center justify-center rounded-sm bg-[var(--muted)] role-caption text-[var(--muted-foreground)]"
                        data-testid="project-covers-more"
                        title={t('app.project.moreBooks', { count: hiddenCount(item) })}
                      >
                        +{hiddenCount(item)}
                      </span>
                    {/if}
                  </span>
                {:else}
                  <span class="flex flex-col items-center gap-1 text-[var(--muted-foreground)]">
                    <Icon name="project" class="size-6" />
                    <span class="role-caption">{t('app.project.emptyShelf')}</span>
                  </span>
                {/if}
              </div>

              <div class="pointer-events-none flex min-w-0 flex-1 flex-col gap-2 p-4 text-left">
                <span class="flex min-w-0 items-center gap-2">
                  <span class="min-w-0 flex-1 truncate role-heading" data-testid="project-name">
                    {item.name}
                  </span>
                  {#if item.id === currentId}
                    <Badge testId="project-current">{t('app.project.current')}</Badge>
                  {/if}
                  <!--
                    Меню действий — в строке названия, как в списках библиотек и
                    наборов заметок: тот же размер кнопки по умолчанию и те же
                    отступы. Прежние собственный размер и абсолютное
                    позиционирование расходились с остальными списками.
                  -->
                  <span class="pointer-events-auto relative z-[2] flex shrink-0 items-center">
                    <ActionMenu
                      ariaLabel={t('app.project.area.actionsLabel')}
                      title={t('app.action.actions')}
                      items={projectActions}
                      onselect={(action) => runProjectAction(item, action)}
                    />
                  </span>
                </span>
                <span
                  class="flex flex-wrap items-center gap-x-3 gap-y-1 role-caption text-[var(--muted-foreground)]"
                  data-testid="project-meta"
                >
                  {#if formatDateTime(item.createdAtMillis ?? 0)}
                    <span class="inline-flex items-center gap-1">
                      <Icon name="calendar" class="h-3.5 w-3.5" />
                      {formatDateTime(item.createdAtMillis ?? 0)}
                    </span>
                  {/if}
                  <span class="inline-flex items-center gap-1" data-testid="project-book-count">
                    <Icon name="book" class="h-3.5 w-3.5" />
                    {bookCountLabel(bookCount(item))}
                  </span>
                  <span class="inline-flex items-center gap-1" data-testid="project-tab-count">
                    <Icon name="tabs" class="h-3.5 w-3.5" />
                    {tabCountLabel(tabCount(item))}
                  </span>
                </span>
              </div>
            </article>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
</PageShell>
