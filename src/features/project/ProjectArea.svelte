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
    type PaletteId,
    type ReaderFontId,
    type ReaderThemeId,
  } from '@context/ui';

  interface Props {
    /** Текущий проект или null, когда его нет. */
    project: ProjectRecord | null;
    /** Проекты для списка. */
    projects: ProjectRecord[];
    /** Идентификатор текущего (открытого) проекта. */
    currentProjectId: string | null;
    /** Открыта ли панель списка открытых книг. */
    booksOpen: boolean;
    /** Открыта ли панель заметок. */
    notesOpen: boolean;
    /** Открыта ли панель свойств файла. */
    propertiesOpen?: boolean;
    /** Открыта ли панель поиска по книге. */
    searchOpen?: boolean;
    /** Открыта ли панель быстрого добавления книги. */
    addBookOpen?: boolean;
    /** Добавление книги вкладкой из панели быстрого добавления. */
    onAddFromPanel?: (book: { path: string; title: string; format: string }) => void;
    /** Открытие полного каталога библиотеки из панели добавления. */
    onOpenLibrary?: () => void;
    /** Закрытие панели быстрого добавления. */
    onCloseAddBook?: () => void;
    /** Переход из панели заметок в реестр всех наборов. */
    onOpenNotesRegistry?: () => void;
    /** Открытие панели поиска по книге. */
    onOpenSearchPanel?: () => void;
    /** Закрытие панели поиска по книге. */
    onCloseSearch?: () => void;
    /** Выбранная вкладка панели свойств. */
    propertiesTab?: PropertiesTabId | null;
    /** Пометка, к которой нужно прокрутить список после клика по её полосе. */
    revealAnnotationId?: string | null;
    /** Снимки свойств открытых книг по идентификатору вкладки. */
    propertiesByTab?: Record<string, FilePropertiesSnapshot>;
    /** Переключение панели свойств файла. */
    onToggleProperties?: () => void;
    /** Выбор вкладки панели свойств. */
    onSelectPropertiesTab?: (tab: PropertiesTabId) => void;
    /** Элементы списка заметок книги активной вкладки. */
    notes: NoteListItem[];
    /** Наборы заметок книги активной вкладки. */
    noteSets: NoteSetSummary[];
    /** Идентификатор активного набора книги. */
    activeSetId: string | null;
    /** Номер изменения хранилища заметок: по нему перечитываются книги областей. */
    notesRevision?: number;
    /** Выбранная заметка для подсветки в списке. */
    selectedNoteId?: string | null;
    /** Загружаются ли заметки книги. */
    notesLoading: boolean;
    /** Есть ли активная книга. */
    hasBook: boolean;
    /** Видима ли область проекта. */
    visible: boolean;
    /** Выбор вкладки. */
    onSelectTab: (id: string) => void;
    /** Закрытие вкладки. */
    onCloseTab: (id: string) => void;
    /** Дублирование вкладки. */
    onDuplicateTab: (id: string) => void;
    /** Перемещение вкладки на новую позицию в составе проекта. */
    onReorderTab: (id: string, toIndex: number) => void;
    /** Добавление вкладки областью рядом с опорной. */
    onAddPane?: (id: string, direction: PaneDirection) => void;
    /** Удаление вкладки из раскладки; вкладка в проекте остаётся. */
    onRemovePane?: (id: string) => void;
    /** Предел числа областей в раскладке (2–10). */
    paneLimit?: number;
    /** Правка оформления вкладки. */
    onEditTabAppearance: (id: string, patch: TabAppearancePatch) => void;
    /** Добавление книги. */
    onAddBook: () => void;
    /** Добавление книги из файла. */
    onAddFile: () => void;
    /** Переключение панели открытых книг. */
    onToggleBooks: () => void;
    /** Смена раскладки областей чтения проекта. */
    onChangeLayout?: (layout: ProjectLayout) => void;
    /** Переключение панели заметок. */
    onToggleNotes: () => void;
    /** Закрытие панели заметок (автозакрытие при переходе к заметке). */
    onCloseNotes: () => void;
    /** Создание заметки-цитаты выделением в книге. */
    onQuote: (anchor: QuoteAnchor, color: NoteColor) => void;
    /** Подтверждение текстовой карточки. */
    onTextNote: (anchor: QuoteAnchor, text: string, color: NoteColor) => void;
    /** Правка текста и цвета существующей текстовой карточки. */
    onEditNoteText: (noteId: string, text: string, color: NoteColor) => void;
    /** Готовая заметка-фигура. */
    onShape: (anchor: QuoteAnchor, shape: ShapeKind, geometry: string, color: NoteColor) => void;
    /** Лимит числа открытых вкладок проекта. */
    openTabsLimit: number;
    /** Тема области чтения (светлая или тёмная). */
    readerTheme?: ReaderThemeId;
    /** Палитра оформления: общий реестр дизайн-системы. */
    palette?: PaletteId;
    /** Смена темы области чтения (нижняя панель читалки). */
    onChangeReaderTheme?: (theme: ReaderThemeId) => void;
    /** Удаление заметки. */
    onDeleteNote: (noteId: string) => void;
    /** Смена цвета подсветки заметки. */
    onChangeNoteColor: (noteId: string, color: NoteColor) => void;
    /** Изменение названия и комментария заметки. */
    onEditNote: (noteId: string, details: { title: string; comment: string }) => void;
    /** Переход к заметке в тексте книги. */
    onGoToNote: (note: Note) => void;
    /** Клик по подсветке заметки в книге: открыть панель и выбрать заметку. */
    onSelectNote: (noteId: string) => void;
    /** Клик по полосе встроенной пометки: открыть список пометок у этой записи. */
    onSelectAnnotation?: (annotationId: string) => void;
    /** Перемещение заметки или сдвиг границ цитаты. */
    onPlaceNote?: (noteId: string, anchor: QuoteAnchor, geometry?: string) => void;
    /** Выбор активного набора заметок книги. */
    onSelectSet: (setId: string) => void;
    /** Создание набора заметок книги. */
    onCreateSet: (name: string) => void;
    /** Переименование набора заметок книги. */
    onRenameSet: (setId: string, name: string) => void;
    /** Удаление набора заметок книги. */
    onRemoveSet: (setId: string) => void;
    /** Изменение состояния чтения вкладки. */
    onTabState: (id: string, state: { zoom: number; position: number }) => void;
    /** Текучая ли книга активной вкладки: это сообщает плагин формата. */
    onFlowingChange?: (flowing: boolean) => void;
    /** Просьба переуказать файл недоступной книги вкладки. */
    onRepointTab: (id: string) => void;
    /** Гарнитура книги: с засечками или без. */
    readerFont?: ReaderFontId;
    /** Переключение гарнитуры книги. */
    onChangeReaderFont?: (font: ReaderFontId) => void;
    /** Режим сосредоточенного чтения. */
    focusMode?: boolean;
    /** Переключение режима сосредоточенного чтения. */
    onToggleFocus?: () => void;
    /** Создание проекта. */
    onCreateProject: (name: string) => void;
    /** Открытие проекта. */
    onOpenProject: (id: string) => void;
    /** Переименование проекта. */
    onRenameProject: (id: string, name: string) => void;
    /** Удаление проекта. */
    onRemoveProject: (id: string) => void;
    /** Правка пользовательского оформления проекта. */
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
    onOpenNotesRegistry,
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
    palette,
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

  /**
   * Кнопки раскладки: одна область, рядом, друг под другом.
   *
   * Стоят в нижней полосе, а не в шапке: раскладка относится к рабочему месту
   * целиком, и её место там же, где остальное управление проектом.
   */
  const LAYOUT_BUTTONS: { layout: ProjectLayout; icon: IconName; label: MessageKey }[] = [
    { layout: 'single', icon: 'pane', label: 'app.project.layout.single' },
    { layout: 'columns', icon: 'columns', label: 'app.project.layout.columns' },
    { layout: 'rows', icon: 'rows', label: 'app.project.layout.rows' },
  ];

  /** Узкое окно: панель проектов накладная. */
  let narrowWindow = $state(false);

  /**
   * Открыто ли окно выбора проекта.
   *
   * Без открытого проекта окно открыто сразу: выбирать нечего, кроме списка, и
   * пустой области больше нечего показывать. Закрыть его в этом состоянии
   * нельзя — за окном нет ни выбора, ни содержимого. С проектом окно закрыто, и
   * открывает его пользователь нажатием на название или на кнопку свойств.
   *
   * Как только проект выбран, окно закрывается само: выбор — это ответ, ради
   * которого его открывали.
   */
  let switcherOpen = $state(untrack(() => project === null && visible));

  /** Был ли проект в прошлом кадре: по нему ловится только появление. */
  let hadProject = untrack(() => project !== null);

  // Окно следует за появлением проекта, а не за каждым его обновлением:
  // добавленная книга или новая вкладка тоже меняют проект, но окно из-за них
  // закрываться не должно. Вернулись в раздел без проекта — окно открывается
  // снова: выбирать по-прежнему нечего, кроме списка.
  //
  // Скрытый раздел окно не открывает: оно рисуется поверх всего приложения, и
  // обязательное окно скрытого раздела перекрыло бы настройки или библиотеку.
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

  /** Проект не выбран и раздел показан: окно выбора обязательное. */
  const switcherRequired = $derived(project === null && visible);

  /** Насыщенный образец цвета проекта для значка в шапке. */
  const projectSwatch = $derived(
    project?.color ? PROJECT_COLOR_SWATCHES[project.color] : undefined,
  );

  /** Создание проекта из окна: окно закрывается, проект сразу открыт. */
  function createFromSwitcher(name: string) {
    onCreateProject(name);
  }

  /** Открытие проекта из окна: окно закрывается. */
  function openFromSwitcher(id: string) {
    onOpenProject(id);
  }

  /** Открытие окна выбора проекта по нажатию названия. */
  function openSwitcher() {
    switcherOpen = true;
  }

  /** Окно проектов: нужно для вызова страницы свойств. */
  let switcher = $state<ProjectSwitcher | undefined>();

  /** Будущий порядок вкладок во время переноса в панели; `null` — переноса нет. */
  let previewOrder = $state<readonly string[] | null>(null);

  /**
   * Номер вкладки в составе: место в порядке проекта.
   *
   * Пока пользователь держит строку в панели, номер показывает будущее место —
   * то же, что видно в списке. Номер один во всех местах, где он показан.
   */
  function tabNumber(id: string): number {
    const previewIndex = previewOrder?.indexOf(id) ?? -1;
    if (previewIndex >= 0) {
      return previewIndex + 1;
    }
    return (project?.tabs ?? []).findIndex((item) => item.id === id) + 1;
  }

  /** Пара «заливка и подпись» номера вкладки по её цвету. */
  function tabMarkStyle(color: TabColor): string {
    const mark = tabColorMark(color, { active: true });
    return mark ? `--tab-mark-fill: ${mark.fill}; --tab-mark-ink: ${mark.ink};` : '';
  }

  const tab = $derived(
    project ? activeTab({ tabs: project.tabs, activeTabId: project.activeTabId }) : null,
  );

  /** Элементы списка заметок книги активной вкладки. */
  const tabItems = $derived(tab ? notes : []);

  /** Открытые вкладки по пути книги: путь → номер вкладки.
   *
   * Панель добавления показывает, что книга уже открыта, но повторное
   * добавление не запрещает: одна книга может быть в нескольких вкладках.
   */
  const openTabNumbers = $derived.by(() => {
    const map: Record<string, number> = {};
    (project?.tabs ?? []).forEach((item, index) => {
      if (!(item.path in map)) {
        map[item.path] = index + 1;
      }
    });
    return map;
  });

  /**
   * Вкладки, которые уже открывали: их читалки смонтированы.
   *
   * Открытие проекта не должно читать все книги сразу: пока пользователь
   * не выбрал вкладку, её книга не нужна. Активная вкладка добавляется в набор
   * отдельно, поэтому она открывается сразу, а остальные — только при первом
   * выборе и остаются смонтированными дальше.
   */
  let openedTabIds = $state<string[]>([]);

  $effect(() => {
    const id = project?.activeTabId ?? null;
    if (id && !openedTabIds.includes(id)) {
      openedTabIds = [...openedTabIds, id];
    }
  });

  // Области раскладки монтируются сразу: они видны, и их книга должна быть
  // открыта без перехода по вкладкам. Набор открытых пополняется тем же
  // способом, что и при выборе вкладки.
  $effect(() => {
    const ids = paneTabs.map((pane) => pane.id);
    const missing = ids.filter((id) => !openedTabIds.includes(id));
    if (missing.length > 0) {
      openedTabIds = [...openedTabIds, ...missing];
    }
  });

  // Вкладки, убранные из проекта, забываются: их читалки размонтированы, и держать
  // их в наборе незачем.
  $effect(() => {
    const ids = new Set((project?.tabs ?? []).map((item) => item.id));
    const kept = openedTabIds.filter((id) => ids.has(id));
    if (kept.length !== openedTabIds.length) {
      openedTabIds = kept;
    }
  });

  /** Заметки книги активной вкладки для подсветки. */
  const tabNotes = $derived(tabItems.map((item) => item.note));

  /**
   * Страницы вкладок в постоянном порядке.
   *
   * Порядок задаётся порядком открытия, а не местом вкладки в списке:
   * перестановка вкладок не должна переставлять их контейнеры в DOM. В
   * контейнере живёт `<iframe>` читалки, а перемещение iframe по документу
   * перезагружает его — книга теряла загруженное состояние и навсегда
   * оставалась с надписью «Открытие книги…». Видима всегда одна страница,
   * поэтому порядок контейнеров в разметке ни на что не влияет.
   */
  const pageTabs = $derived.by(() => {
    const byId = new Map((project?.tabs ?? []).map((item) => [item.id, item]));
    const ids = [...openedTabIds];
    const activeId = project?.activeTabId ?? null;
    // Активная вкладка монтируется сразу, ещё до срабатывания эффекта, который
    // добавляет её в набор открытых.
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

  /**
   * Активация вкладки при клике внутри книги.
   *
   * Книга живёт в `<iframe>`: клик по её странице не порождает событий в
   * документе оболочки, до `pointerdown` на контейнере области он не доходит.
   * При переходе фокуса в рамку окно теряет фокус (`blur`), а
   * `document.activeElement` указывает на саму рамку — по ней и находится
   * вкладка под нажатием. Без этого инструмент неактивной вкладки открывался,
   * оставляя активной чужую вкладку.
   */
  $effect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    const onBlur = () => {
      // Смена окна тоже даёт `blur`: смотрим только на рамку книги.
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

  /**
   * Раскладка областей чтения проекта (одна, если не задана).
   *
   * На узком окне рядом с книгой места нет вовсе, поэтому раскладка
   * выключается: одна область и полоса вкладок над ней.
   */
  const layout = $derived<ProjectLayout>(
    narrowWindow ? 'single' : (project?.layout ?? 'single'),
  );

  /**
   * Вкладки, показанные областями.
   *
   * Состав областей задаётся пользователем: вкладку добавляют кнопкой
   * «слева/справа» или «сверху/снизу» на строке списка. Активная книга всегда
   * видна — если её ещё нет в составе, она встаёт последней областью.
   */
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

  /** Сколько областей уже показано: по нему гаснут кнопки добавления. */
  const paneCount = $derived(paneTabs.length);

  /** Заметки неактивных вкладок областей: идентификатор вкладки → заметки набора.
   *
   * Заметки принадлежат вкладке, а не книге: две вкладки одной книги — разные
   * рабочие места, и у каждой свой выбранный набор. Оболочка владеет заметками
   * только активной вкладки (их читает контроллер), соседним области читают
   * набор своей вкладки сами — иначе заметка пропадала при смене активной.
   */
  let paneNotesByTab = $state<Record<string, Note[]>>({});

  /** Ключи загрузки заметок областей: вкладка и её набор — повторно не читаются. */
  let paneNotesKeys = new Set<string>();

  /** Номер запроса заметок областей: ответы устаревших запросов отбрасываются. */
  let paneNotesToken = 0;

  /** Ключ загрузки заметок вкладки: вкладка и выбранный в ней набор. */
  function paneNotesKey(item: ProjectTab): string {
    return `${item.id}\u0000${item.noteSetId ?? ''}`;
  }

  /** Неактивные вкладки областей, чьи заметки нужно прочитать. */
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

  // Заметки неактивных вкладок читаются при появлении области и перечитываются
  // по номеру изменения хранилища: правка заметок одним действием меняет и
  // соседнюю вкладку, и подсветка должна совпасть сразу.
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
          // Набор разрешается тем же правилом, что у активной вкладки: выбор
          // вкладки главнее сохранённого для книги, а удалённый набор заменяется
          // первым. Без этого область с устаревшим идентификатором оставалась
          // без подсветки, хотя книга показывала заметки.
          const { sets: bookSets, activeSetId: savedActiveId } = await loadSets(key);
          const activeId = resolveActiveSetId(bookSets, item.noteSetId ?? savedActiveId);
          loaded[item.id] = activeId ? (await getSet(activeId)).notes : [];
        } catch {
          // Область остаётся без подсветки: книга при этом читается, а
          // повторяющееся сообщение заслонило бы её.
          loaded[item.id] = [];
        }
      }
      if (token !== paneNotesToken) {
        return;
      }
      paneNotesByTab = { ...paneNotesByTab, ...loaded };
    })();
  });

  // Забытые вкладки снимаются с кеша: вернув вкладку, заметки прочитаются снова.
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

  /** Заметки области: активной вкладке — из контроллера, прочим — из своего набора. */
  function notesForTab(tabId: string): Note[] {
    if (!tab || tabId === tab.id) {
      return tabNotes;
    }
    return paneNotesByTab[tabId] ?? [];
  }

  /** Читалки открытых вкладок: переход к заметке адресуется активной. */
  const readers = new Map<string, TabReader>();

  /** Снимок нижней панели по идентификатору вкладки. */
  let footerByTab: Record<string, FooterSnapshot> = $state({});

  /** Снимки свойств файла открытых книг: оболочка хранит их по вкладкам. */
  let propertiesTabs: Record<string, FilePropertiesSnapshot> = $state({});

  /** Снимки свойств извне (для тестов и внешних областей). */
  const externalProperties = $derived(propertiesByTab);

  /** Снимки свойств для панели: пришедшие от читалок плюс внешние. */
  const mergedProperties = $derived({ ...propertiesTabs, ...externalProperties });

  /** Снимок свойств вкладки, пришедший от читалки. */
  function handleProperties(tabId: string, snapshot: FilePropertiesSnapshot) {
    propertiesTabs = { ...propertiesTabs, [tabId]: snapshot };
  }

  /** Снимок свойств активной вкладки. */
  const activeProperties = $derived(tab ? (mergedProperties[tab.id] ?? null) : null);

  /** Снимок нижней панели активной вкладки. */
  const activeFooter = $derived(tab ? (footerByTab[tab.id] ?? null) : null);

  /**
   * Узкая компоновка: панель области накрывает книгу целиком.
   *
   * Это не «второй режим панели на всякий случай», а отдельная компоновка —
   * телефон и планшет, — где рядом с книгой места нет вовсе. На десктопе её не
   * бывает: минимальный размер окна не даёт уйти ниже порога.
   */
  function coversReading(): boolean {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia(NARROW_MAX_WIDTH).matches;
  }

  /*
   * Панель всегда стоит рядом с книгой и никогда её не накрывает.
   *
   * Раньше у панели было два режима: рядом и поверх. Второй появлялся, когда
   * рядом не оставалось места, и это порождало целый класс дефектов: панель
   * налезала на текст, меню заметки висело поверх неё, кнопки показывали не то
   * состояние. Режим один, а тесноту не даёт создать минимальный размер окна.
   *
   * Три панели занимают одно и то же место — слева от книги, — поэтому открыта
   * может быть только одна.
   */

  /** Плагин сообщил, что книга текучая: текст течёт и гарнитура применима.
   *
   * Список форматов в оболочке не держится: возможность сообщает плагин
   * формата, а страничные книги (PDF, DjVu) её просто не объявляют.
   */
  const flowingBook = $derived(activeFooter?.flowing === true);

  /** Доступные типы заметок вкладки.
   *
   * У текучей книги доступна только цитата: выбирать нечего, и на месте меню
   * инструмента показывается переключатель гарнитуры. Признак текучести у каждой
   * вкладки свой — его сообщает плагин её книги.
   */
  function tabAllowedTypes(tabId: string): readonly NoteType[] {
    const footer = footerByTab[tabId];
    return footer?.flowing ? FLOWING_NOTE_TYPES : NOTE_TYPES;
  }

  /** Инструмент заметок вкладки: у каждой книги свой выбор.
   *
   * Инструмент принадлежит вкладке, а не проекту: в соседней области может быть
   * другая книга с другим набором допустимых типов, и общий выбор создавал бы
   * заметку не того вида.
   */
  let toolsByTab = $state<Record<string, NoteTool>>({});

  /** Инструмент вкладки, приведённый к доступным ей типам.
   *
   * Хранится выбранный инструмент как есть, а недопустимый тип приводится при
   * чтении: книга может смениться на текучую, и фигура станет цитатой без
   * отдельного эффекта синхронизации.
   */
  function tabTool(tabId: string): NoteTool {
    return normalizeNoteTool(toolsByTab[tabId] ?? DEFAULT_NOTE_TOOL, tabAllowedTypes(tabId));
  }

  /** Смена инструмента вкладки. */
  function changeTabTool(tabId: string, value: NoteTool) {
    toolsByTab = { ...toolsByTab, [tabId]: value };
  }

  /** Передача признака текучести оболочке: от него зависит набор типов заметок. */
  $effect(() => {
    onFlowingChange?.(flowingBook);
  });

  /** Искала ли книга этот запрос с этой строгостью: повторно не спрашиваем. */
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

  /** Регистрация читалки вкладки и снятие её при размонтировании. */
  function registerReader(tabId: string, reader: TabReader | null) {
    if (!reader) {
      readers.delete(tabId);
      return;
    }
    readers.set(tabId, reader);
    // Вкладка смонтировалась уже после запроса (поиск по всем книгам открывает
    // их сам) — новая книга сразу получает тот же запрос.
    if (searchScope === 'all' && searchAllQuery.trim().length >= SEARCH_MIN_LENGTH) {
      if (!searchAnswered(tabId, searchAllQuery, allSearchOptions)) {
        reader.runFooterSearch(searchAllQuery.trim(), allSearchOptions);
      }
    }
  }

  /** Сохранение снимка нижней панели вкладки. */
  function handleFooter(tabId: string, snapshot: FooterSnapshot) {
    footerByTab = { ...footerByTab, [tabId]: snapshot };
  }

  /** Изменение масштаба активной вкладки из нижней панели. */
  function changeZoom(direction: 1 | -1) {
    if (tab) {
      readers.get(tab.id)?.changeFooterZoom(direction);
    }
  }

  /** Переход к соседней странице активной вкладки из нижней панели. */
  function stepPage(delta: number) {
    if (tab) {
      readers.get(tab.id)?.stepFooterPage(delta);
    }
  }

  /** Переход к заданному номеру страницы активной вкладки из нижней панели. */
  function goToPage(page: number) {
    if (tab) {
      readers.get(tab.id)?.gotoFooterPage(page);
    }
  }

  /** Где ищет панель: в открытой книге или во всех вкладках проекта. */
  let searchScope: SearchScope = $state<SearchScope>('book');
  /** Запрос поиска по всем книгам: он общий для панели, а не для вкладки. */
  let searchAllQuery = $state('');
  /** Строгость поиска по всем книгам: у каждой вкладки будет та же. */
  let allSearchOptions: SearchOptions = $state({ ...DEFAULT_SEARCH_OPTIONS });
  /** Номер выбранного совпадения списка всех книг. */
  let allMatchIndex: number | null = $state<number | null>(null);

  /** Планировщик поиска по всем книгам: запрос выполняется после затишья. */
  const allSearchScheduler = createSearchScheduler({
    run: (query) => runAllSearch(query),
    onReset: () => runAllSearch(''),
  });

  /**
   * Совпадения всех вкладок в порядке вкладок проекта.
   *
   * Каждая читалка публикует фрагменты своей книги в снимке нижней панели;
   * список собирается из снимков, а не из ответов по одной вкладке: так
   * результат приходит по мере готовности книг и не ждёт самую медленную.
   * Снимок, оставшийся от прежнего запроса или прежней строгости, не берётся:
   * он показывал бы не то, что ищут сейчас.
   */
  const listMatches = $derived.by(() => {
    if (searchScope === 'book') {
      // Поиск в книге тоже показывает список мест: страницу не прокручиваем,
      // место выбирает читатель строкой списка.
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
          // Вкладку называют так же, как на её полосе: одна книга может быть
          // открыта несколько раз, и различить вкладки можно только по имени.
          title: tabStripLabel(item),
          preview,
          place: places[index] ?? EMPTY_SEARCH_PLACE,
          index,
        });
      });
    }
    return result;
  });

  /** Найдено ли в какой-то книге больше, чем она готова показать. */
  const listMatchesTruncated = $derived(
    searchScope === 'all' &&
      (project?.tabs ?? []).some((item) => footerByTab[item.id]?.searchState.truncated === true),
  );

  /** Номер выбранного совпадения: в книге его знает она сама. */
  const matchIndex = $derived(
    searchScope === 'all' ? allMatchIndex : (activeFooter?.searchState.index ?? null),
  );

  /** Общее состояние поиска по всем книгам для панели. */
  const allSearchState = $derived<SearchState>({
    total: listMatches.length,
    index: allMatchIndex,
    // Обрезка хотя бы одной книги относится ко всему списку: найденного в ней
    // больше, чем показывает предел модуля рисования.
    truncated: listMatchesTruncated,
  });

  /** Идёт ли ещё поиск хотя бы в одной книге. */
  const allSearchBusy = $derived(
    searchScope === 'all' &&
      (project?.tabs ?? []).some((item) => footerByTab[item.id]?.searchBusy === true),
  );

  /** Панель поиска показывает снимок выбранной области. */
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
  /** Строгость панели: в книге её хранит читалка, по всем книгам — оболочка. */
  const searchOptions = $derived(
    searchScope === 'all' ? allSearchOptions : (activeFooter?.searchOptions ?? DEFAULT_SEARCH_OPTIONS),
  );

  /** Переключение панели поиска по книге.
   *
   * Поиск — отдельная панель, а не вкладка панели книги: это действие над
   * книгой, и оно не должно зажигать чужие кнопки. Панели занимают одно место,
   * поэтому открытие поиска закрывает остальные.
   */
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

  /** Изменение запроса поиска.
   *
   * В книге запрос уходит читалке, и она ищет сама. По всем книгам запрос
   * распределяется по вкладкам проекта после затишья набора: иначе каждая
   * буква запускала бы поиск во всех книгах сразу.
   */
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

  /** Переход к соседнему вхождению поиска. */
  function stepSearch(delta: 1 | -1) {
    if (searchScope === 'all') {
      stepAllSearch(delta);
      return;
    }
    if (tab) {
      readers.get(tab.id)?.stepFooterSearch(delta);
    }
  }

  /**
   * Смена области поиска.
   *
   * При переходе к книгам запрос текущей вкладки становится общим: искать то
   * же самое во всех вкладках — обычное продолжение поиска по книге. Обратный
   * переход ничего не перезапускает: вкладка уже получила этот запрос.
   */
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
    // Подсветка соседних книг — рабочий слой поиска по проекту: в режиме
    // одной книги она лишняя и снимается вместе с выходом из него.
    for (const item of project?.tabs ?? []) {
      if (item.id !== tab?.id) {
        readers.get(item.id)?.closeFooterSearch();
      }
    }
    // В режиме одной книги панель показывает запрос и найденное активной
    // вкладки: общий выбор места сбрасывается вместе с прежним режимом.
    allMatchIndex = null;
  }

  /** Смена строгости поиска: найденное переискивается с новыми уточнениями. */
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

  /**
   * Поиск запроса во всех вкладках проекта.
   *
   * Каждая вкладка ищет у себя и публикует фрагменты в снимке нижней панели;
   * список совпадений собирается из этих снимков. Так оболочка не держит текст
   * книг: его знает только тот, кто владеет книгой.
   */
  function runAllSearch(query: string) {
    const needle = query.trim();
    for (const item of project?.tabs ?? []) {
      const reader = readers.get(item.id);
      if (!reader) {
        continue;
      }
      // Поиск открыт во всех книгах: Escape и кнопка панели закрывают его в
      // проекте, а активная вкладка при переходе не выглядит «без поиска».
      reader.openFooterSearch();
      // Книга уже искала этот запрос с этой строгостью: повторно не спрашиваем.
      if (searchAnswered(item.id, needle, allSearchOptions)) {
        continue;
      }
      reader.runFooterSearch(needle.length >= SEARCH_MIN_LENGTH ? needle : '', allSearchOptions);
    }
  }

  /**
   * Монтирование всех вкладок проекта при поиске по всем книгам.
   *
   * В раскладке смонтированы только открытые ранее вкладки; остальные книги не
   * прочитаны, и искать в них нечем. Поиск по всем книгам открывает их все:
   * иначе «во всех книгах» находило бы только то, что уже показано на экране.
   */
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

  /** Переход к соседнему совпадению списка всех книг. */
  function stepAllSearch(delta: 1 | -1) {
    const next = stepMatchIndex(listMatches.length, allMatchIndex, delta);
    if (next === null) {
      return;
    }
    selectMatch(listMatches[next], next);
  }

  /** Переход к совпадению списка: активация вкладки и переход к вхождению. */
  function selectMatch(match: SearchMatch, index: number) {
    allMatchIndex = searchScope === 'all' ? index : allMatchIndex;
    if (project?.activeTabId !== match.tabId) {
      onSelectTab(match.tabId);
    }
    // Поиск открывается и в книге совпадения: панель принадлежит проекту, а
    // кнопка поиска в её строке должна быть нажата там, куда перешли.
    readers.get(match.tabId)?.openFooterSearch();
    readers.get(match.tabId)?.goToSearchHit(match.index);
  }

  /** Сброс области и общего запроса: панель снова начнёт с текущей книги. */
  function resetSearchScope() {
    allSearchScheduler.cancel();
    searchScope = 'book';
    searchAllQuery = '';
    allMatchIndex = null;
  }

  /**
   * Снятие поиска во всех вкладках проекта.
   *
   * Поиск по всем книгам оставляет подсветку в каждой книге, а панель у
   * активной вкладки одна. Поэтому закрытие панели снимает его везде: иначе
   * найденное осталось бы размеченным в соседних книгах без панели.
   */
  function closeAllSearch() {
    for (const item of project?.tabs ?? []) {
      readers.get(item.id)?.closeFooterSearch();
    }
    resetSearchScope();
  }

  /**
   * Поиск, открытый клавишей, показывает свою панель.
   *
   * Поиском владеет читалка (она его выполняет), а показывает его оболочка.
   * Эффект реагирует на переход «закрыт → открыт», поэтому кнопка панели не
   * дёргает уже открытый поиск.
   */
  let searchWasOpen = $state(false);
  $effect(() => {
    const open = activeFooter?.searchOpen === true;
    if (open && !searchWasOpen) {
      onOpenSearchPanel?.();
    }
    // Поиск закрылся в читалке (Escape или снятие запроса) — его панель уходит
    // вместе с ним: панель показывает то, чего уже нет. Поиск по всем книгам
    // закрывает панель сам: в нём открыт поиск каждой вкладки, и смена активной
    // книги не должна его закрывать.
    if (!open && searchWasOpen && searchOpen && searchScope !== 'all') {
      onCloseSearch?.();
    }
    searchWasOpen = open;
  });

  /** Переход к заметке в читалке активной вкладки. */
  export function goto(note: Note) {
    if (tab) {
      readers.get(tab.id)?.goto(note);
    }
  }

  /**
   * Закрытие поиска по книге активной вкладки.
   *
   * Поиск — своя панель: когда её закрывают или она уступает место другой,
   * поиск должен закрыться вместе с ней. Иначе его кнопка в строке книги
   * остаётся нажатой при открытой чужой панели.
   */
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

  /** Переход к главе книги; на узкой компоновке — с закрытием панели. */
  function goToChapter(chapter: FileChapter) {
    if (tab) {
      readers.get(tab.id)?.goToChapter(chapter);
    }
    if (coversReading()) {
      onToggleProperties?.();
    }
  }

  /** Переход к странице из панели свойств; на узкой компоновке — с закрытием. */
  function goToFilePage(page: number) {
    if (tab) {
      readers.get(tab.id)?.goToFilePage(page);
    }
    if (coversReading()) {
      onToggleProperties?.();
    }
  }

  /** Переход к закладке файла; на узкой компоновке — с закрытием панели. */
  function goToBookmark(bookmark: FileBookmark) {
    if (tab) {
      readers.get(tab.id)?.goToBookmark(bookmark);
    }
    if (coversReading()) {
      onToggleProperties?.();
    }
  }

  /** Заказ миниатюр страниц активной вкладки. */
  function requestThumbs(pages: number[], width: number) {
    if (tab) {
      readers.get(tab.id)?.requestThumbs(pages, width);
    }
  }

  /** Запуск анализа встроенных пометок активной вкладки. */
  function analyzeAnnotations() {
    if (tab) {
      readers.get(tab.id)?.analyzeAnnotations();
    }
  }

  /** Остановка анализа встроенных пометок активной вкладки. */
  function stopAnnotations() {
    if (tab) {
      readers.get(tab.id)?.stopAnnotations();
    }
  }

  /** Перегенерация превью страниц активной вкладки. */
  function regenerateThumbs() {
    if (tab) {
      readers.get(tab.id)?.regenerateThumbs();
    }
  }

  /** Показ или снятие показа встроенной пометки на странице.
   *
   * На узком окне панель закрывается после показа: пометка появляется на
   * странице. Панель стоит рядом и остаётся открытой: снимать её после показа
   * незачем. Снятие показа панель тоже не закрывает.
   */
  function toggleAnnotation(annotation: FileAnnotation, shown: boolean) {
    if (tab) {
      readers.get(tab.id)?.toggleAnnotation(annotation, shown);
    }
    if (shown && coversReading()) {
      onToggleProperties?.();
    }
  }

  /**
   * Показ только одной встроенной пометки активной вкладки.
   *
   * Клик по полосе пометки на странице сужает показ до этой записи: остальные
   * снимаются, и в списке видно, к какой пометке вёл щелчок.
   */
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

  /** Выбор заметки в панели: переход к ней.
   *
   * Панель стоит рядом с книгой и остаётся открытой: результат перехода виден
   * сразу, а список нужен для следующей заметки.
   */
  function selectNoteInPanel(note: Note) {
    onGoToNote(note);
    if (coversReading()) {
      onCloseNotes();
    }
  }

  /** Выбор вкладки в панели: переход к ней.
   *
   * Панель остаётся открытой — её показывает и скрывает кнопка панели.
   */
  function selectTabInPanel(id: string) {
    onSelectTab(id);
    if (coversReading()) {
      onToggleBooks();
    }
  }

  /** Переход к соседней вкладке клавишей: по кругу, как в браузере.
   *
   * Замена текущей вкладки — это тот же выбор вкладки, что и щелчком в полосе:
   * отдельного «горячего» пути к активной вкладке нет, иначе состояние
   * проекта менялось бы двумя способами.
   */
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

  /** Действия клавиатуры проекта, общие для всех вкладок.
   *
   * Регистрируются, пока проект смонтировано: пока оно есть в дереве,
   * его комбинации доступны, и наоборот. Проверка «есть ли сейчас чтение»
   * остаётся у читалки — она регистрирует свои действия сама.
   */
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
    // Клавиши проекта доступны, только пока показан сам раздел: в
    // настройках или библиотеке они не должны менять скрытые вкладки.
    if (!visible) {
      return;
    }
    return hotkeys.register('project', PROJECT_HOTKEYS);
  });
