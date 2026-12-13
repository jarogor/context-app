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
    DEFAULT_PALETTE,
    DEFAULT_READER_FONT,
    DEFAULT_READER_THEME,
    type PaletteId,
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
    /** Путь к файлу открытой книги (вложение вкладки). */
    path: string;
    /** Название открытой книги. */
    title: string;
    /** Начальный масштаб чтения в процентах. */
    initialZoom?: number;
    /** Начальная позиция чтения в процентах. */
    initialPosition?: number;
    /** Видима ли область проекта. */
    visible?: boolean;
    /**
     * Какая боковая панель открыта: вкладки, заметки, книга или никакая.
     *
     * Меню заметки стоит в координатах книги. Пока панель открыта, меню
     * относится к тексту, которого не видно или который сдвинут, поэтому оно
     * закрывается при любой смене панели — одно правило для всех панелей и
     * обоих их режимов, рядом и поверх.
     */
    panel?: 'books' | 'notes' | 'properties' | 'search' | null;
    /** Заметки книги для подсветки. */
    notes?: Note[];
    /** Активный инструмент создания заметок. */
    tool?: NoteTool;
    /** Тема области чтения (светлая или тёмная). */
    readerTheme?: ReaderThemeId;
    /** Гарнитура книги: с засечками или без. */
    readerFont?: ReaderFontId;
    /** Палитра оформления: общий реестр дизайн-системы. */
    palette?: PaletteId;
    onStateChange?: (state: { zoom: number; position: number }) => void;
    /** Снимок состояния нижней панели чтения для проекта. */
    onFooter?: (snapshot: FooterSnapshot) => void;
    /** Выделение пользователя, ставшее цитатой. */
    onQuote?: (anchor: QuoteAnchor, color: NoteColor) => void;
    /** Подтверждение текстовой карточки в выбранном проекте. */
    onTextNote?: (anchor: QuoteAnchor, text: string, color: NoteColor) => void;
    /** Правка текста и цвета существующей текстовой карточки. */
    onEditNoteText?: (noteId: string, text: string, color: NoteColor) => void;
    /** Готовая заметка-фигура. */
    onShape?: (anchor: QuoteAnchor, shape: ShapeKind, geometry: string, color: NoteColor) => void;
    /** Просьба указать файл недоступной книги. */
    onRepoint?: () => void;
    /** Клик по подсветке заметки: открыть панель и выбрать заметку. */
    onNoteClick?: (noteId: string) => void;
    /** Клик по полосе встроенной пометки на странице. */
    onAnnotationClick?: (annotationId: string) => void;
    /** Перемещение заметки или сдвиг границ цитаты. */
    onPlaceNote?: (noteId: string, anchor: QuoteAnchor, geometry?: string) => void;
    /** Снимок свойств открытого файла для панели проекта. */
    onProperties?: (snapshot: FilePropertiesSnapshot) => void;
    /** Нажатие в книге: неактивная вкладка области становится активной. */
    onPress?: () => void;
  }

  /**
   * Снимок состояния нижней панели чтения.
   *
   * `ProjectArea` рисует единую нижнюю панель проекта из снимка
   * активной вкладки, а команды панели отправляет обратно в её читалку.
   */
  export interface FooterSnapshot {
    /** Читается ли книга плагином проекта. */
    project: boolean;
    /** Поддерживает ли плагин изменение масштаба. */
    projectZoom: boolean;
    /** Поддерживает ли плагин страницы. */
    projectPages: boolean;
    /** Текучая ли книга: текст течёт по колонке. */
    flowing: boolean;
    /** Текущая страница плагина или `null`. */
    page: number | null;
    /** Общее число страниц плагина или `null`. */
    pageCount: number | null;
    /** Текущий масштаб в процентах. */
    zoom: number;
    /** Нижняя граница масштаба. */
    minZoom: number;
    /** Верхняя граница масштаба. */
    maxZoom: number;
    /** Прогресс чтения в процентах. */
    progress: number;
    /** Открыта ли панель поиска по книге. */
    searchOpen: boolean;
    /** Текущий запрос поиска. */
    searchQuery: string;
    /** Состояние поиска: сколько найдено и к какому вхождению ведёт переход. */
    searchState: SearchState;
    /** Строгость поиска: точный регистр и границы слова. */
    searchOptions: SearchOptions;
    /** Фрагменты найденных вхождений текущей книги (для списка панели). */
    searchHits: SearchPreview[];
    /** Места найденных вхождений текущей книги (для списка панели). */
    searchPlaces: SearchPlace[];
    /** Идёт ли поиск. */
    searchBusy: boolean;
    /** Ошибка поиска. */
    searchError: string | null;
  }

  let {
    path,
    title,
    initialZoom = 100,
    initialPosition = 0,
    visible = true,
    panel = null,
    notes = [],
    tool = DEFAULT_NOTE_TOOL,
    readerTheme = DEFAULT_READER_THEME,
    readerFont = DEFAULT_READER_FONT,
    palette = DEFAULT_PALETTE,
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

  /** Минимальный и максимальный масштаб текста в процентах. */
  const TEXT_MIN_ZOOM = 60;
  const TEXT_MAX_ZOOM = 220;
  /** Минимальный и максимальный масштаб страничного формата в процентах.
   *
   * Страницы измеряются собственной шкалой файла, поэтому диапазон шире: от
   * почти нечитаемого обзора до сильного увеличения фрагмента.
   */
  const PAGE_MIN_ZOOM = 5;
  const PAGE_MAX_ZOOM = 1000;

  /** Содержимое книги (текстовые форматы). */
  /** Плагин проекта, если формат читается им. */
  let project: ProjectSelection | null = $state(null);
  /** Идёт загрузка содержимого. */
  let loading = $state(true);
  /** Ошибка загрузки содержимого. */
  let error: string | null = $state(null);
  /** Формат не поддерживается встроенным чтением. */
  let unsupported = $state(false);
  /** Книга недоступна: файл не читается или не найден. */
  let unavailable = $state(false);
  /** Масштаб текста в процентах (начальное значение берётся один раз).
   *
   * Это НАМЕРЕНИЕ пользователя: подпись кнопок меняется сразу на каждом
   * нажатии. В содержимое уходит `appliedZoom`, и уходит склеенной серией —
   * см. `zoomApply`. */
  let zoom = $state(untrack(() => initialZoom));
  /** Масштаб, реально применённый к содержимому после затишья серии. */
  let appliedZoom = $state(untrack(() => initialZoom));
  /** Масштаб плагина уже принят (или пользователь задал свой): повторно не
   * принимается. Иначе при серии нажатий плагин присылал прежний масштаб, и
   * шкала возвращалась на шаг назад — масштаб «прыгал» дважды. */
  let pluginZoomTaken = $state(false);
  /** Прогресс чтения в процентах. */
  let progress = $state(untrack(() => initialPosition));
  /** Поддерживает ли плагин проекта изменение масштаба. */
  let projectZoom = $state(true);
  /** Поддерживает ли плагин проекта страницы. */
  let projectPages = $state(false);
  /** Текучая ли книга: возможность сообщает плагин формата. */
  let flowing = $state(false);
  /** Сноска, показанная плагином у маркера: меню рисует оболочка. */
  let projectFootnote = $state<ProjectFootnote | null>(null);
  /** Прогресс загрузки содержимого плагина в процентах. */
  let loadProgress = $state<number | null>(null);
  /** Действующие границы масштаба: шире для страничных форматов. */
  const minZoom = $derived(projectPages ? PAGE_MIN_ZOOM : TEXT_MIN_ZOOM);
  const maxZoom = $derived(projectPages ? PAGE_MAX_ZOOM : TEXT_MAX_ZOOM);
  /** Текущая страница плагина проекта. */
  let projectPage = $state<number | null>(null);
  /** Общее число страниц плагина проекта. */
  let projectPageCount = $state<number | null>(null);
  /** Область содержимого плагина для перехода к странице и заметке. */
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
  /** Незавершённый якорь выделения для создания заметки. */
  let pendingAnchor: QuoteAnchor | null = $state(null);
  /** Позиция меню создания заметки. */
  let menuPosition: { x: number; y: number } | null = $state(null);
  /** Контекстное меню заметки страничного формата (прямоугольник и тип). */
  let noteMenu: {
    noteId: string;
    noteType: NoteType;
    left: number;
    top: number;
    bottom: number;
  } | null = $state(null);
  /** Идёт правка заметки: перемещение или границы цитаты.
   *
   * Режим живёт в плагине — он владеет документом книги. Оболочка знает лишь,
   * что режим включён: по Escape она просит плагин выйти из него. Щелчки внутри
   * книги разбирает плагин сам; оболочка их не трогает, иначе правка срывалась
   * бы на первом же нажатии.
   */
  let noteEditing = $state(false);
  /** Незавершённая точка создания текстовой карточки. */
  let pendingTextAnchor: QuoteAnchor | null = $state(null);

  /** Точка клика для окна ввода текста: там оно и открывается. */
  let pendingTextPoint: { x: number; y: number } | null = $state(null);
  /** Правка текста существующей карточки: заметка, её текст, цвет и место. */
  let editingTextNote:
    | {
        noteId: string;
        text: string;
        color: NoteColor;
        point: { x: number; y: number } | null;
      }
    | null = $state(null);
  /** Область содержимого: по ней считаются экранные координаты заметки. */
  let readerArea: HTMLDivElement | undefined = $state();
  /** Ширина области содержимого: по ней ограничивается позиция меню. */
  let readerAreaWidth = $state(0);
  /** Высота области содержимого: по ней меню переносится выше выделения. */
  let readerAreaHeight = $state(0);
  /** Открыта ли панель поиска по книге. */
  let searchOpen = $state(false);
  /** Текущий запрос поиска. */
  let searchQuery = $state('');
  /** Состояние поиска: сколько найдено и к какому вхождению ведёт переход. */
  let searchState: SearchState = $state(EMPTY_SEARCH_STATE);
  /** Идёт ли поиск, выполняемый плагином формата. */
  let searchBusy = $state(false);
  /** Ошибка поиска. */
  let searchError: string | null = $state(null);
  /** Строгость поиска: точный регистр и границы слова. */
  let searchOptions: SearchOptions = $state({ ...DEFAULT_SEARCH_OPTIONS });
  /** Фрагменты найденных вхождений этой книги: их переиспользует панель. */
  let searchHits: SearchPreview[] = $state([]);
  /** Места найденных вхождений этой книги: страница или доля книги. */
  let searchPlaces: SearchPlace[] = $state([]);
  /** Свойства открытого файла: содержание, закладки, превью и пометки. */
  let properties: FilePropertiesSnapshot = $state(emptyProperties());
  /** Пометки, показ которых включён на страницах. */
  let shownAnnotations: string[] = $state([]);

  /** Позиция меню создания заметки внутри области содержимого.
   *
   * Координаты выделения приходят из области содержимого и уже заданы от её
   * верхнего левого угла; ограничение держит меню внутри области и над краем.
   */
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

  /**
   * Применение масштаба к содержимому со склейкой серии нажатий.
   *
   * Кнопки масштаба и подпись общие для всех форматов, поэтому и склейка живёт
   * здесь, а не в плагине формата: иначе каждый плагин повторял бы её сам.
   *
   * Подпись и состояние вкладки меняются сразу на нажатии (это намерение
   * пользователя), а содержимое получает масштаб склеенной серией — несколько
   * нажатий подряд дают одну перестройку страницы.
   */
  const zoomApply = createZoomCoalescer((value) => {
    appliedZoom = value;
  });

  /** Сообщение об изменении состояния чтения вкладки. */
  function reportState() {
    onStateChange?.({ zoom, position: progress });
  }

  /** Переход к заданному номеру страницы с учётом границ. */
  function goToPage(page: number) {
    projectContent?.gotoPage(clampPage(page, projectPageCount));
  }

  /** Переход к соседней странице с учётом границ. */
  function stepPage(delta: number) {
    if (projectPage !== null && canStepPage(projectPage, projectPageCount, delta)) {
      projectContent?.gotoPage(projectPage + delta);
    }
  }

  /** Переключение панели поиска по книге.
   *
   * Закрытие поиска снимает подсветку найденного: она рабочий слой, а не
   * заметка, и без панели читалась бы как случайная разметка книги.
   */
  function toggleSearch() {
    searchOpen = !searchOpen;
    if (!searchOpen) {
      resetSearch();
    }
  }

  /** Регистрация панели поиска слоем закрытия.
   *
   * Escape приходит от общего диспетчера действий: панель сообщает о себе, пока
   * открыта, и закрывается в порядке появления вместе с остальными слоями — без
   * собственного обработчика клавиши.
   */
  $effect(() => {
    if (!searchOpen) {
      return;
    }
    return pushDismissLayer(() => {
      searchOpen = false;
      resetSearch();
    });
  });

  /** Регистрация меню создания заметки слоем закрытия. */
  $effect(() => {
    if (!pendingAnchor) {
      return;
    }
    return pushDismissLayer(dismissProjectMenu);
  });

  /**
   * Клик мимо меню создания заметки закрывает его.
   *
   * Само меню и выделение живут в документе читалки, поэтому щелчок в любом
   * другом месте — и в оболочке, и в тексте книги — означает отказ от заметки.
   * Слушается фаза перехвата: иначе щелчок по странице книги не дошёл бы до
   * документа оболочки, потому что книга — отдельный документ внутри iframe.
   */
  $effect(() => {
    if (!menuPosition || !pendingAnchor) {
      return;
    }
    /** Закрытие меню, если щелчок пришёлся мимо него. */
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

  /**
   * Смена боковой панели закрывает меню заметки.
   *
   * Меню привязано к прямоугольнику заметки в книге: когда панель открыта,
   * текст под ней сдвинут или накрыт, и меню висит над панелью, не относясь ни
   * к чему. Правило одно на все панели и оба их режима. Начальное значение
   * панели не считается сменой: меню в этот момент ещё не открыто.
   */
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

  /**
   * Клик мимо меню заметки закрывает его.
   *
   * Правило то же, что у меню создания: меню относится к прямоугольнику заметки,
   * и щелчок в любом другом месте — по книге, панели или строке книги — означает
   * конец работы с ним. Слушается фаза перехвата, иначе щелчок внутри книги не
   * дошёл бы до документа оболочки.
   */
  $effect(() => {
    if (!noteMenu) {
      return;
    }
    /** Закрытие меню, если щелчок пришёлся мимо него. */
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

  /** Регистрация правки заметки слоем закрытия: Escape её отменяет. */
  $effect(() => {
    if (!noteEditing) {
      return;
    }
    return pushDismissLayer(cancelNoteEditing);
  });

  /**
   * Щелчок мимо книги отменяет правку заметки.
   *
   * Внутри книги события приходят её документу и сюда не доходят: там режим
   * снимает сам плагин. Здесь ловится только то, что происходит в оболочке —
   * по панели, строке книги или пустому месту. Слушается `click`, а не
   * `pointerdown`: нажатие может начать протяжку, и отмена по нажатию рвала бы
   * её раньше, чем плагин получил событие.
   */
  $effect(() => {
    if (!noteEditing) {
      return;
    }
    /** Отмена правки, если щелчок пришёлся вне области чтения. */
    const onClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) {
        return;
      }
      // Кнопка меню, включающая правку, находится вне области чтения: без этой
      // проверки режим снимался бы тем же щелчком, который его включил.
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

  /** Регистрация контекстного меню заметки слоем закрытия. */
  $effect(() => {
    if (!noteMenu) {
      return;
    }
    return pushDismissLayer(closeNoteMenu);
  });

  /** Регистрация правки текста заметки слоем закрытия. */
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

  /** Планировщик поиска: набор запроса не запускает поиск на каждую букву.
   *
   * Поиск по всему тексту книги — заметная работа, поэтому он идёт после
   * затишья набора, а запрос короче двух символов не ищется вовсе.
   */
  const searchScheduler = createSearchScheduler({
    run: (needle) => applySearch(needle),
    onReset: () => clearSearchResults(),
  });

  /** Снятие результата поиска во всех видах содержимого. */
  function clearSearchResults() {
    searchState = EMPTY_SEARCH_STATE;
    searchHits = [];
    searchPlaces = [];
    searchBusy = false;
    projectContent?.search('');
  }

  /** Снятие поиска во всех видах содержимого. */
  function resetSearch() {
    searchScheduler.cancel();
    searchQuery = '';
    searchError = null;
    clearSearchResults();
  }

  /** Изменение запроса поиска: поиск запускается после затишья набора. */
  function changeSearch(query: string) {
    searchQuery = query;
    searchError = null;
    searchScheduler.change(query);
  }

  /**
   * Изменение строгости поиска.
   *
   * Строгость меняет то, что найдено, а не только показ: запрос применяется
   * заново, если он набран. Пустой запрос молчит — искать нечего.
   */
  function changeSearchOptions(next: SearchOptions) {
    searchOptions = next;
    const needle = searchQuery.trim();
    if (needle.length < SEARCH_MIN_LENGTH) {
      return;
    }
    searchScheduler.cancel();
    applySearch(needle);
  }

  /** Выполнение поиска по готовому запросу в области чтения формата. */
  function applySearch(needle: string) {
    if (projectContent) {
      // Плагин формата ищет по текстовому слою страниц и отвечает событием
      // `search`: ответ несёт запрос, поэтому устаревший ответ не применяется.
      searchBusy = true;
      searchState = EMPTY_SEARCH_STATE;
      searchHits = [];
      searchPlaces = [];
      projectContent.search(needle, searchOptions);
      return;
    }
    // Область чтения ещё не готова: запрос применится, когда она появится.
    searchBusy = true;
  }

  /** Переход к соседнему вхождению поиска по кругу. */
  function stepSearch(delta: 1 | -1) {
    // Отложенный поиск ещё не выполнен (Enter сразу после набора): сначала
    // применяется запрос, а переход делает уже следующий Enter.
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

  /** Результат поиска, сообщённый плагином формата. */
  function handleProjectSearch(result: ProjectSearchResult) {
    // Ответ на прежний запрос (пользователь уже дописал слово) не применяется.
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

  /** Переход к вхождению по номеру: так адресует вхождение список панели. */
  export function goToSearchHit(index: number) {
    searchState = withSearchIndex(searchState, index);
    projectContent?.gotoSearchHit(index);
  }

  /** Применение текущего запроса, когда область чтения стала готова.
   *
   * Поиск можно открыть и набирать, пока книга ещё грузится: тогда запрос
   * сохраняется и применяется сразу после появления области чтения, а не
   * теряется. Реагирует только на появление области — набор в поле запроса
   * ищет сам, эффект повторного запроса не вызывает.
   */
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

  /** Создание заметки-цитаты по выделению на странице заданным цветом. */
  function confirmProjectQuote(color: NoteColor) {
    const anchor = pendingAnchor;
    dismissProjectMenu();
    if (anchor) {
      onQuote?.(anchor, color);
    }
  }

  /**
   * Отмена меню создания заметки по сигналу плагина.
   *
   * `clearSelection` не вызывается: это обработчик сигнала «выделения больше
   * нет», а команда «снять выделение» заставляла плагин снова сообщить о
   * снятии — и каждое движение мыши в начале протяжки сбрасывало её, не давая
   * выделению возникнуть.
   */
  function dismissProjectMenu() {
    pendingAnchor = null;
    menuPosition = null;
  }

  /** Закрытие контекстного меню заметки страничного формата. */
  function closeNoteMenu() {
    noteMenu = null;
  }

  /** Команда меню заметки: перемещение или правка границ. */
  function runNoteMenuAction(action: 'move' | 'resize') {
    const menu = noteMenu;
    noteMenu = null;
    if (menu) {
      noteEditing = true;
      projectContent?.noteMenuAction(menu.noteId, action);
    }
  }

  /** Выход из режима правки заметки по Escape. */
  function cancelNoteEditing() {
    if (!noteEditing) {
      return;
    }
    noteEditing = false;
    projectContent?.noteMenuAction('', 'cancel');
  }

  /** Правка закончилась: плагин сообщил о выходе из режима. */
  function finishNoteEditing() {
    noteEditing = false;
  }

  /** Открытие правки текста карточки по её контекстному меню (плагин проекта). */
  function startEditNoteText() {
    const menu = noteMenu;
    noteMenu = null;
    if (menu) {
      openNoteTextEditor(menu.noteId, { x: menu.left, y: menu.top });
    }
  }

  /** Открытие окна правки текста: заметка ищется в активном наборе по типу.
   *
   * Точка приходит в координатах области чтения (плагин сообщает прямоугольник
   * заметки в её документе). Окно ввода открывается у самой заметки: там, где
   * пользователь её выбрал, а не внизу области.
   */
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

  /** Перевод точки области чтения в экранные координаты окна.
   *
   * Заметка живёт в документе книги, а окно правки — в документе оболочки:
   * без перевода оно открывалось бы со сдвигом на положение области.
   */
  function areaPoint(at: { x: number; y: number }): { x: number; y: number } {
    const box = readerArea?.getBoundingClientRect();
    if (!box) {
      return at;
    }
    return { x: box.left + at.x, y: box.top + at.y };
  }

  /** Подтверждение правки текста карточки: сохранение текста и цвета заметки. */
  function commitEditNoteText(text: string, color: NoteColor) {
    const editing = editingTextNote;
    editingTextNote = null;
    if (editing) {
      onEditNoteText?.(editing.noteId, text, color);
    }
  }

  /** Отмена правки текста карточки. */
  function cancelEditNoteText() {
    editingTextNote = null;
  }

  /** Начало ввода текстовой карточки в выбранной точке. */
  function startTextCard(anchor: QuoteAnchor, point?: { x: number; y: number }) {
    pendingTextAnchor = anchor;
    pendingTextPoint = point ?? null;
  }

  /** Подтверждение текстовой карточки: пустой текст не сохраняется. */
  function commitTextCard(text: string, color: NoteColor) {
    const anchor = pendingTextAnchor;
    pendingTextAnchor = null;
    pendingTextPoint = null;
    if (anchor) {
      onTextNote?.(anchor, text, color);
    }
  }

  /** Отмена ввода текстовой карточки. */
  function cancelTextCard() {
    pendingTextAnchor = null;
    pendingTextPoint = null;
  }

  /** Загрузка содержимого книги.
   *
   * Проект не знает, откуда книга: файл читается ядром по пути. Если
   * файл не найден или не читается, вкладка предлагает указать файл заново, а
   * не завершает работу.
   */
  async function load(value: string) {
    loading = true;
    error = null;
    unsupported = false;
    unavailable = false;
    project = null;
    const format = formatFromPath(value);
    properties = {
      ...emptyProperties(format),
      // Читатель выбирается по плагину формата: встроенного чтения нет.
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
        // Свойства файла из прошлого открытия: закладки, число страниц,
        // встроенные пометки и превью показываются до разбора файла заново.
        await applyCachedProperties(value);
      } else {
        unsupported = true;
      }
    } catch (e) {
      unavailable = true;
      error = String(e);
      // Техническая причина — в журнал: пользователю она не объясняет ничего,
      // а на экране остаётся предложение открыть файл иначе.
      void logEvent({
        message: `Книга не открыта: ${String(e)}`,
        severity: 'error',
        source: 'reader',
      }).catch(() => undefined);
    } finally {
      loading = false;
    }
  }

  /** Применение свойств книги из дискового кэша.
   *
   * Кэш читается до загрузки плагина и показывает закладки, число страниц и
   * превью сразу; плагин затем дорисует недостающее. Превью и пометки из кэша
   * помечаются готовыми, чтобы панель не заказывала их повторно.
   */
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
      // Кэш пометок пришёл целиком: панель не заказывает разбор заново. При
      // этом сама поддержка пометок у формата подтвердится возможностями
      // плагина; если файл изменился, кэш отсеется по свежести и разбор пойдёт.
      annotationsCached: cached.annotations.length > 0,
    };
  }

  /** Изменение масштаба текста в допустимых границах по общей лестнице уровней.
   *
   * Шаг не фиксирован: и увеличение, и уменьшение переходят к соседнему уровню
   * шкалы (`nextZoom`), поэтому шкала обратима и не ломается у нижней границы.
   */
  function changeZoom(direction: ZoomDirection) {
    // Пользователь задал масштаб сам: значение плагина больше не принимается.
    pluginZoomTaken = true;
    zoom = nextZoom(zoom, direction, minZoom, maxZoom);
    // Подпись и состояние вкладки — сразу, содержимое — склеенной серией.
    reportState();
    zoomApply.request(zoom);
  }

  /**
   * Повторная проверка пути недоступной книги.
   *
   * Книга может лежать на съёмном носителе: пока его подключают, путь уже
   * снова ведёт к файлу, но приложение об этом не знает. Повторное чтение
   * открывает книгу, если файл стал доступен.
   */
  function recheck() {
    void load(path);
  }

  /** Открытие файла книги. */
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

  /** Снимок состояния нижней панели для проекта. */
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

  /** Изменение масштаба из нижней панели проекта. */
  export function changeFooterZoom(direction: ZoomDirection) {
    changeZoom(direction);
  }

  /** Установка масштаба значением из панели масштаба. */
  export function setFooterZoom(value: number) {
    if (!Number.isFinite(value)) {
      return;
    }
    pluginZoomTaken = true;
    zoom = Math.max(minZoom, Math.min(maxZoom, Math.round(value)));
    reportState();
    zoomApply.request(zoom);
  }

  /** Открытие поиска по книге из строки книги. */
  export function openFooterSearch() {
    if (!searchOpen) {
      toggleSearch();
    }
  }

  /** Закрытие поиска по книге. */
  export function closeFooterSearch() {
    if (searchOpen) {
      toggleSearch();
    }
  }

  /** Изменение запроса поиска из панели доки. */
  export function setFooterSearchQuery(query: string) {
    changeSearch(query);
  }

  /** Изменение строгости поиска из панели. */
  export function setFooterSearchOptions(options: SearchOptions) {
    changeSearchOptions(options);
  }

  /**
   * Немедленный поиск запроса с заданной строгостью.
   *
   * Нужен поиску по всем книгам: запрос приходит уже набранным и с затишьем
   * набора, поэтому здесь он применяется сразу, без собственной задержки.
   */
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

  /** Переход к соседнему вхождению из панели доки. */
  export function stepFooterSearch(delta: 1 | -1) {
    stepSearch(delta);
  }

  /** Переход к соседней странице из нижней панели проекта. */
  export function stepFooterPage(delta: number) {
    stepPage(delta);
  }

  /** Переход к заданному номеру страницы из нижней панели проекта. */
  export function gotoFooterPage(page: number) {
    goToPage(page);
  }

  /** Переключение панели поиска из нижней панели проекта. */
  export function toggleFooterSearch() {
    toggleSearch();
  }
  /** Есть ли чем выполнять действия чтения (книга открыта и читается). */
  const readerReady = $derived(projectContent !== undefined);

  /** Прокрутка содержимого книги по действию клавиатуры.
   *
   * У плагина формата прокруткой владеет модуль рисования — ему уходит команда
   * по протоколу. У текучей книги прокручивается документ главы; делается
   * это здесь, а не обработчиком клавиши, чтобы навигация по книге была одной
   * точкой и не расходилась между форматами.
   */
  function scrollScreen(direction: 1 | -1) {
    if (projectContent) {
      projectContent.sendCommand(direction > 0 ? 'reader.screen.next' : 'reader.screen.prev');
      return;
    }
  }

  /** Прокрутка содержимого книги к началу или концу. */
  function scrollEdge(edge: 'start' | 'end') {
    if (projectContent) {
      projectContent.sendCommand(edge === 'start' ? 'reader.book.start' : 'reader.book.end');
      return;
    }
  }

  /** Действия клавиатуры чтения книги.
   *
   * Регистрируются, пока открыта книга: без неё комбинации масштаба, поиска и
   * прокрутки не перехватываются. Панель поиска и масштаб — те же команды, что и
   * у кнопок нижней панели, поэтому клавиша и кнопка не расходятся.
   */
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
    // Действия чтения доступны, только пока видна сама книга: вкладки остаются
    // смонтированными, и без этой проверки скрытая книга перехватывала бы
    // PageDown и Ctrl+F на других разделах.
    if (!visible) {
      return;
    }
    return hotkeys.register('reader', READER_HOTKEYS);
  });

  /**
   * Публикация снимка нижней панели активной вкладки.
   *
   * Снимок отправляется при каждом изменении его полей: проект рисует
   * единую нижнюю панель из снимка активной вкладки. Скрытые вкладки тоже
   * публикуют свои снимки, но проект их игнорирует, пока вкладка не
   * станет активной.
   */
  $effect(() => {
    const snapshot = footerSnapshot();
    // Колбэк читается вне отслеживания: иначе обновление родителя (новый
    // инлайн-колбэк) снова запускало бы эффект и цикл обновлений.
    untrack(() => onFooter?.(snapshot));
  });

  /** Публикация снимка свойств файла.
   *
   * Снимок отправляется при каждом изменении его полей: панель свойств в
   * проекте показывает данные активной вкладки. Скрытые вкладки тоже
   * публикуют свои снимки, но проект их игнорирует.
   */
  $effect(() => {
    const value = properties;
    // Выбор показа пометок — часть снимка: его хранит читалка, а панель
    // свойств только показывает. Панель пересоздаётся при смене вкладки и
    // закрытии, поэтому собственный набор в ней терялся бы.
    const shown = shownAnnotations;
    untrack(() => onProperties?.({ ...value, shownAnnotations: shown }));
  });

  /** Переход к главе текучей книги: прокрутка документа книги к разделу. */
  export function goToChapter(chapter: FileChapter) {
    // Переход к главе — команда плагину формата: содержимым владеет он.
    projectContent?.gotoChapter(chapter.index);
  }

  /** Переход к странице из панели свойств. */
  export function goToFilePage(page: number) {
    goToPage(page);
  }

  /** Переход к закладке файла: страница известна, заголовок — нет. */
  export function goToBookmark(bookmark: FileBookmark) {
    if (bookmark.page !== null) {
      goToPage(bookmark.page);
    }
  }

  /** Заказ миниатюр страниц у модуля рисования. */
  export function requestThumbs(pages: number[], width: number) {
    projectContent?.requestThumbs(pages, width);
  }

  /** Запуск анализа встроенных пометок файла. */
  export function analyzeAnnotations() {
    if (!project) {
      return;
    }
    properties = { ...properties, annotationsDone: false, annotationsError: '' };
    projectContent?.analyzeAnnotations();
  }

  /** Остановка анализа встроенных пометок файла. */
  export function stopAnnotations() {
    projectContent?.stopAnnotations();
  }

  /** Показ или снятие показа встроенной пометки на странице.
   *
   * Пометка файла не добавляется в заметки: она принадлежит документу, поэтому
   * показывается только подсветкой по запросу из панели свойств. Выбор живёт
   * здесь, а не в панели: панель пересоздаётся при смене вкладки и закрытии, и
   * её собственный набор терялся бы вместе с ней — показ «сбрасывался» без
   * действия пользователя.
   */
  export function toggleAnnotation(annotation: FileAnnotation, shown: boolean) {
    shownAnnotations = shown
      ? [...shownAnnotations.filter((id) => id !== annotation.id), annotation.id]
      : shownAnnotations.filter((id) => id !== annotation.id);
  }

  /** Показ только одной встроенной пометки: остальные снимаются.
   *
   * Щелчок по полосе пометки на странице ведёт в список к этой записи. Если
   * показ был включён целиком, в списке не понять, к какой из пометок вёл
   * щелчок: остаётся только выбранная, и её строку видно сразу.
   */
  export function showOnlyAnnotation(annotation: FileAnnotation) {
    shownAnnotations = [annotation.id];
  }

  /** Перегенерация превью страниц.
   *
   * Кэш превью на диске и в памяти оболочки удаляется: в нём могут лежать
   * картинки, снятые по прежним правилам (например, до исправления
   * разрешения). Плагин рисует их заново, панель заказывает их снова.
   */
  export async function regenerateThumbs() {
    // Смена номера перегенерации заставляет панель забыть прежние заказы:
    // иначе она считала бы страницы уже заказанными и не просила бы их снова.
    properties = { ...properties, thumbs: {}, thumbsEpoch: properties.thumbsEpoch + 1 };
    await forgetThumbsCache(path);
    projectContent?.resetThumbs();
  }

  /** Приём порции найденных пометок файла. */
  function handleFileAnnotations(batch: FileAnnotationBatch) {
    properties = {
      ...properties,
      annotations: mergeFileAnnotations(properties.annotations, batch),
      annotationsDone: batch.done,
      annotationsError: batch.error,
      annotationsProcessed: batch.processed,
      annotationsTotal: batch.total,
    };
    // Разбор пометок дорогой: результат сохраняется целиком, чтобы следующее
    // открытие вкладки показало пометки сразу.
    if (batch.done) {
      void saveCachedProperties(path, {
        annotations: { annotations: properties.annotations },
      });
    }
  }

  /** Очередь миниатюр для записи в кэш и незавершённая запись. */
  let thumbQueue: ProjectThumbnail[] = [];
  let thumbSaveTimer: ReturnType<typeof setTimeout> | null = null;

  /** Сохранение накопленных миниатюр одной записью.
   *
   * Миниатюры приходят по одной (панель наполняется сразу), но писать на диск
   * на каждую — сотни IPC-вызовов и перезапись описания книги на каждую
   * страницу. Поэтому миниатюры копятся и уходят одной порцией после короткой
   * паузы.
   */
  function flushThumbQueue() {
    thumbSaveTimer = null;
    const batch = thumbQueue;
    thumbQueue = [];
    if (batch.length === 0) {
      return;
    }
    void saveCachedProperties(path, { thumbs: batch });
  }

  /** Приём миниатюр страниц: картинки кладутся в снимок по номеру страницы. */
  function handleThumbs(thumbnails: ProjectThumbnail[]) {
    if (thumbnails.length === 0) {
      return;
    }
    const thumbs = { ...properties.thumbs };
    for (const thumbnail of thumbnails) {
      thumbs[thumbnail.page] = thumbnail.dataUrl;
    }
    properties = { ...properties, thumbs };
    // Миниатюры рисуются дорого и не меняются до изменения файла: они
    // сохраняются порциями, чтобы следующее открытие показало их сразу.
    thumbQueue.push(...thumbnails);
    if (thumbSaveTimer === null) {
      thumbSaveTimer = setTimeout(flushThumbQueue, 600);
    }
  }

  /** Переход к месту заметки в тексте книги.
   *
   * Используется панелью заметок: чтение возвращается к выделению заметки.
   */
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
        class="flex h-full items-center justify-center gap-2 text-[var(--muted-foreground)]"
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
          {palette}
          {visible}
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
            // Плагин сам выбирает удобный масштаб (например, подгонку по ширине
            // при открытии): приложение принимает его ОДИН раз, пока
            // пользователь не задал масштаб. Повторный приём возвращал шкалу на
            // шаг назад после каждого нажатия — масштаб менялся дважды.
            if (!pluginZoomTaken && typeof value.zoom === 'number' && value.zoom > 0) {
              pluginZoomTaken = true;
              if (value.zoom !== zoom) {
                zoom = value.zoom;
                // Плагин уже применил этот масштаб: повторно его не шлём.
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
          // Ошибка чтения книги — это недоступность файла, а не сбой
          // интерфейса: вкладка предлагает указать файл заново, как и при
          // нечитаемом формате, а не показывает техническую ошибку.
          onError={() => (unavailable = true)}
          onPress={() => onPress?.()}
          onSearch={handleProjectSearch}
          onHotkey={(actionId) => hotkeys.handleViewerAction(actionId)}
          onBookmarks={(bookmarks) => {
            // Закладки из ответа плагина важнее кэша: файл мог измениться, и
            // плагин прочитал его заново.
            properties = {
              ...properties,
              bookmarks,
              pageCount: projectPageCount ?? properties.pageCount,
            };
            // Оглавление файла не меняется до изменения файла: сохраняется
            // вместе с числом страниц, чтобы показываться сразу.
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
              // Плагин забывает маркер открытой сноски: иначе повторный клик
              // по нему закрывал бы меню вместо открытия.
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
          <!--
            Меню создания заметки — одна палитра, без каркаса и без кнопки
            отмены: заметка создаётся цветом, а отказ — клик мимо меню.
            Тень — общая для меню приложения.
          -->
          <div
            class="absolute z-[var(--layer-popup)] flex items-center"
            data-testid="quote-menu"
            style={quoteMenuStyle()}
          >
            <NoteColorMenu
              labelPrefix={t('app.reader.note.createPrefix')}
              onpick={confirmProjectQuote}
              class="shadow-overlay"
            />
          </div>
        {/if}
        {#if pendingTextAnchor}
          <NoteTextEditor
            initialColor={tool.color}
            point={pendingTextPoint}
            onConfirm={commitTextCard}
            onCancel={cancelTextCard}
          />
        {/if}
        {#if editingTextNote}
          <NoteTextEditor
            initialText={editingTextNote.text}
            initialColor={editingTextNote.color}
            point={editingTextNote.point}
            onConfirm={commitEditNoteText}
            onCancel={cancelEditNoteText}
          />
        {/if}
      </div>
    {/if}
  </div>
</div>
