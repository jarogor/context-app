<script lang="ts">
  import {
    ActionMenu,
    Badge,
    BookCover,
    Button,
    Dialog,
    EmptyState,
    EntityList,
    Icon,
    IconButton,
    Input,
    NameDescriptionEditor,
    PageShell,
    SearchField,
    SegmentedControl,
    SidePanel,
    SortControl,
    type MenuAction,
    type MenuColor,
    type MenuIcon,
    type MetaItem,
    type SortDirection,
  } from '@context/ui';
  import { currentLocale, t } from '@context/i18n';
  import { onMount } from 'svelte';
  import { NARROW_MAX_WIDTH, PHONE_MAX_WIDTH } from '../../shared/breakpoints';
  import { formatDateTime } from '../../shared/format';
  import { pushDismissLayer } from '../hotkeys/dismiss-layer';
  import { cachedCovers, loadCovers, type CoverMap } from '../library/covers';
  import { noteColorLabel } from '../notes/model';
  import {
    PROJECT_COLORS,
    PROJECT_COLOR_SWATCHES,
    PROJECT_ICONS,
    normalizeProjectColor,
    normalizeProjectIcon,
    optionalProjectText,
    projectColorMark,
    projectPanelStyle,
    type ProjectColor,
    type ProjectIcon,
  } from './project-appearance';
  import type { ProjectAppearancePatch } from './project-registry';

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
    /** Пользовательское описание проекта; отсутствует, если не задано. */
    description?: string;
    /** Иконка оформления проекта; отсутствует, если не задана. */
    icon?: ProjectIcon;
    /** Цвет оформления проекта; отсутствует, если не задан. */
    color?: ProjectColor;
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
    /** Правка пользовательского оформления проекта. */
    onAppearance: (id: string, patch: ProjectAppearancePatch) => void;
  }

  let { projects, currentId, onCreate, onOpen, onRename, onRemove, onAppearance }: Props = $props();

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

  /** Узкая компоновка: панель проекта накладная. */
  let narrowWindow = $state(false);

  /** Показана ли панель на узком окне; на широком панель видна всегда. */
  let panelOpen = $state(true);

  /**
   * Выбранный проект — тот, что показан панелью справа.
   *
   * Выбор и открытие разделены, как в реестре библиотек: клик по строке только
   * выбирает проект и показывает его сведения, а вкладки открываются явным
   * действием панели — тогда пользователь точно понимает, куда перешёл.
   */
  let selectedId = $state<string | null>(null);

  /** Проект панели: выбранный, а без выбора — текущий (открытый). */
  const activeProject = $derived(
    projects.find((item) => item.id === selectedId) ??
      projects.find((item) => item.id === currentId) ??
      null,
  );

  /** Показывать ли панель: на широком окне всегда, на узком — по выбору. */
  const showPanel = $derived(panelOpen || !narrowWindow);

  onMount(() => {
    const query = window.matchMedia(NARROW_MAX_WIDTH);
    // Смена ширины закрывает поле: в широком окне оно и так всегда видно.
    const onChange = () => {
      composerOpen = false;
      narrowWindow = query.matches;
      // На узком окне панель не должна накрывать список при входе в раздел.
      if (query.matches) {
        panelOpen = false;
      }
    };
    narrowWindow = query.matches;
    panelOpen = !query.matches;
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

  /** Строка поиска по имени проекта. */
  let query = $state('');

  /** Черновик имени создаваемого проекта. */
  let newName = $state('');

  /** Проект, оформление которого правится диалогом; `null` — диалог закрыт. */
  let editingId = $state<string | null>(null);

  /** Поле оформления, которое правится диалогом. */
  let editingField = $state<'name' | 'description' | null>(null);

  /** Регистрация правки имени слоем закрытия: Escape снимает правку, не трогая
   * раздел. Клавиша приходит от общего диспетчера, поэтому собственного
   * обработчика `Escape` у поля нет. */
  $effect(() => {
    if (editingId === null) {
      return;
    }
    return pushDismissLayer(() => {
      cancelEditing();
    });
  });

  /** Все пути превью книг проектов. */
  function allBookPaths(items: ProjectItem[]): string[] {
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
   * рендеру обложки уже известны, поэтому `loadedCovers` пуст, а панель
   * проекта не пустует. Догруженные обложки сливаются поверх.
   */
  const covers = $derived<CoverMap>({
    ...cachedCovers(allBookPaths(projects)),
    ...loadedCovers,
  });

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

  /** Открыт ли проект сейчас: по нему шапка показывает «Продолжить». */
  function isOpen(item: ProjectItem): boolean {
    return item.id === currentId;
  }

  /**
   * Проект верхней карточки «Продолжить»: открытый, а без него — последний
   * открывавшийся. Показывается и при поиске, если он попал в выдачу.
   */
  const resumeItem = $derived.by(() => {
    const withTabs = visible.filter((item) => tabCount(item) > 0);
    if (withTabs.length === 0) {
      return null;
    }
    return withTabs.find(isOpen) ?? withTabs[0];
  });

  /** Миниатюры вкладок карточки: номер и путь книги.
   *
   * Считаются по вкладкам, а не по различным книгам: одна книга в двух
   * вкладках — это две миниатюры.
   */
  function tabPreview(item: ProjectItem, limit: number): { number: number; path: string }[] {
    const paths = (item.bookPaths ?? []).filter((path) => path).slice(0, limit);
    return paths.map((path, index) => ({ number: index + 1, path }));
  }

  /** План полки обложек: показанные пути, число скрытых, всего книг.
   *
   * Полка стоит в панели проекта, поэтому показываются все книги; число
   * скрытых считается на месте, если список обрезают.
   */
  function previewPaths(item: ProjectItem): string[] {
    return bookPaths(item);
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

  /**
   * Выбор проекта в списке.
   *
   * Клик только выбирает проект и показывает его сведения в панели: вкладки
   * открываются действием панели, чтобы выбор не уносил из раздела.
   */
  function pickProject(item: ProjectItem) {
    selectedId = item.id;
    panelOpen = true;
  }

  /** Открытие проекта: его вкладки становятся текущими. */
  function openProject(id: string) {
    selectedId = id;
    panelOpen = true;
    onOpen(id);
  }

  /** Закрытие панели на узком окне; список остаётся на месте. */
  function closePanel() {
    panelOpen = false;
  }

  /** Текст меты карточки: «N вкладок · M книг». */
  function cardMeta(item: ProjectItem): string {
    return `${tabCountLabel(tabCount(item))} · ${bookCountLabel(bookCount(item))}`;
  }

  /** Недавнее открытие проекта словами: «открыт …». */
  function openedLabel(item: ProjectItem): string {
    const stamp = formatDateTime(item.openedAtMillis ?? 0);
    return stamp ? t('app.project.openedAt', { when: stamp }) : '';
  }

  /** Пункты меню проекта: открытие, оформление и удаление — как у библиотеки. */
  function projectActions(item: ProjectItem): MenuAction[] {
    const hasDescription = Boolean(item.description?.trim());
    return [
      { id: 'open', label: t('app.project.openProject') },
      { id: 'rename', label: t('app.project.editName') },
      {
        id: 'describe',
        label: hasDescription ? t('app.project.editDescription') : t('app.project.addDescription'),
      },
      { id: 'reset', label: t('app.project.reset'), destructive: true },
      {
        id: 'delete',
        label: t('app.project.delete'),
        separatorBefore: true,
        destructive: true,
      },
    ];
  }

  /** Образцы выбора цвета проекта: общая палитра, текущий цвет отмечен. */
  function colorOptions(item: ProjectItem): MenuColor[] {
    return PROJECT_COLORS.map((color) => ({
      id: color,
      label: noteColorLabel(color),
      color: PROJECT_COLOR_SWATCHES[color],
      selected: color === item.color,
    }));
  }

  /** Образцы выбора иконки проекта: текущая иконка отмечена. */
  function iconOptions(item: ProjectItem): MenuIcon[] {
    return PROJECT_ICONS.map((icon) => ({
      id: icon,
      label: icon,
      selected: icon === item.icon,
    }));
  }

  /** Пункты меню панели: те же действия, что у строки списка. */
  const panelActions = $derived(activeProject ? projectActions(activeProject) : []);

  /** Заголовок, подпись и вид открытой формы оформления. */
  const editingDialog = $derived.by(() => {
    if (editingField === 'description') {
      return {
        title: t('app.project.descriptionLabel'),
        label: t('app.project.descriptionLabel'),
        multiline: true,
      };
    }
    return {
      title: t('app.project.nameLabel'),
      label: t('app.project.nameLabel'),
      multiline: false,
    };
  });

  /** Проект открытой формы оформления. */
  const editingItem = $derived(projects.find((item) => item.id === editingId) ?? null);

  /** Значение поля открытой формы оформления. */
  const editingValue = $derived(
    editingField === 'description' ? (editingItem?.description ?? '') : (editingItem?.name ?? ''),
  );

  /** Начало правки текстового оформления проекта. */
  function startEditing(item: ProjectItem, field: 'name' | 'description') {
    editingId = item.id;
    editingField = field;
  }

  /** Закрытие формы оформления без сохранения. */
  function cancelEditing() {
    editingId = null;
    editingField = null;
  }

  /** Сохранение введённого текста; пустая строка снимает значение.
   *
   * Имя проекта — его основной идентификатор, поэтому снятие пустым полем к
   * нему не применяется: пустое имя не сохраняется. Описание снимается пустым
   * значением, как у библиотеки.
   */
  function commitEditing(value: string) {
    const id = editingId;
    const field = editingField;
    if (!id || !field) {
      return;
    }
    const text = optionalProjectText(value);
    if (field === 'name') {
      if (text) {
        onRename(id, text);
      }
    } else {
      onAppearance(id, { description: text });
    }
    cancelEditing();
  }

  /** Сброс оформления: описание, иконка и цвет снимаются разом. */
  function resetAppearance(item: ProjectItem) {
    onAppearance(item.id, { description: undefined, icon: undefined, color: undefined });
  }

  /** Обработка действия проекта из меню. */
  function runProjectAction(item: ProjectItem, action: string) {
    if (action === 'open') {
      openProject(item.id);
    }
    if (action === 'rename') {
      startEditing(item, 'name');
    }
    if (action === 'describe') {
      startEditing(item, 'description');
    }
    if (action === 'reset') {
      resetAppearance(item);
    }
    if (action === 'delete') {
      onRemove(item.id);
    }
  }
</script>

{#snippet tabMiniatures(item: ProjectItem, limit: number, testId: string)}
  <span class="flex min-w-0 flex-1 gap-1.5" data-testid={testId}>
    {#each tabPreview(item, limit) as preview (preview.number)}
      <span
        class="flex min-w-0 flex-1 flex-col gap-1 rounded-[calc(var(--radius)*0.6)] bg-[var(--surface-inset)] p-1.5"
        data-testid="project-tab-preview"
      >
        <span
          class="flex size-4 shrink-0 items-center justify-center rounded-[3px] bg-[var(--warning)] text-[10px] font-semibold leading-none text-[var(--primary-foreground)]"
          >{preview.number}</span
        >
        <span class="flex flex-col gap-1 pt-0.5" aria-hidden="true">
          <span class="h-[2px] w-full rounded-full bg-[color-mix(in_oklab,var(--foreground)_16%,transparent)]"></span>
          <span class="h-[2px] w-3/4 rounded-full bg-[color-mix(in_oklab,var(--foreground)_16%,transparent)]"></span>
          <span class="h-[2px] w-1/2 rounded-full bg-[color-mix(in_oklab,var(--foreground)_10%,transparent)]"></span>
        </span>
      </span>
    {/each}
    {#if tabCount(item) > limit}
      <span
        class="flex shrink-0 items-center justify-center rounded-[calc(var(--radius)*0.6)] bg-[var(--surface-inset)] px-2 role-caption text-[var(--muted-foreground)]"
        >+{tabCount(item) - limit}</span
      >
    {/if}
  </span>
{/snippet}

<PageShell
  testId="projects-page"
  width="full"
  panel
  panelOpen={showPanel && projects.length > 0}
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
          variant="secondary"
          size="icon"
          title={t('app.project.create')}
          ariaLabel={t('app.project.create')}
          onclick={openComposer}
        >
          <Icon name="plus" />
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
  {:else}
    {#if resumeItem && !query.trim() && effectiveViewMode === 'grid'}
      <!--
        Верхняя карточка «Продолжить»: возврат к тому, что читали. Миниатюры
        вкладок показывают, что внутри, и не дают открыть проект вслепую.
      -->
      <section
        class="mb-4 flex flex-col gap-3 rounded-[var(--radius)] bg-[var(--panel)] p-3 tablet:flex-row tablet:items-center tablet:gap-4 tablet:p-4"
        data-testid="projects-resume"
      >
        <span class="flex h-[calc(var(--spacing)*14)] w-full min-w-0 max-w-[14rem] shrink-0 gap-1.5">
          {@render tabMiniatures(resumeItem, 2, 'resume-tabs')}
        </span>
        <span class="flex min-w-0 flex-col gap-0.5">
          <span class="role-eyebrow text-[var(--muted-foreground)]">
            {t('app.project.resume')}
          </span>
          <span class="min-w-0 truncate role-heading">{resumeItem.name}</span>
          <span class="min-w-0 truncate role-caption text-[var(--muted-foreground)]">
            {cardMeta(resumeItem)}{#if openedLabel(resumeItem)}
              · {openedLabel(resumeItem)}{/if}
          </span>
        </span>
        <div class="grow"></div>
        <Button
          variant="primary"
          testId="project-resume-open"
          onclick={() => openProject(resumeItem.id)}
        >
          <Icon name="project" />
          {t('app.project.returnToTabs')}
        </Button>
      </section>
    {/if}

    {#if effectiveViewMode === 'list'}
    <EntityList
      items={visible}
      key={(item) => item.id}
      itemTestId="project-item"
      buttonTestId="project-open"
      selected={(item) => item.id === activeProject?.id}
      onSelect={(item) => pickProject(item)}
      metaItems={projectMeta}
      metaTestId="project-meta"
      actions={projectActions}
      actionsLabel={t('app.project.actionsLabel')}
      actionMark={(item) => projectColorMark(item.color)}
      colors={colorOptions}
      colorsLabel={t('app.project.colorLabel')}
      onColorSelect={(item, color) =>
        onAppearance(item.id, { color: normalizeProjectColor(color) })}
      icons={iconOptions}
      iconsLabel={t('app.project.iconLabel')}
      onIconSelect={(item, icon) => onAppearance(item.id, { icon: normalizeProjectIcon(icon) })}
      onAction={(item, action) => runProjectAction(item, action)}
    >
      {#snippet titleContent(item)}
        {#if item.icon}
          <Icon name={item.icon} class="h-3.5 w-3.5 shrink-0" />
        {/if}
        <span class="min-w-0 flex-1 truncate role-title" data-testid="project-name">
          {item.name}
        </span>
      {/snippet}
    </EntityList>
  {:else}
    <ul
      class="grid list-none gap-4 p-0 [grid-template-columns:repeat(auto-fill,minmax(min(100%,17rem),1fr))] desktop:[grid-template-columns:repeat(auto-fill,minmax(min(100%,20rem),1fr))]"
      data-testid="projects-grid"
    >
      {#each visible as item (item.id)}
        <li data-testid="project-item">
          <article
            class="group relative flex h-full flex-col overflow-hidden rounded-[var(--radius)] transition-colors {item.id ===
            activeProject?.id
              ? 'bg-[var(--surface-selected)]'
              : 'bg-[var(--card)] hover:bg-[var(--surface-hover)]'}"
            data-selected={item.id === activeProject?.id ? 'true' : undefined}
          >
            <!--
              Весь пункт кликабелен: невидимая кнопка-наложение кроет карточку
              целиком, поэтому выбрать проект можно и по обложкам, и по тексту.
              Меню действий стоит выше наложения и нажатий проекта не перехватывает.
            -->
            <button
              type="button"
              class="absolute inset-0 z-[1] cursor-pointer"
              data-testid="project-open"
              aria-label={t('app.project.openNamed', { name: item.name })}
              title={item.name}
              onclick={() => pickProject(item)}
            ></button>

            <!--
              Миниатюры вкладок вместо обложек: проект — это вкладки, и по ним
              он узнаётся. Номер вкладки — тот же, что в шапке и списке вкладок.
            -->
            <div
              class="pointer-events-none flex h-[calc(var(--spacing)*20)] items-stretch gap-1.5 overflow-hidden bg-[var(--card)] px-3 py-2"
            >
              {#if tabCount(item) > 0}
                {@render tabMiniatures(item, 3, 'project-covers')}
              {:else}
                <span
                  class="flex flex-1 flex-col items-center justify-center gap-1 text-[var(--muted-foreground)]"
                >
                  <Icon name="project" class="size-6" />
                  <span class="role-caption">{t('app.project.emptyShelf')}</span>
                </span>
              {/if}
            </div>

            <div class="pointer-events-none flex min-w-0 flex-1 flex-col gap-2 px-3 pt-3">
              <span class="flex min-w-0 items-center gap-2">
                {#if item.icon}
                  <Icon name={item.icon} class="h-4 w-4 shrink-0" />
                {/if}
                <span class="min-w-0 flex-1 truncate role-heading" data-testid="project-name">
                  {item.name}
                </span>
                {#if isOpen(item)}
                  <Badge variant="default" testId="project-open-state">
                    {t('app.project.openState')}
                  </Badge>
                {/if}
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

            <div class="pointer-events-none flex items-center gap-2 p-3 pt-2">
              <span class="pointer-events-auto relative z-[2] flex shrink-0">
                <ActionMenu
                  ariaLabel={t('app.project.actionsLabel')}
                  title={t('app.action.actions')}
                  mark={projectColorMark(item.color)}
                  items={projectActions(item)}
                  icons={iconOptions(item)}
                  iconsLabel={t('app.project.iconLabel')}
                  oniconselect={(icon) =>
                    onAppearance(item.id, { icon: normalizeProjectIcon(icon) })}
                  colors={colorOptions(item)}
                  colorsLabel={t('app.project.colorLabel')}
                  oncolorselect={(color) =>
                    onAppearance(item.id, { color: normalizeProjectColor(color) })}
                  onselect={(action) => runProjectAction(item, action)}
                />
              </span>
              <div class="grow"></div>
              <span class="pointer-events-auto relative z-[2]">
                <Button
                  variant={isOpen(item) ? 'primary' : 'secondary'}
                  size="sm"
                  testId="project-card-open"
                  onclick={() => openProject(item.id)}
                >
                  {isOpen(item) ? t('app.project.resume') : t('app.project.openShort')}
                </Button>
              </span>
            </div>
          </article>
        </li>
      {/each}
    </ul>
  {/if}
  {/if}

  {#snippet side()}
    {#if showPanel && projects.length > 0}
      <!--
        Панель активного проекта — отдельная колонка справа на всю высоту
        раздела, как главное меню: шапка, поиск и список остаются слева. Внутри
        — сведения о проекте и полка его книг; переход в проект — явной кнопкой.
      -->
      <SidePanel
        title={activeProject?.name ?? t('app.project.panel.title')}
        icon={activeProject?.icon}
        flush
        testId="project-panel"
        class="w-[var(--section-panel-width)] max-large-tablet:w-auto"
        headerStyle={activeProject ? projectPanelStyle(activeProject.color) : ''}
        onClose={closePanel}
      >
        {#snippet headerActions()}
          {#if activeProject}
            <ActionMenu
              ariaLabel={t('app.project.actionsLabel')}
              title={t('app.project.actionsLabel')}
              mark={projectColorMark(activeProject.color)}
              items={panelActions}
              icons={iconOptions(activeProject)}
              iconsLabel={t('app.project.iconLabel')}
              oniconselect={(icon) =>
                onAppearance(activeProject.id, { icon: normalizeProjectIcon(icon) })}
              colors={colorOptions(activeProject)}
              colorsLabel={t('app.project.colorLabel')}
              oncolorselect={(color) =>
                onAppearance(activeProject.id, { color: normalizeProjectColor(color) })}
              onselect={(action) => runProjectAction(activeProject, action)}
            />
          {/if}
        {/snippet}

        {#if activeProject}
          <div class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-3">
            {#if activeProject.description}
              <p
                class="m-0 whitespace-pre-wrap break-words role-body text-[var(--muted-foreground)]"
                data-testid="project-panel-description"
              >
                {activeProject.description}
              </p>
            {/if}

            <Button
              variant="primary"
              class="w-full justify-start text-left"
              testId="project-panel-open"
              onclick={() => openProject(activeProject.id)}
            >
              <Icon name="project" class="h-4 w-4" />
              <span class="min-w-0 flex-1 truncate">{t('app.project.openProject')}</span>
            </Button>

            <dl class="m-0 flex flex-col gap-2">
              {#if activeProject.createdAtMillis}
                <div class="flex flex-col gap-0.5">
                  <dt class="role-caption text-[var(--muted-foreground)]">
                    {t('app.project.panel.created')}
                  </dt>
                  <dd class="m-0 role-body">{formatDateTime(activeProject.createdAtMillis)}</dd>
                </div>
              {/if}
              {#if activeProject.openedAtMillis}
                <div class="flex flex-col gap-0.5">
                  <dt class="role-caption text-[var(--muted-foreground)]">
                    {t('app.project.panel.opened')}
                  </dt>
                  <dd class="m-0 role-body">{formatDateTime(activeProject.openedAtMillis)}</dd>
                </div>
              {/if}
              <div
                class="flex flex-wrap items-center gap-x-4 gap-y-1 role-body"
                data-testid="project-panel-counts"
              >
                <span class="inline-flex items-center gap-1.5">
                  <Icon name="book" class="h-3.5 w-3.5" />
                  {bookCountLabel(bookCount(activeProject))}
                </span>
                <span class="inline-flex items-center gap-1.5">
                  <Icon name="tabs" class="h-3.5 w-3.5" />
                  {tabCountLabel(tabCount(activeProject))}
                </span>
              </div>
            </dl>

            <section class="flex flex-col gap-2">
              <h3 class="role-subtitle text-[var(--muted-foreground)]">
                {t('app.project.panel.books')}
              </h3>
              {#if bookPaths(activeProject).length > 0}
                <ul
                  class="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(calc(var(--spacing)*14),1fr))] gap-2 p-0"
                  data-testid="project-panel-covers"
                >
                  {#each bookPaths(activeProject) as path (path)}
                    <li>
                      <BookCover
                        src={covers[path]}
                        class="aspect-[2/3] w-full rounded-sm"
                        testId="project-panel-cover"
                      />
                    </li>
                  {/each}
                </ul>
              {:else}
                <p class="m-0 role-body text-[var(--muted-foreground)]">
                  {t('app.project.panel.noBooks')}
                </p>
              {/if}
            </section>
          </div>
        {:else}
          <div
            class="flex flex-1 flex-col items-center justify-center gap-2 px-4 py-6 text-center"
            data-testid="project-panel-empty"
          >
            <span
              class="flex size-12 items-center justify-center rounded-full bg-[var(--surface-inset)] text-[var(--muted-foreground)]"
              aria-hidden="true"
            >
              <Icon name="project" class="h-6 w-6" />
            </span>
            <span class="role-title text-[var(--foreground)]">
              {t('app.project.panel.noSelection.title')}
            </span>
            <span class="role-body text-[var(--muted-foreground)]">
              {t('app.project.panel.noSelection.description')}
            </span>
          </div>
        {/if}
      </SidePanel>
    {/if}
  {/snippet}
</PageShell>

<!--
  Правка названия и описания — диалогом: список показывается и списком, и
  плиткой, а встраиваемая форма не поместилась бы в узкую плитку. Сама форма —
  общий компонент дизайн-системы, тот же, что у библиотеки и вкладки.
-->
<Dialog
  open={editingId !== null && editingField !== null}
  title={editingDialog.title}
  onOpenChange={(next) => !next && cancelEditing()}
>
  {#if editingField}
    {#key `${editingId}:${editingField}`}
      <NameDescriptionEditor
        label={editingDialog.label}
        value={editingValue}
        multiline={editingDialog.multiline}
        testId="project-appearance-editor"
        onSave={commitEditing}
        onCancel={cancelEditing}
      />
    {/key}
  {/if}
</Dialog>
