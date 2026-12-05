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
  } from '@context/ui';
  import BookPage from './BookPage.svelte';
  import LibraryRail from './LibraryRail.svelte';
  import {
    loadLibraryHistory,
    type LibraryHistoryEntry,
  } from './library-history';
  import {
    addBookToCollection,
    listCollections,
    removeBookFromCollection,
    type Collection,
  } from './collections';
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
  import { NARROW_MAX_WIDTH } from '../../shared/breakpoints';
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
    /** Активная библиотека, загруженная до первого рендера. */
    initialActiveLibrary: ActiveLibrary | null;
    /** Показывается ли область библиотеки (форматы читалки нужны только тогда). */
    visible?: boolean;
    /** Имя проекта, в которое попадёт книга; null — проект ещё не выбран. */
    targetProjectName?: string | null;
    /** Открытие книги вкладкой проекта. */
    onOpenInProject: (book: { path: string; title: string; format: string }) => void;
    /** Открыта ли книга внутри библиотеки: шапка показывает и её название. */
    onBookChange?: (title: string | null) => void;
    /**
     * Проект, в который добавляются книги из каталога; `null` — добавления нет.
     *
     * Пока цель задана, над списком стоит полоса с именем проекта и возвратом,
     * а у книги — быстрое добавление: книги выбираются подряд, не выходя из
     * каталога.
     */
    addTargetName?: string | null;
    /** Сколько книг добавлено в проект за этот заход. */
    addedCount?: number;
    /** Возврат в проект, куда добавляли книги. */
    onReturnToProject?: () => void;
    /** Книги подборки, показанной каталогом; `null` — показывается всё. */
    collectionBooks?: string[] | null;
    /** Название открытой подборки для полосы над списком. */
    collectionName?: string | null;
    /** Выход из подборки к полному каталогу. */
    onExitCollection?: () => void;
  }

  let {
    initialActiveLibrary,
    visible = true,
    targetProjectName = null,
    onOpenInProject,
    onBookChange,
    addTargetName = null,
    addedCount = 0,
    onReturnToProject,
    collectionBooks = null,
    collectionName = null,
    onExitCollection,
  }: Props = $props();

  /** Идёт ли добавление книги в проект из каталога. */
  const addingToProject = $derived(addTargetName !== null);

  /** Наборы заметок всех книг: нужны подпись о заметках на странице книги. */
  let noteSets: NoteSet[] = $state([]);

  /** Загружались ли наборы заметок хотя бы раз. */
  let noteSetsLoaded = $state(false);

  /** Заметки открытой книги: число заметок во всех её наборах.
   *
   * Наборы принадлежат книге, поэтому у двух вкладок одной книги число одно.
   */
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

  /** Загрузка наборов заметок для подписи на странице книги. */
  async function loadNoteSets() {
    if (noteSetsLoaded) {
      return;
    }
    try {
      noteSets = await listAllSets();
      noteSetsLoaded = true;
    } catch {
      // Заметки недоступны — страница книги работает без подписи.
    }
  }

  /** Подборки книг: все и те, что относятся к открытой книге. */
  let collections: Collection[] = $state([]);

  /** Загружаются ли подборки. */
  let collectionsLoading = $state(false);

  /** Подборки, в которые входит открытая книга. */
  const bookCollections = $derived.by(() => {
    const path = openedBook ? bookPath(openedBook) : '';
    if (!path) {
      return [];
    }
    return collections
      .filter((collection) => collection.books.includes(path))
      .map((collection) => ({ id: collection.id, name: collection.name }));
  });

  /** Подборки, куда книгу можно добавить: все остальные. */
  const bookCollectionsAvailable = $derived.by(() => {
    const path = openedBook ? bookPath(openedBook) : '';
    if (!path) {
      return [];
    }
    return collections
      .filter((collection) => !collection.books.includes(path))
      .map((collection) => ({ id: collection.id, name: collection.name }));
  });

  /** Загрузка подборок: их читают при показе страницы книги. */
  async function loadCollections() {
    collectionsLoading = true;
    try {
      collections = await listCollections();
    } catch {
      // Подборки недоступны — страница книги работает без них.
      collections = [];
    } finally {
      collectionsLoading = false;
    }
  }

  /** Добавление открытой книги в подборку. */
  async function addOpenBookToCollection(collectionId: string) {
    if (!openedBook) {
      return;
    }
    await addBookToCollection(collectionId, bookPath(openedBook));
    await loadCollections();
  }

  /** Удаление открытой книги из подборки. */
  async function removeOpenBookFromCollection(collectionId: string) {
    if (!openedBook) {
      return;
    }
    await removeBookFromCollection(collectionId, bookPath(openedBook));
    await loadCollections();
  }

  /** Панель библиотек: открыта ли она на узком окне. */
  let railOpen = $state(false);

  /** Узкая компоновка: панель библиотек накладная. */
  let narrowWindow = $state(false);

  /** Записи истории открытых библиотек для панели. */
  let railEntries: LibraryHistoryEntry[] = $state([]);

  /** Загружается ли история для панели. */
  let railLoading = $state(false);

  /** Путь библиотеки, свойства которой открыты в панели; `null` — список. */
  let detailsPath: string | null = $state(null);

  /** Показывать ли панель: на широком окне всегда, на узком — по кнопке. */
  const showRail = $derived(railOpen || !narrowWindow);

  /** Путь библиотеки, которую сейчас открывает панель (`null` — нет такой). */
  let railOpening = $state<string | null>(null);

  /** Открыта ли библиотека (есть активный корень). */
  let librarySelected = $state(untrack(() => initialActiveLibrary?.path != null));

  /** Идёт ли загрузка каталога, начатая выбором библиотеки в панели.
   *
   * Колонка каталога показывает прогресс на месте книг: пустой каталог без
   * пояснения читался бы как «книг нет», хотя библиотека ещё индексируется.
   */
  const railOpeningCatalog = $derived(railOpening !== null && !librarySelected);

  /** Книги библиотеки с обложками. */
  let books: BookWithCover[] = $state([]);

  /** Пользовательские правки и теги книг по абсолютному пути. */
  let properties: BookPropertyMap = $state({});

  /** Известные обложки книг: идентификатор → data URI либо `null`.
   *
   * Обложки грузятся только для видимых книг; `null` — обложки нет, чтобы
   * повторно не запрашивать её при каждом показе страницы.
   */
  let coverUris = $state<Record<string, string | null>>({});

  /** Идёт ли загрузка каталога. */
  let loading = $state(false);

  /** Ошибка загрузки каталога. */
  let error: string | null = $state(null);

  /** Строка поиска по названию и авторам. */
  let searchQuery = $state('');

  /** Книга, для которой открыта страница (или `null` — список). */
  let openedBook: BookWithCover | null = $state(null);

  /** Форматы, поддерживаемые встроенным чтением. */
  let supportedFormats: string[] = $state<string[]>([]);

  /** Запрошены ли форматы чтения; повторный запрос не выполняется. */
  let formatsLoaded = $state(false);

  /** Идёт ли загрузка форматов чтения: страница книги показывает заглушку, не ошибку. */
  let formatsLoading = $state(false);

  /** Корень активной библиотеки для сборки абсолютного пути книги. */
  let libraryRoot = $state('');

  /** Корень, для которого уже загружен каталог: повторный выбор не перечитывает. */
  let libraryRootUsed = $state('');

  /** Режим показа книг: плитка или список. */
  let viewMode = $state<'grid' | 'list'>('grid');

  /** Варианты переключателя режима показа книг. */
  const viewModeItems = $derived([
    { value: 'grid', label: t('app.library.mode.tiles'), icon: 'grid' as const },
    { value: 'list', label: t('app.library.mode.list'), icon: 'list' as const },
  ]);

  /** Поле сортировки списка книг. */
  let sortField = $state<SortField>('title');

  /** Направление сортировки. */
  let sortDirection = $state<SortDirection>('asc');

  /** Выбранные значения фасетов. */
  let filters = $state<BookFilters>(emptyFilters());

  /** Открыта ли панель фильтров. */
  let filtersOpen = $state(false);

  /** Свёрнутые разделы фильтров: свёрнутый раздел не занимает места в панели. */
  let collapsedFacets = $state<Record<string, boolean>>({});

  /** Элементы разделов фильтров: к нужному разделу панель прокручивается. */
  const facetElements: Record<string, HTMLElement | undefined> = {};

  /** Запоминание элемента раздела при его появлении в разметке. */
  function registerFacet(node: HTMLElement, id: FacetId) {
    facetElements[id] = node;
    return {
      destroy: () => {
        delete facetElements[id];
      },
    };
  }

  /** Раздел, к которому панель прокручивается после открытия (или null). */
  let pendingFacet: FacetId | null = $state(null);

  /** Прокручиваемый список разделов фильтров. */
  let filterSections: HTMLElement | null = $state(null);

  /** Раздел, к которому пришёл пользователь: подсвечивается короткое время. */
  let highlightedFacet: FacetId | null = $state(null);

  /** Таймер снятия подсветки раздела. */
  let highlightTimer: ReturnType<typeof setTimeout> | undefined;


  /** Номер показанной страницы списка (с единицы). */
  let page = $state(1);

  /** Элемент начала списка: после смены страницы список возвращается наверх. */
  let listTop: HTMLElement | null = $state(null);

  /** Варианты порядка книг для выпадающего списка. */
  const sortOptions = $derived(
    SORT_FIELDS.map((field) => ({ value: field.id, label: t(field.labelKey) })),
  );

  /** Имена авторов книги строкой. */
  function authorNames(book: Book): string {
    return book.authors.map((author) => author.name).join(', ');
  }

  /** Каталог с наложенными правками: правка перекрывает источник. */
  const mergedBooks = $derived(applyBookProperties(books, properties, bookPath));

  /** Каталог, ограниченный подборкой: пути книг задаёт подборка.
   *
   * Фильтр подборки применяется раньше фасетов, поэтому счётчики фасетов в
   * подборке считаются по её книгам, а не по всей библиотеке.
   */
  const scopedBooks = $derived.by(() => {
    if (!collectionBooks) {
      return mergedBooks;
    }
    // Подборка хранит абсолютные пути, а каталог — относительные: сверяем через
    // тот же корень, из которого строится путь книги.
    const allowed = new Set(collectionBooks);
    return mergedBooks.filter((book) => allowed.has(bookPath(book)));
  });

  /** Значения фасетов фильтра по всему каталогу. */
  const facets = $derived(bookFacets(scopedBooks, currentLocale()));

  /** Число активных фасетов для счётчика на кнопке фильтров. */
  const filterCount = $derived(activeFilterCount(filters));

  /** Книги с учётом фильтров и выбранного порядка. */
  const viewBooks = $derived(sortBooks(filterBooks(scopedBooks, filters), sortField, sortDirection, currentLocale()));

  /** Число страниц списка (не меньше одной). */
  const totalPages = $derived(Math.max(1, Math.ceil(viewBooks.length / LIBRARY_PAGE_SIZE)));

  /** Номер страницы в границах списка: фильтр может сократить число страниц. */
  const currentPage = $derived(Math.min(page, totalPages));

  /** Книги текущей страницы. */
  const pageBooks = $derived(
    viewBooks.slice((currentPage - 1) * LIBRARY_PAGE_SIZE, currentPage * LIBRARY_PAGE_SIZE),
  );

  /** Книги страницы с уже известными обложками. */
  const pageBooksWithCovers = $derived(
    pageBooks.map((book) =>
      coverUris[book.id] ? { ...book, coverUri: coverUris[book.id] as string } : book,
    ),
  );

  /** Номера страниц для перехода: окно из трёх страниц вокруг текущей. */
  const pageItems = $derived.by((): number[] => {
    const windowSize = 3;
    let start = Math.max(1, currentPage - 1);
    const end = Math.min(totalPages, start + windowSize - 1);
    start = Math.max(1, end - windowSize + 1);
    return Array.from({ length: end - start + 1 }, (_, index) => start + index);
  });

  /** Переход на страницу списка с возвратом прокрутки к началу списка. */
  function goToPage(next: number) {
    const target = Math.min(Math.max(1, next), totalPages);
    if (target === currentPage) {
      return;
    }
    page = target;
    // Прокрутка возвращается к началу: иначе следующая страница открывается
    // с середины, где стоял пользователь.
    listTop?.scrollIntoView?.({ block: 'start' });
  }

  /** Смена поля сортировки: направление по умолчанию задаёт само поле. */
  function chooseSort(field: SortField) {
    sortField = field;
    sortDirection = sortFieldInfo(field).defaultDirection;
    page = 1;
  }

  /** Переключение значения фасета: список начинается с начала. */
  function onFacetToggle(id: FacetId, value: string) {
    filters = toggleFacet(filters, id, value);
    page = 1;
  }

  /** Фильтр «только без обложки». */
  function chooseWithoutCover(value: boolean) {
    filters = withWithoutCover(filters, value);
    page = 1;
  }

  /** Сброс всех фильтров. */
  function resetFilters() {
    filters = emptyFilters();
    page = 1;
  }

  /** Чтение правок свойств книг. */
  async function refreshProperties() {
    try {
      properties = await loadBookProperties();
    } catch {
      // Без правок список показывает то, что дал источник.
      properties = {};
    }
  }

  /** Сохранение правки открытой книги: список и карточка обновляются сразу. */
  async function saveProperties(entry: BookPropertyEntry) {
    if (!openedBook) {
      return;
    }
    const path = bookPath(openedBook);
    properties = await saveBookProperties(path, entry);
    // Карточка собирается заново из книги источника: снятая правка возвращает
    // значения файла, а не оставляет прежние.
    const source = books.find((book) => book.id === openedBook?.id) ?? openedBook;
    openedBook = applyBookProperties([source], properties, bookPath)[0];
  }

  /** Переход к списку книг с фильтром по свойству открытой книги. */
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
    // Переход с карточки книги ведёт в уже отфильтрованный список: панель
    // фильтров открывается сама, а раздел с выбранным значением разворачивается
    // и подводится в видимую часть. Без этого пользователь видит другой список
    // и не понимает, почему книг стало меньше.
    collapsedFacets = { ...collapsedFacets, [facet]: false };
    pendingFacet = facet;
    filtersOpen = true;
    highlightFacet(facet);
  }

  /**
   * Подсветка раздела, к которому пришёл пользователь.
   *
   * Прокрутка не всегда возможна: при коротком списке панель уже показывает
   * раздел целиком, и тогда переход ничем не отмечен. Подсветка отмечает
   * выбранный раздел в любом случае — пользователь видит, что фильтр применён
   * именно здесь.
   */
  function highlightFacet(id: FacetId) {
    highlightedFacet = id;
    clearTimeout(highlightTimer);
    highlightTimer = setTimeout(() => (highlightedFacet = null), 2000);
  }

  /** Переключение свёрнутости раздела фильтров. */
  function toggleFacetSection(id: FacetId) {
    collapsedFacets = { ...collapsedFacets, [id]: !collapsedFacets[id] };
  }

  /** Прокрутка панели к разделу, к которому пришёл пользователь.
   *
   * Выполняется после раскрытия панели: до неё раздела ещё нет в разметке.
   * Прокрутка ставит раздел в начало видимой части — тогда выбранное значение
   * и подпись раздела оказываются на виду.
   */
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
      // Раздел уже виден, поэтому `scrollIntoView` ничего бы не сделал: список
      // прокручивается вручную, чтобы раздел встал в начало видимой части.
      // В тестовом окружении раскладки нет — прокрутка пропускается.
      const top = section.getBoundingClientRect().top - container.getBoundingClientRect().top;
      if (typeof container.scrollTo === 'function') {
        container.scrollTo({ top: container.scrollTop + top, behavior: 'auto' });
      }
    });
  });

  /** Возврат открытой книги к значениям файла. */
  async function resetProperties() {
    await saveProperties({});
  }

  /** Выбор режима показа. */
  function chooseViewMode(mode: 'grid' | 'list') {
    viewMode = mode;
    rememberViewMode(mode);
  }

  /** Запоминание режима показа в браузере. */
  function rememberViewMode(mode: 'grid' | 'list') {
    try {
      localStorage.setItem('library-view-mode', mode);
    } catch {
      /* Хранилище недоступно — режим остаётся в состоянии страницы. */
    }
  }

  /** Задержка перед серверным поиском, чтобы не слать вызов на каждый символ. */
  const SEARCH_DEBOUNCE_MS = 300;

  /** Таймер отложенного поиска. */
  let searchTimer: ReturnType<typeof setTimeout> | undefined;

  /** Отложенный поиск при вводе, отменяющий предыдущий таймер. */
  function onSearchInput() {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      void load();
    }, SEARCH_DEBOUNCE_MS);
  }

  /** Загрузка каталога активной библиотеки.
   *
   * Без активной библиотеки каталог пуст, но панель библиотек остаётся: из неё
   * выбирают или добавляют библиотеку.
   */
  async function load() {
    if (!librarySelected) {
      loading = false;
      books = [];
      return;
    }
    loading = true;
    error = null;
    // Новый набор книг открывается с первой страницы.
    page = 1;
    try {
      const list = await listBooks(searchQuery);
      books = list;
    } catch (e) {
      error = String(e);
    } finally {
      loading = false;
    }
  }

  /** Загрузка обложек видимых книг одним вызовом источника. */
  async function loadPageCovers(ids: string[]) {
    try {
      const covers = await loadCovers(ids);
      coverUris = { ...coverUris, ...covers };
    } catch {
      // Обложки не должны мешать списку: он показывается без них.
    }
  }

  /** Загрузка форматов, поддерживаемых чтением.
   *
   * Форматы требуют плагинов чтения, которые не нужны первому кадру, поэтому
   * запрос выполняется при показе области библиотеки или открытии книги, а
   * не при запуске приложения. Повторный вызов использует уже полученный
   * результат и не загружает плагины чтения дважды.
   */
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

  /** Открытие библиотеки снаружи: обновление корня и перезагрузка каталога.
   *
   * Корень берётся из события, а не только из разового чтения при монтировании:
   * библиотека может быть открыта уже после первого кадра, и без обновления
   * абсолютный путь книги собирался бы от пустого корня.
   */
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
    // Библиотеки нет: её выгрузили. Каталог не перечитывается, а раздел
    // возвращается к пустому состоянию — показывать книги выгруженной
    // библиотеки нельзя.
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
    // Та же библиотека уже загружена: не перечитываем каталог и обложки заново.
    // Библиотека перечитывается только при смене корня.
    if (librarySelected && nextRoot !== '' && nextRoot === libraryRootUsed && books.length > 0) {
      return;
    }
    libraryRootUsed = libraryRoot;
    librarySelected = true;
    // Другая библиотека — другие обложки: прежние по тем же идентификаторам
    // показывать нельзя.
    coverUris = {};
    searchQuery = '';
    clearTimeout(searchTimer);
    openedBook = null;
    void ensureFormats();
    await load();
  }

  /** Загрузка истории библиотек для панели. */
  async function loadRail() {
    railLoading = true;
    try {
      railEntries = await loadLibraryHistory();
    } catch {
      // История недоступна — панель показывает пустоту, а не ошибку
      // страницы: каталог продолжает работать.
      railEntries = [];
    } finally {
      railLoading = false;
    }
  }

  /** Показ и скрытие панели библиотек на узком окне.
   *
   * Открытие перечитывает историю: библиотеку могли добавить или убрать,
   * пока каталог был открыт.
   */
  function toggleRail() {
    railOpen = !railOpen;
    if (railOpen) {
      // Панель библиотек и фильтры стоят слева: два списка рядом отнимали
      // бы у книг половину ширины.
      filtersOpen = false;
      void loadRail();
    }
  }

  /** Открытие библиотеки из панели: тот же путь, что у раздела библиотек. */
  async function openFromRail(path: string) {
    if (path === libraryRootUsed) {
      railOpen = false;
      return;
    }
    railOpening = path;
    // Свойства прежней библиотеки закрываются: панель показывает список.
    detailsPath = null;
    try {
      const response = (await invokeCommand('select_source_library', {
        path,
        storageRoot: appConfig.state_dir,
      })) as { provider?: string; provider_name?: string } | null;
      railOpen = false;
      // Открытие библиотеки приходит событием; если событие уже прошло, корень
      // и каталог обновляются здесь же по ответу ядра.
      if (libraryRootUsed !== path) {
        await onCatalogChanged({
          path,
          provider: String(response?.provider ?? ''),
          provider_name: String(response?.provider_name ?? ''),
        });
      }
      await loadRail();
    } catch (cause) {
      error = String(cause);
    } finally {
      railOpening = null;
    }
  }

  /** Выбор новой папки из панели: добавление библиотеки без ухода в раздел. */
  async function openRailAdd() {
    try {
      const selected = await openDialog({ directory: true, multiple: false });
      if (typeof selected === 'string') {
        await openFromRail(selected);
      }
    } catch (cause) {
      error = String(cause);
    }
  }

  /** Открытие страницы книги по клику на карточку. */
  function openBook(book: BookWithCover) {
    void ensureFormats();
    // Подборки читаются при открытии книги, а не на бутстрапе: они нужны
    // только этой странице.
    if (collections.length === 0 && !collectionsLoading) {
      void loadCollections();
    }
    void loadNoteSets();
    openedBook = book;
  }

  /** Возврат к списку книг с сохранённым поиском. */
  export function closeBook() {
    openedBook = null;
  }

  /** Сброс открытой книги при уходе из раздела библиотеки. */
  export function resetBook() {
    openedBook = null;
  }

  /** Показ свойств активной библиотеки в панели списка. */
  export function showDetails() {
    const path = libraryRootUsed || libraryRoot;
    if (!path) {
      return;
    }
    openedBook = null;
    detailsPath = path;
    // На узком окне панель накладная: свойства показываются сразу.
    railOpen = true;
  }

  /** Сообщение наружу об открытой книге: шапка называется ею. */
  $effect(() => {
    onBookChange?.(openedBook ? openedBook.title : null);
  });

  /** Форматы файлов-содержимого книги: формат и поддерживается ли чтением. */
  function bookFormats(book: Book): BookFormatInfo[] {
    return book.files
      .filter((file) => file.kind === 'book')
      .map((file) => {
        const format = file.format.toLowerCase();
        return { format, readable: supportedFormats.includes(format) };
      });
  }

  /** Формат файла содержимого книги, который откроется чтением (или первый). */
  function bookFormat(book: Book): string {
    const formats = bookFormats(book);
    return (formats.find((entry) => entry.readable) ?? formats[0])?.format ?? '';
  }

  /** Поддерживает ли книгу чтение хотя бы в одном формате. */
  function canRead(book: Book): boolean {
    return bookFormats(book).some((entry) => entry.readable);
  }

  /** Файл содержимого книги заданного формата (или читаемого по умолчанию).
   *
   * Если формат задан явно, файл другого формата не подставляется: иначе выбор
   * FB2 открывал бы PDF, когда совпадения нет.
   */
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

  /** Абсолютный путь файла содержимого книги (вложение вкладки). */
  function bookPath(book: Book, format?: string): string {
    return absoluteBookPath(libraryRoot, bookFile(book, format)?.path ?? '');
  }

  /** Открытие книги вкладкой проекта. */
  function startReading(book: BookWithCover, format?: string) {
    onOpenInProject({
      path: bookPath(book, format),
      title: book.title,
      format: format || bookFormat(book),
    });
  }

  /** Ошибка открытия файла книги. */
  let openError: string | null = $state(null);

  /** Формат файла, открываемого сейчас (или null). */
  let openingFormat: string | null = $state(null);

  /** Открытие файла заданного формата книги. */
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
    // Узкое окно: панель библиотек накладная и открывается кнопкой.
    const narrowQuery = window.matchMedia(NARROW_MAX_WIDTH);
    narrowWindow = narrowQuery.matches;
    railOpen = !narrowQuery.matches;
    const onNarrowChange = (event: MediaQueryListEvent) => {
      narrowWindow = event.matches;
      if (event.matches) {
        railOpen = false;
      }
    };
    narrowQuery.addEventListener('change', onNarrowChange);
    try {
      const stored = localStorage.getItem('library-view-mode');
      if (stored === 'grid' || stored === 'list') {
        viewMode = stored;
      }
    } catch {
      /* Хранилище недоступно — режим по умолчанию остаётся. */
    }
    let unlisten: (() => void) | undefined;
    void (async () => {
      unlisten = await listenEvent('source-catalog-changed', (value) => {
        void onCatalogChanged(value);
      });
      // Корень берётся при монтировании: библиотека могла быть открыта в
      // панели, и без корня каталог не собрал бы пути книг.
      try {
        libraryRoot = await activeLibraryPath();
      } catch {
        libraryRoot = '';
      }
      // Библиотека уже загружена — панель показывает её активной; каталог
      // читается, только если она есть.
      if (libraryRoot) {
        librarySelected = true;
        libraryRootUsed = libraryRoot;
        railOpening = null;
        void ensureFormats();
        await load();
      }
    })();
    // Панель библиотек нужна сразу: без неё каталог без активной библиотеки
    // не даёт ни выбрать, ни добавить её.
    void loadRail();
    void refreshProperties();
    return () => {
      clearTimeout(searchTimer);
      narrowQuery.removeEventListener('change', onNarrowChange);
      unlisten?.();
    };
  });

  // Обложки запрашиваются только для видимых книг: base64 на весь каталог —
  // мегабайты, и список ждал бы их вместо первой отрисовки.
  $effect(() => {
    const missing = pageBooks
      .filter((book) => book.hasCover !== false && coverUris[book.id] === undefined)
      .map((book) => book.id);
    if (missing.length > 0) {
      void loadPageCovers(missing);
    }
  });

  // Форматы запрашиваются, когда область библиотеки становится видимой:
  // при старте страница скрыта за проектом и плагины чтения не нужны.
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
    userEntry={properties[bookPath(openedBook)] ?? {}}
    onOpenFolder={() => void openBookFolder(bookPath(openedBook as BookWithCover))}
    onSaveProperties={(entry) => void saveProperties(entry)}
    onResetProperties={() => void resetProperties()}
    onFilterBy={filterBy}
    onAdd={(format) => startReading(openedBook as BookWithCover, format)}
    onOpen={(format) => openFormatFile(openedBook as BookWithCover, format)}
    noteCount={openBookNotes.count}
    noteSetCount={openBookNotes.sets}
    collections={bookCollections}
    availableCollections={bookCollectionsAvailable}
    onAddToCollection={(id) => void addOpenBookToCollection(id)}
    onRemoveFromCollection={(id) => void removeOpenBookFromCollection(id)}
  />
{:else}
  <!--
    Панель библиотек стоит колонкой на всю высоту раздела: верхняя полоса с
    названием библиотеки принадлежит оболочке и остаётся над обеими колонками,
    а содержимое каталога — полоса управления, список и постраничность —
    занимает место справа от панели.
  -->
  <div class="relative flex min-h-0 min-w-0 flex-1">
    {#if showRail}
      <LibraryRail
        bind:detailsPath
        entries={railEntries}
        activePath={libraryRootUsed || libraryRoot || null}
        openingPath={railOpening}
        loading={railLoading}
        overlay={narrowWindow}
        onClose={narrowWindow ? () => (railOpen = false) : undefined}
        onOpen={(path) => void openFromRail(path)}
        onAdd={() => void openRailAdd()}
        onChanged={() => void loadRail()}
        onReleased={() => void onCatalogChanged(null)}
      />
    {/if}

    <div class="flex min-h-0 min-w-0 flex-1 flex-col gap-4 pt-4 tablet:gap-5 tablet:pt-5">
    {#if librarySelected}
      <!--
        Полоса управления каталогом.

        На смартфоне — две полосы: сверху фильтры и поиск со счётчиком (счётчик
        вплотную к полю, он относится к поиску), снизу сортировка и переключатель
        вида. На планшете и десктопе всё в одну строку: выбор библиотеки,
        фильтры, поиск со счётчиком, затем сортировка и вид. От сортировки
        счётчик отделяет отступ — счётчик не слипается с выпадающим списком.

        Поля по вертикали сняты: промежутки до шапки и до списка задаёт общий шаг
        каркаса, иначе элементы прижимались к заголовку.
      -->
      {#if collectionName}
        <!--
          Каталог показывает книги подборки: видно, что это не вся библиотека,
          и есть выход к полному списку.
        -->
        <div
          class="flex flex-none flex-wrap items-center gap-x-3 gap-y-2 bg-[var(--surface-selected)] px-4 py-2 tablet:px-6"
          data-testid="library-collection-scope"
        >
          <Icon name="layers" class="h-4 w-4 shrink-0" />
          <span class="min-w-0 role-body">
            {t('app.library.collections.scope', { name: collectionName })}
          </span>
          <div class="grow"></div>
          <Button variant="panel" size="sm" testId="collection-scope-exit" onclick={() => onExitCollection?.()}>
            {t('app.library.collections.exit')}
          </Button>
        </div>
      {/if}
      {#if addingToProject}
        <!--
          Полоса добавления: видно, в какой проект идут книги, сколько уже
          добавлено, и есть возврат. Каталог при этом не закрывается — так
          выбирают несколько книг подряд.
        -->
        <div
          class="flex flex-none flex-wrap items-center gap-x-3 gap-y-2 bg-[var(--primary)] px-4 py-2 text-[var(--primary-foreground)] tablet:px-6"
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
            variant="panel"
            size="sm"
            class="text-[var(--primary-foreground)] hover:bg-[color-mix(in_oklab,var(--primary-foreground)_14%,transparent)]"
            testId="library-add-return"
            onclick={() => onReturnToProject?.()}
          >
            {t('app.library.addTo.return')}
          </Button>
        </div>
      {/if}
      <div
        class="flex flex-none flex-col gap-3 px-4 [--control-surface:var(--strip-control-surface)] tablet:flex-row tablet:flex-wrap tablet:items-center tablet:gap-2 tablet:px-6 large-tablet:flex-nowrap"
        data-testid="library-controls"
      >
        <div class="flex min-w-0 items-center gap-2 tablet:min-w-0 tablet:flex-1">
          <!--
            Список библиотек на узком окне — накладная панель: на широком она
            стоит постоянной колонкой слева, и кнопки у неё нет.
          -->
          {#if !showRail || narrowWindow}
            <Button
              variant={railOpen ? 'primary' : 'secondary'}
              title={t('app.library.switcher.title')}
              ariaLabel={t('app.library.switcher.title')}
              ariaPressed={railOpen}
              testId="library-switcher-open"
              onclick={toggleRail}
            >
              <Icon name="library" />
            </Button>
          {/if}
          <Button
            variant={filtersOpen ? 'primary' : 'secondary'}
            testId="library-filters-open"
            title={t('app.library.filters.open')}
            ariaLabel={t('app.library.filters.open')}
            ariaPressed={filtersOpen}
            onclick={() => {
              filtersOpen = !filtersOpen;
              if (filtersOpen) {
                railOpen = false;
              }
            }}
          >
            <Icon name="layers" />
            <span class="max-tablet:hidden">{t('app.library.filters.open')}</span>
            {#if filterCount > 0}
              <span
                class="role-caption text-[var(--muted-foreground)]"
                data-testid="library-filters-count">{filterCount}</span>
            {/if}
          </Button>

          <!--
            Строка состояния каталога: сколько книг в библиотеке и сколько уже
            добавлено в проект. Второе число есть только в режиме добавления.
          -->
          <span class="hidden shrink-0 role-caption text-[var(--muted-foreground)] large-tablet:inline" data-testid="library-status">
            {t('app.library.booksCount', { count: scopedBooks.length })}
            {#if addingToProject && addedCount > 0}
              <span aria-hidden="true"> · </span>
              {t('app.library.addedCount', { count: addedCount })}
            {/if}
          </span>

          <div class="flex min-w-0 flex-1 items-center gap-2">
            <SearchField
              bind:value={searchQuery}
              placeholder={t('app.search.books.placeholder')}
              ariaLabel={t('app.search.books.placeholder')}
              shown={viewBooks.length}
              total={scopedBooks.length}
              counterTestId="library-counter"
              clearable
              class="min-w-0 flex-1 tablet:max-w-[24rem]"
              oninput={onSearchInput}
            />
          </div>
        </div>

        <!-- Растягивающийся разделитель: держит явный зазор между счётчиком
             поиска и группой сортировки на планшете и десктопе. -->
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
      <ScrollArea testId="library-page" class="px-4 tablet:px-6">
        <div bind:this={listTop} aria-hidden="true"></div>
        {#if !librarySelected && narrowWindow}
          <!--
            Без библиотеки полосы управления нет, а на узком окне панель
            скрыта: кнопка в пустом состоянии открывает список библиотек.
          -->
          <div class="flex pb-3">
            <Button
              variant="secondary"
              title={t('app.library.switcher.title')}
              ariaLabel={t('app.library.switcher.title')}
              testId="library-switcher-open"
              onclick={toggleRail}
            >
              <Icon name="library" />
              {t('app.library.switcher.title')}
            </Button>
          </div>
        {/if}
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
          <!--
            Пустая подборка — не «фильтр ничего не нашёл»: у неё ещё нет книг,
            и подсказка ведёт туда, где их добавляют.
          -->
          <EmptyState
            icon="layers"
            title={collectionName
              ? t('app.library.collections.emptyBooks.title')
              : t('app.library.empty.filtered.title')}
            description={collectionName
              ? t('app.library.collections.emptyBooks.description')
              : t('app.library.empty.filtered.description')}
            testId={collectionName ? 'collection-empty' : 'library-filtered-empty'}
          />
        {:else if viewMode === 'grid'}
          <ul
            class="grid list-none gap-4 p-0 [grid-template-columns:repeat(auto-fill,minmax(8rem,1fr))] tablet:gap-6 tablet:[grid-template-columns:repeat(auto-fill,minmax(10rem,1fr))] desktop:[grid-template-columns:repeat(auto-fill,minmax(12rem,1fr))] large-desktop:[grid-template-columns:repeat(auto-fill,minmax(14rem,1fr))]"
            data-testid="library-grid"
          >
            {#each pageBooksWithCovers as book (book.id)}
              <!-- Карточка — колонка: обложка, подписи и кнопка добавления
                   стоят на одной высоте у всех книг, даже если название в
                   две строки. -->
              <li class="flex flex-col">
                <button
                  class="group flex w-full flex-1 cursor-pointer flex-col gap-2 rounded-[var(--radius)] p-2 text-left transition-colors [font-family:inherit] hover:bg-[var(--surface-hover)]"
                  type="button"
                  title={book.title}
                  onclick={() => openBook(book)}
                >
                  <!--
                    Обложка без метки формата: у книги бывает несколько
                    форматов, и подпись одним из них была бы ложной.
                  -->
                  <span class="relative block overflow-hidden rounded-[var(--radius)]">
                    <BookCover
                      src={book.coverUri ?? null}
                      imgClass="transition-transform duration-200 group-hover:scale-[1.02]"
                    />
                  </span>
                  <div class="min-w-0">
                    <h2 class="line-clamp-2 role-subtitle" title={book.title}>{book.title}</h2>
                    <p class="mt-1 truncate role-caption text-[var(--muted-foreground)]">
                      {authorNames(book)}
                    </p>
                  </div>
                </button>
                <!--
                  Добавление вкладкой прямо из сетки: в режиме добавления не
                  нужно открывать страницу книги ради одной кнопки.
                -->
                {#if addingToProject}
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
            class="m-0 flex list-none flex-col overflow-hidden rounded-[var(--radius)] bg-[var(--card)] p-0"
            data-testid="library-list"
          >
            {#each pageBooksWithCovers as book (book.id)}
              <li
                class="even:bg-[var(--surface-inset)]"
              >
                <button
                  class="flex w-full cursor-pointer items-center gap-3 p-2 text-left transition-colors [font-family:inherit] hover:bg-[var(--surface-hover)]"
                  type="button"
                  title={book.title}
                  onclick={() => openBook(book)}
                >
                  <span class="block h-[calc(var(--spacing)*18)] w-[calc(var(--spacing)*12)] shrink-0">
                    <BookCover src={book.coverUri ?? null} class="h-full w-[calc(var(--spacing)*12)] rounded-sm" />
                  </span>
                  <span class="min-w-0 flex-1">
                    <span class="block truncate role-title">{book.title}</span>
                    <span class="mt-0.5 block truncate role-caption text-[var(--muted-foreground)]">
                      {authorNames(book)}
                    </span>
                  </span>
                  <Icon name="chevron-right" class="h-4 w-4 shrink-0 text-[var(--muted-foreground)]" />
                </button>
                {#if addingToProject}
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

      {#if filtersOpen}
        <SidePanel
          title={t('app.library.filters.title')}
          testId="library-filters"
          side="right"
          class="w-full large-tablet:w-[19rem]"
          onClose={() => (filtersOpen = false)}
        >
          <div class="flex min-h-0 flex-1 flex-col">
            <div
              class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3 py-2"
              data-testid="library-filter-sections"
              bind:this={filterSections}
            >
              <!-- Обложка — обычный флажок: сворачивать нечего. -->
              <label
                class="flex cursor-pointer items-center gap-2 rounded-[var(--radius)] px-2 py-1.5 hover:bg-[var(--surface-hover)]"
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
                  <!--
                    Раздел фильтра сворачивается: длинный список авторов не
                    вытесняет остальные разделы. Выбранное число всегда видно на
                    заголовке, поэтому свёрнутый раздел не скрывает, что он
                    фильтрует список.
                  -->
                  <section
                    class="flex flex-col gap-1 rounded-[var(--radius)] transition-colors {highlightedFacet ===
 id
 ? 'bg-[var(--surface-selected)] '
 : ''}"
                    use:registerFacet={id}
                    data-testid="library-facet-section-{id}"
                  >
                    <button
                      type="button"
                      class="flex w-full cursor-pointer items-center gap-1.5 rounded-[var(--radius)] px-2 py-1 text-left transition-colors [font-family:inherit] hover:bg-[var(--surface-hover)] focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:outline-none"
                      aria-expanded={!collapsedFacets[id]}
                      aria-controls="library-facet-{id}"
                      data-testid="library-facet-toggle-{id}"
                      onclick={() => toggleFacetSection(id)}
                    >
                      <Icon
                        name={collapsedFacets[id] ? 'chevron-right' : 'chevron-down'}
                        class="h-3.5 w-3.5 shrink-0 text-[var(--muted-foreground)]"
                      />
                      <span class="min-w-0 flex-1 truncate role-caption text-[var(--muted-foreground)]">
                        {t(FACET_LABELS[id])}
                      </span>
                      {#if selected.length > 0}
                        <span
                          class="inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-[var(--primary)] px-1 text-[0.625rem] font-semibold text-[var(--primary-foreground)]"
                          title={t('app.library.filters.selected', { count: selected.length })}
                          data-testid="library-facet-count-{id}"
                        >
                          {selected.length}
                        </span>
                      {/if}
                    </button>
                    {#if !collapsedFacets[id]}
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

    </div>

    <!--
      Нижняя полоса раздела: выбор библиотеки и постраничность в одной строке.
      Кнопка «Библиотеки» слева всегда доступна из списка книг, иначе из книг
      активной библиотеки нельзя было бы выбрать другую. Постраничность — справа,
      окно из трёх страниц вокруг текущей и переходы к началу и концу: всех
      номеров нет даже на десктопе. Кнопки одинаковы на всех режимах, а на
      смартфоне (подступень `phone`, как `PHONE_MAX_WIDTH`) от окна остаётся одна текущая
      страница — иначе строка не помещается. Планшет и десктоп показывают три.
    -->
    {#if librarySelected}
      <!--
        Постраничность повторяет полосу управления: ни собственной заливки, ни
        высокой полосы. При меню слева нижняя плашка прежней структуры спорила с
        содержимым и обрезала его край; при одной странице её нет вовсе.
      -->
      {#if totalPages > 1}
        <nav
          class="flex flex-none items-center gap-2 px-4 pb-3 [--control-surface:var(--strip-control-surface)] tablet:px-6"
          aria-label={t('app.library.page.label')}
          data-testid="library-pagination"
        >
          <span
            class="ml-auto hidden truncate role-caption text-[var(--muted-foreground)] large-tablet:block"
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