</script>

<div class="flex min-h-0 min-w-0 flex-1 flex-col" data-testid="project-area">
  <!--
    Верхняя полоса раздела идёт во всю ширину — над панелью проектов и чтением,
    как шапка библиотек над её панелью. У открытого проекта здесь шапка вкладок,
    у невыбранного — кнопка панели: место кнопки не зависит от того, открыта
    панель или нет.
  -->
  {#if !focusMode}
    <!--
      Шапка одна для открытого проекта и для его отсутствия: без проекта она
      показывает кнопку панели и название раздела, с проектом — его имя и
      вкладки. Отдельной полосы пустого состояния нет.
    -->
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
    {#if project}
    <!--
      На телефоне и планшете вкладки идут полосой под шапкой: список вкладок
      на узком окне не помещается рядом с книгой, а переключаться между ними
      нужно. Полоса показывает номер и название, «+» открывает добавление.
    -->
    <div
      class="flex flex-none items-center gap-1 overflow-x-auto bg-[var(--panel)] px-2 py-1 large-tablet:hidden"
      data-testid="mobile-tab-strip"
    >
      {#each project.tabs as item, index (item.id)}
        <button
          type="button"
          class="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-[var(--radius)] px-2 py-1 [font-family:inherit] {item.id ===
          project.activeTabId
            ? 'bg-[var(--tab-active-surface)] text-[var(--tab-active-foreground)]'
            : 'text-[var(--muted-foreground)]'}"
          title={tabTooltip(item)}
          style={item.color ? tabMarkStyle(item.color) : undefined}
          data-testid="mobile-tab"
          data-active={item.id === project.activeTabId ? 'true' : 'false'}
          onclick={() => onSelectTab(item.id)}
        >
          <span
            class="flex size-4 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold {item.color
              ? 'bg-[var(--tab-mark-fill)] text-[var(--tab-mark-ink)]'
              : 'bg-[var(--surface-inset)]'}"
            >{index + 1}</span
          >
          <span class="max-w-[9rem] truncate role-caption">{tabStripLabel(item)}</span>
        </button>
      {/each}
      <button
        type="button"
        class="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius)] text-[var(--muted-foreground)] [font-family:inherit]"
        title={t('app.project.area.mobileAdd')}
        aria-label={t('app.project.area.mobileAdd')}
        data-testid="mobile-tab-add"
        onclick={onAddBook}
      >
        <Icon name="plus" />
      </button>
    </div>
    {/if}
  {/if}
  <!--
    Ряд под полосой — место чтения. Список проектов живёт в окне: постоянной
    колонки нет, поэтому чтению отдаётся вся ширина, а окно открывается по
    нажатию названия в шапке.
  -->
  <div class="relative flex min-h-0 min-w-0 flex-1">
  <!--
    Окно выбора проекта — не панель: выбор редкий, и колонка отнимала у книги
    место. Без проекта окно обязательное (закрывать его некуда), с проектом —
    открывается названием в шапке. Свойства проекта открываются в этом же окне.
  -->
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
      <!--
        Рабочая часть: слева — состав проекта (вкладки или добавление книги),
        справа — всё про книгу (заметки, свойства файла, поиск по тексту).
        Открыта одна панель с каждой стороны, но открываются они по очереди:
        две сразу отнимали бы у книги половину ширины.
      -->
      <div class="relative flex min-h-0 flex-1">
        <!--
          В сосредоточенном чтении панелей нет совсем: режим оставляет книгу и
          выход из него.
        -->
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
          class="relative flex min-h-0 min-w-0 flex-1 flex-col bg-[var(--panel)]"
          data-testid="project-reading"
        >
        {#if addBookOpen}
          <!--
            Быстрое добавление — поверх книги: каталог за панелью не сдвигается
            и не сужается, а книга остаётся на своём месте.
          -->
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
        <!--
          Инструмент заметок «висит» в левом верхнем углу каждой области чтения
          со своим отступом: у каждой вкладки своя книга, свой набор допустимых
          типов и свой выбранный инструмент. У страничной книги это меню выбора
          типа, у текучей — переключатель гарнитуры: выбирать там нечего, кроме
          цитаты. Инструмент принадлежит области, а не шапке проекта: иначе одна
          кнопка правила бы всеми вкладками сразу.
        -->
        {#if project.tabs.length === 0}
          <div class="flex h-full items-center justify-center p-6" data-testid="project-empty">
            <EmptyState
              icon="project"
              title={t('app.project.area.empty.title')}
              description={t('app.project.area.empty.description')}
            />
          </div>
        {:else}
          <!--
            Рабочая часть раскладывается по выбранной раскладке: одна область,
            вкладки рядом или друг под другом. Состав областей задаёт
            пользователь кнопками на строках списка, а не порядок вкладок:
            вкладку можно показать, не меняя её места в проекте.

            Контейнеры стоят в постоянном порядке DOM: перемещение `<iframe>`
            читалки перезагружало бы книгу, поэтому перестановка вкладок меняет
            только видимость контейнеров, а не их место в разметке.
          -->
          <!--
            Боковой отступ держится у края без панели и снимается со стороны
            открытой панели: область примыкает к ней вплотную, а внешний край
            сохраняет тот же px-2, что и при закрытых панелях. На узком окне
            панели накладные, поэтому отступ там не меняется.
          -->
          <div
            class="flex min-h-0 min-w-0 flex-1 gap-1.5 px-2 overflow-hidden bg-[var(--panel)] {!focusMode && booksOpen
              ? 'large-tablet:pl-0'
              : ''} {!focusMode && (notesOpen || propertiesOpen || searchOpen)
              ? 'large-tablet:pr-0'
              : ''}"
            class:flex-col={layout === 'rows'}
            data-testid="project-panes"
            data-layout={layout}
          >
            {#each pageTabs as item (item.id)}
              {@const mounted =
                item.id === project.activeTabId || openedTabIds.includes(item.id)}
              {@const shown = paneTabs.some((pane) => pane.id === item.id)}
              <!--
                Место области задаётся порядком состава, а не разметкой:
                контейнеры стоят в постоянном порядке DOM (перемещение
                `<iframe>` перезагружало бы книгу), а `order` расставляет их
                видимо так, как вкладки добавлены в раскладку.
              -->
              {@const paneIndex = paneTabs.findIndex((pane) => pane.id === item.id)}
              <div
                class="min-h-0 min-w-0"
                class:flex-1={shown}
                class:flex={shown}
                class:flex-col={shown}
                class:gap-0.5={shown}
                class:hidden={!shown}
                style={paneIndex >= 0 ? `order: ${paneIndex}` : undefined}
                data-testid="project-pane"
                data-tab-id={item.id}
                data-active={item.id === project.activeTabId ? 'true' : 'false'}
                role="presentation">
                {#if shown}
                  <!--
                    Шапка области и её содержимое — два самостоятельных блока:
                    у каждого свои скругления по всему периметру. Между ними
                    узкий зазор: в светлых наборах шапка активной вкладки и
                    страница книги одного тона, и без зазора они читались одним
                    блоком — вкладка «прилипала» к области чтения. Высота шапки
                    постоянна: кнопка закрытия есть только в раскладке, и без неё
                    шапка не должна становиться ниже — иначе полоса «прыгает»
                    при смене режима.

                    Наведение внутри полосы — доля чернил, а не `--surface-hover`:
                    полоса вкладки стоит на полосе области, и общий шаг наведения
                    на ней почти не виден, особенно в тёмных палитрах.
                  -->
                  <div
                    class="flex h-[var(--pane-strip-height)] flex-none items-center gap-1 rounded-[var(--radius)] p-0.5 [--surface-hover:var(--panel-key-hover)] {item.id ===
                    project.activeTabId
                      ? 'bg-[var(--tab-active-surface)] text-[var(--tab-active-foreground)]'
                      : 'bg-[var(--tab-inactive-surface)] text-[var(--tab-inactive-foreground)]'}">
                    <!--
                      Полоса области: номер и подпись вкладки одной строкой. Она
                      есть всегда, включая одну область: заголовок книги живёт
                      внутри области чтения и не переезжает в шапку. Нажатие
                      делает вкладку активной, но не переставляет области.
                    -->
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
                    <!--
                      Вкладка делить раскладку не обязана: у неё можно оставить
                      одну область и убрать из раскладки. Кнопка стоит на полосе
                      только там, где областей больше одной — при одной области
                      убирать нечего.
                    -->
                    {#if paneCount > 1 && onRemovePane}
                      <Button
                        variant="ghost"
                        size="icon"
                        class="size-7 shrink-0"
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
                  class="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-[var(--radius)]"
                  class:hidden={!shown}
                  data-testid="project-tab-page"
                  data-active={item.id === project.activeTabId ? 'true' : 'false'}
                  onfocusin={() => {
                    // Фокус в книге неактивной области — это нажатие в ней:
                    // вкладка становится активной сразу, без отдельного шага.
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
                        {palette}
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
                          // Нажатие в книге неактивной области — это выбор её
                          // вкладки: книга в отдельном документе, и событие до
                          // окна не доходит, поэтому область сообщает о нём
                          // сама. Отдельного шага «сначала активировать» нет.
                          if (item.id !== project.activeTabId) {
                            onSelectTab(item.id);
                          }
                        }}
                      />
                    {/key}
                  {/if}
                  <!--
                    Инструмент заметок вкладки стоит поверх её области чтения:
                    одна кнопка на область, а не одна на проект. У текучей книги
                    здесь переключатель гарнитуры, у страничной — меню типа.
                  -->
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
        <!--
          Справа от книги — всё, что относится к книге: заметки, свойства файла
          и поиск по тексту. Состав проекта (вкладки) живёт слева, и одно не
          путается с другим. Открыта одна панель: это подсказка к чтению, а не
          второе окно рядом с книгой.
        -->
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
          <!--
            Панель открывается и до того, как пришли свойства вкладки: иначе
            нажатие кнопки «Книга» не давало бы видимого отклика, пока читалка
            грузится. До снимка панель показывает, что показывать нечего.

            Пересоздаётся при смене активной вкладки: показ пометки и запрос
            разбора относятся к конкретной книге и не должны переезжать на
            соседнюю.
          -->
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
            onOpenRegistry={onOpenNotesRegistry}
          />
        {/if}
      </div>
      <!--
        Строка книги стоит под панелью и книгой во всю ширину проекта,
        поэтому открытие и закрытие панели не переставляет её кнопки: основание
        того, на что нажимают, не сдвигается. Слева — где я в книге, справа —
        навигация, масштаб и остальное управление чтением.

        В сосредоточенном чтении строка уходит вместе с остальным хромом: режим
        оставляет книгу и один выход из него.
      -->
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
      <!--
        Выход из сосредоточенного чтения — единственный элемент поверх книги.
        Кнопка плавающая и стоит у нижнего края: она не занимает строку и не
        спорит с инструментами заметок в верхнем углу.
      -->
      {#if focusMode && onToggleFocus}
        <div class="pointer-events-none absolute inset-x-0 bottom-4 z-20 flex justify-center">
          <Button
            variant="primary"
            class="pointer-events-auto shadow-overlay"
            title={t('app.project.area.focusExit')}
            ariaLabel={t('app.project.area.focusExit')}
            testId="project-focus-exit"
            onclick={onToggleFocus}
          >
            <Icon name="focus" />
            {t('app.project.area.focusExitShort')}
          </Button>
        </div>
      {/if}
    </div>
    </div>
  {/if}
  </div>
  </div>
</div>
