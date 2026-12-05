<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { Badge, Button, Icon, PageShell } from '@context/ui';
  import AppBar from './AppBar.svelte';
  import SectionNav from './SectionNav.svelte';
  import SideNav from './SideNav.svelte';
  import SettingsPage from '../features/settings/SettingsPage.svelte';
  import StorePage from '../features/store/StorePage.svelte';
  import LibraryPage from '../features/library/LibraryPage.svelte';
  import LibrariesPage from '../features/library/LibrariesPage.svelte';
  import CollectionsPage from '../features/library/CollectionsPage.svelte';
  import type { Collection } from '../features/library/collections';
  import NotesLibraryPage from '../features/notes-library/NotesLibraryPage.svelte';
  import UpdateDialog from '../features/update/UpdateDialog.svelte';
  import {
    applyCoreUpdate,
    checkCoreUpdate,
    quitForCoreUpdate,
    restartApplication,
    skipCoreUpdate,
    type AvailableCore,
    type UpdateBootstrap,
  } from '../features/update/update';
  import {
    listPluginUpdates,
    updatePluginFromStore,
    type PluginUpdate,
  } from '../features/store/plugin-store';
  import { bookTitleOf } from '../features/notes-library/notes-library';
  import ProjectArea from '../features/project/ProjectArea.svelte';
  import ProjectPickerDialog from '../features/project/ProjectPickerDialog.svelte';
  import {
    applyTabAppearance,
    closeTab,
    duplicateTab,
    moveTab,
    openBook,
    openOrActivateBook,
    replaceTabBook,
    updateTab,
    activateTab,
    activeTab,
    type BookRef,
    type TabAppearancePatch,
  } from '../features/project/project';
  import {
    currentProject,
    createProject,
    removeProject,
    renameProject,
    selectProject,
    serializeRegistry,
    updateCurrentProjectTabs,
    updateProjectTabs,
    rememberSetProject,
    applyProjectAppearance,
    setProjectLayout,
    type ProjectRegistry,
    type ProjectAppearancePatch,
  } from '../features/project/project-registry';
  import { logEvent } from '../shared/app-log';
  import type { ActiveLibrary } from '../features/lifecycle/bootstrap';
  import type { AppearanceBootstrap } from '../features/lifecycle/bootstrap';
  import type { SettingsBootstrap } from '../features/lifecycle/bootstrap';
  import type { StoreBootstrap } from '../features/lifecycle/bootstrap';
  import {
    allowedNoteTypes,
    bookKey,
    listAllSets,
    type Note,
    type NoteSet,
    type NoteType,
  } from '../features/notes/notes';
  import { createNotesController } from '../features/notes/notes-controller.svelte';
  import type { PropertiesTabId } from '../features/reader/file-properties';
  import { formatFromPath } from '../features/reader/reader';
  import { normalizeOpenTabsLimit, type ProjectLayout } from '../features/project/project';
  import { openTabsLimitFromSettingsEvent } from '../features/project/open-tabs-limit';
  import { invokeCommand, listenEvent, openDialog } from '../shared/app-bridge';
  import { hotkeys } from '../features/hotkeys';
  import { dismissTopLayer } from '../features/hotkeys/dismiss-layer';
  import { modeForWidth, NARROW_MAX_WIDTH } from '../shared/breakpoints';
  import { activeLibrary as fetchActiveLibrary } from '../shared/base-plugin';
  import { lastSegment } from '../shared/path';
  import {
    applyAppPalette,
    applyAppReaderFont,
    applyAppReaderTheme,
    applyAppThemeTracked,
    INTERFACE_SETTINGS_SECTION,
    paletteFromSettingsEvent,
    persistBootAppearance,
    READER_FONT_SETTING_KEY,
    READER_THEME_SETTING_KEY,
    readerFontFromSettingsEvent,
    readerThemeFromSettingsEvent,
    THEME_SETTING_KEY,
    themeFromSettingsEvent,
  } from '../features/appearance/theme';
  import {
    applyInterfaceMode,
    applyInterfaceScale,
    interfaceModeFromSettingsEvent,
    interfaceScaleFromSettingsEvent,
    type InterfaceMode,
  } from '../features/appearance/interface-mode';
  import { saveSettingsValues } from '../features/settings/settings';
  import { applyAppLocale, localeFromSettingsEvent } from '../features/appearance/locale';
  import { currentLocale, t } from '@context/i18n';
  import {
    DEFAULT_PALETTE,
    DEFAULT_READER_FONT,
    DEFAULT_READER_THEME,
    normalizePaletteId,
    normalizeReaderFontId,
    normalizeReaderThemeId,
    normalizeThemePreference,
    oppositeTheme,
    resolveTheme,
    type PaletteId,
    type ReaderFontId,
    type ReaderThemeId,
    type ResolvedTheme,
    type ThemePreference,
  } from '@context/ui';

  interface Props {
    /** Реестр проектов, загруженный до первого рендера. */
    initialRegistry: ProjectRegistry;
    /** Активная библиотека, загруженная до первого рендера. */
    initialLibrary: ActiveLibrary | null;
    /** Оформление, применённое до первого рендера. */
    initialAppearance: AppearanceBootstrap;
    /** Декларации настроек, загруженные до первого рендера. */
    initialSettings: SettingsBootstrap;
    /** Каталог плагинов и сторов, загруженный до первого рендера. */
    initialStore: StoreBootstrap;
    /** Лимит открытых вкладок проекта, загруженный до первого рендера. */
    initialOpenTabsLimit: number;
    /** Состояние обновлений, загруженное до первого рендера. */
    initialUpdate?: UpdateBootstrap;
  }

  let {
    initialRegistry,
    initialLibrary,
    initialAppearance,
    initialSettings,
    initialStore,
    initialOpenTabsLimit,
    initialUpdate = { status: null, error: '' },
  }: Props = $props();

  /** Страница раздела настроек. */
  type SettingsSection = 'general' | 'system';


  /** Открыт ли раздел настроек; состояние принадлежит оболочке. */
  let settingsOpen = $state(false);

  /** Выбранная страница раздела настроек. */
  let settingsSection = $state<SettingsSection>('general');

  /** Открыта ли страница «Библиотеки»; состояние принадлежит оболочке. */
  let librariesOpen = $state(false);

  /** Открыт ли список подборок внутри раздела библиотек. */
  let collectionsOpen = $state(false);

  /** Подборка, открытая в каталоге; `null` — показывается вся библиотека. */
  let openCollection: Collection | null = $state(null);

  /** Показан ли внутри раздела «Библиотека» вид выбора источников.
   *
   * Вид выбора источников показывается, когда библиотека ещё не открыта или
   * пользователь запросил его явно. После открытия библиотеки раздел сам
   * возвращается к списку книг.
   */
  let librarySourcesRequested = $state(false);

  /** Открыт ли раздел «Заметки»; состояние принадлежит оболочке. */
  let notesLibraryOpen = $state(false);

  /** Реестр наборов заметок всех книг (агрегат `list_all_sets`).
   *
   * Читается при открытии раздела, а не на стадии начальной загрузки: реестр
   * зависит от объёма пользовательских заметок и не должен задерживать первый
   * кадр.
   */
  let notesLibrarySets: NoteSet[] = $state([]);

  /** Ошибка загрузки реестра заметок для сообщения в разделе. */
  let notesLibraryError: string = $state('');

  /** Идёт ли загрузка реестра заметок; раздел показывает индикатор, а не пустоту. */
  let notesLibraryLoading = $state(false);

  /** Загружался ли реестр хотя бы раз: повторное открытие не читает его заново. */
  let notesLibraryLoaded = $state(false);

  /** Номер последнего запроса реестра: ответы устаревших запросов отбрасываются. */
  let notesLibraryLoadToken = 0;

  /** Отложенный переход из реестра: книга открывается асинхронно. */
  let pendingNoteTarget: { bookKey: string; setId: string; noteId: string | null } | null =
    $state(null);

  /** Узкое окно (телефон и планшеты): меню разделов показывается иконками без
   * подписей. Точка совпадает с токеном `--breakpoint-large-tablet`. */
  let mobileWindow = $state(false);

  /** Ключ запомненного состояния левого меню. */
  const NAV_COLLAPSED_KEY = 'context.nav-collapsed';

  /** Чтение запомненного состояния меню. */
  function readCollapsedPreference(): boolean {
    try {
      return localStorage.getItem(NAV_COLLAPSED_KEY) === 'true';
    } catch {
      return false;
    }
  }

  /**
   * Свёрнуто ли левое меню десктопа.
   *
   * Свёрнутое меню — узкая полоса иконок: навигация остаётся доступной, но не
   * занимает место у содержимого. Выбор запоминается между запусками.
   */
  let navCollapsed = $state(readCollapsedPreference());

  /** Переключение левого меню: свёрнутое состояние запоминается. */
  function toggleNavCollapsed(): void {
    navCollapsed = !navCollapsed;
    try {
      localStorage.setItem(NAV_COLLAPSED_KEY, String(navCollapsed));
    } catch {
      // Недоступное хранилище не мешает переключению в текущей сессии.
    }
  }

  /** Есть ли неприменённые изменения активности плагинов. */

  /** Открыт ли диалог доступных обновлений. */
  let updateDialogOpen = $state(false);

  /** Доступное обновление ядра. */
  let updateCore: AvailableCore | null = $state(null);

  /** Доступные обновления прикладных плагинов. */
  let updatePlugins: PluginUpdate[] = $state([]);

  /** Текущая версия приложения для показа в диалоге. */
  let updateCurrentVersion = $state(untrack(() => initialUpdate.status?.current_version ?? ''));

  /** Идёт ли установка обновлений. */
  let updateBusy = $state(false);

  /** Ошибка проверки или установки обновлений. */
  let updateError = $state('');

  /** Обновления установлены и ждут перезапуска. */
  let updateDone = $state(false);

  /** Было ли установлено обновление ядра: перезапуск выполняет помощник. */
  let updateCoreApplied = $state(false);

  /** Выполнена ли автоматическая проверка при запуске. */
  let updateStartupChecked = false;

  /** Активная библиотека для шапки. */
  let activeLibrary: ActiveLibrary | null = $state(untrack(() => initialLibrary));

  /** Название книги, открытой на странице книги внутри библиотеки. */
  let libraryBookTitle: string | null = $state(null);

  /** Виден ли вид выбора источников внутри раздела «Библиотека».
   *
   * Показывается, когда библиотека ещё не открыта или пользователь запросил его
   * явно; после открытия библиотеки раздел сам возвращается к списку книг.
   * Отдельный признак «библиотека открыта в этой сессии» нужен потому, что
   * сведения об активной библиотеке приходят асинхронно.
   */
  let libraryOpened = $state(false);

  const librarySourcesOpen = $derived(
    librarySourcesRequested || (activeLibrary === null && !libraryOpened),
  );

  /** Открыта ли область проекта; принадлежит оболочке. */
  let projectOpen = $state(true);

  /** Режим сосредоточенного чтения: хром интерфейса скрыт, книге — максимум места.
   *
   * Скрывает меню разделов, панель раздела и панели проекта; состояние
   * вкладок и чтения не меняется.
   */
  let focusMode = $state(false);

  /** Показывается ли список проектов вместо вкладок; точка входа приложения. */
  let projectListMode = $state(true);

  /** Открыт ли диалог выбора проекта при открытии книги. */
  let pickerOpen = $state(false);

  /** Книга, ожидающая выбора проекта при открытии из библиотеки. */
  let pendingBook: { path: string; title: string; format: string } | null = null;

  /** Открыта ли панель списка открытых книг.
   *
   * По умолчанию панелей нет: книге отдаётся всё место, а состав проекта
   * открывается кнопкой в шапке. Панель вкладок, панель книги и поиск делят
   * одно место слева.
   */
  let booksPanelOpen = $state(false);

  /** Открыта ли панель заметок.
   *
   * Панелей у проекта две стороны, но открыта всегда одна: заметки стоят
   * справа от книги, остальные панели — слева, и открытие одной закрывает
   * другую. Две панели сразу отнимали бы у книги половину ширины.
   */
  let notesPanelOpen = $state(false);

  /** Открыта ли панель свойств файла. */
  let propertiesPanelOpen = $state(false);

  /** Открыта ли панель поиска по книге.
   *
   * Поиск — своя панель, а не раздел панели книги: его кнопка не должна
   * зажигать кнопку книги, а в дальнейшем он расширится до поиска по всем
   * книгам. Панели занимают одно место, поэтому открыта всегда одна.
   */
  let searchPanelOpen = $state(false);

  /** Проект, в который добавляется книга из каталога библиотеки.
   *
   * Пока цель задана, каталог показывает полосу «добавляете в проект» и не
   * уводит в проект после каждого добавления: книги выбираются подряд, а
   * возврат — явной кнопкой.
   */
  let addTargetProjectId: string | null = $state(null);

  /** Сколько книг добавлено в проект за текущий заход в библиотеку. */
  let addedToProjectCount = $state(0);

  /** Открыта ли панель быстрого добавления книги.
   *
   * Добавление — действие над составом вкладок, поэтому панель стоит там же,
   * где список вкладок, и не уводит из проекта. Полный каталог библиотеки
   * открывается из неё отдельной кнопкой.
   */
  let addBookPanelOpen = $state(false);

  /** Выбранная вкладка панели свойств файла; `null` — первая доступная. */
  let propertiesTab: PropertiesTabId | null = $state(null);

  /** Встроенная пометка, к которой ведёт клик по её полосе на странице. */
  let revealAnnotationId: string | null = $state(null);

  /** Выбранная в списке заметка (для подсветки и после клика по подсветке). */
  let selectedNoteId: string | null = $state(null);

  /** Номер внешнего изменения заметок из события хранилища (перечитывание реестра). */
  let notesRevision = $state(0);

  /** Предпочтение темы для кнопки-переключателя в шапке. */
  let themePreference = $state<ThemePreference>(
    untrack(() => normalizeThemePreference(initialAppearance.theme)),
  );

  /** Ошибка смены темы из шапки. */

  /** Тема области чтения: общая настройка, независимая от темы интерфейса. */
  let readerTheme = $state<ReaderThemeId>(
    untrack(() => normalizeReaderThemeId(initialAppearance.readerTheme ?? DEFAULT_READER_THEME)),
  );

  /** Гарнитура книги: общая настройка, независимая от темы интерфейса. */
  let readerFont = $state<ReaderFontId>(
    untrack(() => normalizeReaderFontId(initialAppearance.readerFont ?? DEFAULT_READER_FONT)),
  );

  /** Лимит числа открытых вкладок проекта. */
  let openTabsLimit = $state(untrack(() => normalizeOpenTabsLimit(initialOpenTabsLimit)));

  /** Выбор режима интерфейса из настроек: `auto`, `tablet` или `desktop`. */
  let interfaceMode = $state<InterfaceMode>(untrack(() => initialAppearance.interfaceMode ?? 'auto'));

  /** Масштаб шкалы интерфейса в процентах. */
  let interfaceScale = $state<number>(untrack(() => initialAppearance.interfaceScale ?? 100));

  /**
   * Пересчёт узкой раскладки по ширине окна и выбранному режиму.
   *
   * Принудительный «Планшет» держит узкую раскладку и на широком окне, поэтому
   * режим решается не одной шириной, а парой «ширина + выбор пользователя».
   */
  function syncMobileMode(narrow: boolean): void {
    mobileWindow = (interfaceMode === 'auto' ? modeForWidth(narrow) : interfaceMode) === 'tablet';
  }

  /** Активная палитра оформления: общий реестр дизайн-системы. */
  let palette = $state<PaletteId>(
    untrack(() => normalizePaletteId(initialAppearance.palette ?? DEFAULT_PALETTE)),
  );

  /** Тёмное предпочтение темы операционной системы.
   *
   * Нужно кнопке в шапке: при предпочтении «как в системе» интерфейс показывает
   * тему ОС, и нажатие должно поставить противоположную именно ей.
   */
  let systemPrefersDark = $state(
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false,
  );

  /** Фактически показанная сторона темы: у «как в системе» — тема ОС. */
  const resolvedTheme: ResolvedTheme = $derived(resolveTheme(themePreference, systemPrefersDark));

  /** Читалка активной вкладки для перехода к заметке. */
  let reader:
    | {
        goto: (note: Note) => void;
        selectAnnotation?: (annotationId: string) => void;
        closeBookSearch?: () => void;
      }
    | undefined = $state();

  /** Реестр проектов и активный проект (загружен до первого рендера). */
  let registry: ProjectRegistry = $state(untrack(() => initialRegistry));

  /** Текущее (открытое) проект. */
  const project = $derived(currentProject(registry));

  /** Активная вкладка текущего проекта. */
  const currentTab = $derived(
    project ? activeTab({ tabs: project.tabs, activeTabId: project.activeTabId }) : null,
  );

  /** Ключ книги активной вкладки для заметок.
   *
   * Вложение вкладки — путь к файлу, поэтому ключ строится по пути: одна и та
   * же книга в разных вкладках и проектах делит заметки.
   */
  const notesBookKey = $derived.by(() => {
    const tab = currentTab;
    return tab ? bookKey(tab.path) : null;
  });

  /** Доступные типы заметок активной книги: текучий формат — только цитата.
   *
   * Встроенное текстовое чтение (EPUB, FB2) — текучее: поток текста
   * перестраивается, поэтому точки и фигуры неустойчивы, и доступна только
   * цитата. Страничные форматы (плагин проекта, PDF) — все три типа.
   */
  /** Текучая ли книга активной вкладки: признак сообщает плагин формата.
   *
   * У текучей книги доступна только цитата: точки и фигуры неустойчивы к
   * перестройке потока текста. Список форматов в оболочке не держится.
   */
  let activeFlowing = $state(false);

  const currentNoteTypes: readonly NoteType[] = $derived.by(() => {
    const tab = currentTab;
    return allowedNoteTypes(tab !== null && !activeFlowing);
  });

  /** Контроллер заметок активной книги: состояние набора и операции хранилища. */
  const notesController = createNotesController(
    () => notesBookKey,
    () => currentNoteTypes,
    () => currentTab?.title ?? '',
    (setId) => rememberShownSetProject(setId),
  );

  /** Вкладка, для которой выбирается новая книга (переуказание файла). */
  let repointTabId: string | null = $state(null);

  /** Ссылка на страницу библиотеки: уход в другой раздел сбрасывает открытую книгу. */
  let libraryPage: { resetBook: () => void; closeBook: () => void } | undefined = $state();

  /** Видна ли область проекта (с учётом модальных разделов). */
  const projectVisible = $derived(projectOpen && !settingsOpen && !librariesOpen && !notesLibraryOpen);

  /** Показан ли список проектов — точка входа раздела (с учётом модальных разделов).
   *
   * Кнопка-иконка проекта в шапке активна именно в этом состоянии: когда
   * показан конкретный проект (его вкладки), кнопка обозначает не содержимое
   * раздела, а возврат к списку, и нажатой не выглядит.
   */
  const projectListVisible = $derived(projectVisible && projectListMode);

  /** Видна ли страница «Библиотеки» (с учётом модального раздела настроек). */
  const librariesVisible = $derived(librariesOpen && !settingsOpen && !notesLibraryOpen);

  /** Виден ли раздел «Заметки» (с учётом модальных разделов). */
  const notesLibraryVisible = $derived(notesLibraryOpen && !settingsOpen && !librariesOpen);

  /** Название текущего раздела в верхней панели. */
  const sectionTitle = $derived(
    settingsOpen
      ? settingsSection === 'system'
        ? t('app.settings.updates')
        : t('app.settings')
      : librariesOpen
        ? t('app.section.library')
        : notesLibraryOpen
          ? t('app.section.notes')
          : t('app.section.project'),
  );

  /**
   * Навигационный текст шапки: где находится пользователь и что выбрано.
   *
   * Раздел показывается сам по себе, а конкретный выбор — его именем: открытая
   * библиотека. На странице книги выбор уточняется названием книги. Внутри
   * проекта шапки нет вовсе (её заменяет панель активной вкладки), поэтому
   * случай открытого проекта здесь не описан.
   */
  const appContext = $derived.by(() => {
    if (librariesVisible) {
      // Список библиотек называется разделом. Страница книг и страница книги
      // называются именем библиотеки: раздел там уже показан выше.
      if (librarySourcesOpen) {
        // Список библиотек — раздел; активная библиотека рядом с ним, чтобы
        // было видно, какая из списка загружена.
        return {
          section: sectionTitle,
          selection: activeLibrary?.path ? lastSegment(activeLibrary.path) : null,
          detail: null,
          sectionIsContext: true,
        };
      }
      return {
        section: activeLibrary?.path ? lastSegment(activeLibrary.path) : sectionTitle,
        selection: libraryBookTitle,
        detail: null,
        sectionIsContext: false,
      };
    }
    return { section: sectionTitle, selection: null, detail: null, sectionIsContext: true };
  });

  /**
   * В настройках есть важное, что ждёт внимания.
   *
   * Сейчас это неприменённые изменения плагинов: они применятся после
   * перезапуска, и узнать об этом можно только в настройках. Точка на кнопке
   * настроек подсказывает заглянуть туда, не открывая раздел.
   */
  let settingsNeedsAttention = $state(untrack(() => initialStore.activationPending));

  /** Переключение раздела настроек как модального окна.
   *
   * Настройки не меняют базовую область: при закрытии пользователь
   * возвращается туда, откуда открыл их.
   */
  function toggleSettings() {
    settingsOpen = !settingsOpen;
  }

  /** Закрытие полноэкранного раздела настроек.
   *
   * Базовая область не сбрасывается: закрытие возвращает пользователя к
   * той области, из которой настройки были открыты.
   */
  function closeSettings() {
    settingsOpen = false;
  }

  /** Закрытие верхнего слоя (действие `Escape`).
   *
   * Полноэкранный раздел настроек закрывается первым:
   * они лежат выше всего проекта. Остальные слои — поиск, меню заметки,
   * правка — сообщают о себе стеку закрытия в порядке появления, поэтому
   * верхним закрывается именно последний открытый.
   */
  function dismissTop(): boolean {
    if (settingsOpen) {
      closeSettings();
      return true;
    }
    return dismissTopLayer();
  }

  /** Переключение страницы «Библиотеки».
   *
   * Кнопка раздела ведёт к **активной** библиотеке: если она выбрана,
   * открывается список её книг, а список библиотек — только когда библиотеки
   * ещё нет (выбирать нечего). К книгам открытой библиотеки не возвращаемся:
   * уход со страницы книги сбрасывает её, а каталог библиотеки остаётся
   * загруженным в общем состоянии.
   */
  function toggleLibraries() {
    settingsOpen = false;
    notesLibraryOpen = false;
    librariesOpen = true;
    librarySourcesRequested = activeLibrary === null;
    // Заход из проекта в раздел библиотек — не «добавление»: цели нет.
    clearAddTarget();
    collectionsOpen = false;
    openCollection = null;
    libraryPage?.resetBook();
  }

  /** Переход к списку библиотек для выбора другой.
   *
   * Нужен кнопке «К списку библиотек» в полосе библиотеки: без неё из книг
   * активной библиотеки нельзя было бы выбрать другую.
   */
  function openLibrariesList() {
    librarySourcesRequested = true;
    collectionsOpen = false;
    openCollection = null;
    libraryPage?.resetBook();
  }

  /** Открытие списка подборок внутри раздела библиотек. */
  function toggleCollections() {
    collectionsOpen = !collectionsOpen;
    if (collectionsOpen) {
      librarySourcesRequested = false;
      openCollection = null;
      libraryPage?.resetBook();
    }
  }

  /** Открытие книг подборки в каталоге. */
  function openCollectionInCatalog(collection: Collection) {
    collectionsOpen = false;
    librarySourcesRequested = false;
    openCollection = collection;
    libraryPage?.resetBook();
  }

  /** Выход из подборки к полному каталогу библиотеки. */
  function exitCollection() {
    openCollection = null;
    libraryPage?.resetBook();
  }

  /** Переключение раздела «Заметки».
   *
   * Реестр читается при открытии раздела с показом индикатора: он зависит от
   * объёма пользовательских заметок, и на стадии начальной загрузки его не
   * читают. После первой загрузки реестр обновляется по событию `notes:changed`.
   * Раздел открывается сам, а не переключается: активная кнопка не «отжимается»
   * в другой раздел.
   */
  function toggleNotesLibrary() {
    settingsOpen = false;
    librariesOpen = false;
    clearAddTarget();
    notesLibraryOpen = true;
    void ensureNotesLibrary();
  }

  /** Загрузка реестра наборов заметок, если он ещё не читался.
   *
   * При ошибке реестр остаётся незагруженным, поэтому повторное открытие раздела
   * повторит попытку.
   */
  function ensureNotesLibrary() {
    if (notesLibraryLoaded || notesLibraryLoading) {
      return;
    }
    void loadNotesLibrary();
  }

  /** Загрузка реестра наборов заметок всех книг. */
  async function loadNotesLibrary() {
    const token = ++notesLibraryLoadToken;
    notesLibraryLoading = notesLibrarySets.length === 0;
    try {
      const sets = await listAllSets();
      if (token !== notesLibraryLoadToken) {
        return;
      }
      notesLibrarySets = sets;
      notesLibraryError = '';
      notesLibraryLoaded = true;
    } catch (error) {
      if (token !== notesLibraryLoadToken) {
        return;
      }
      notesLibraryError = String(error);
    } finally {
      if (token === notesLibraryLoadToken) {
        notesLibraryLoading = false;
      }
    }
  }

  /** Переключение области проекта.
   *
   * При открытии из другого раздела показывается **список** проектов —
   * точка входа раздела, а не конкретный проект. Когда уже показано
   * конкретный проект (его вкладки), нажатие возвращает к списку проектов,
   * сохраняя состав и состояние вкладок открытого проекта. Когда список уже
   * показан, нажатие ничего не меняет: кнопка не «отжимается», а список проектов
   * остаётся главной страницей приложения.
   */
  function toggleProject() {
    settingsOpen = false;
    librariesOpen = false;
    notesLibraryOpen = false;
    clearAddTarget();
    if (projectListVisible) {
      // Список уже показан: кнопка обозначает главную страницу и не «отжимается».
      return;
    }
    projectOpen = true;
    projectListMode = true;
  }

  /** Выбор страницы раздела настроек. */
  function selectSettingsSection(section: SettingsSection) {
    settingsSection = section;
  }

  /**
   * Возврат к списку проектов из шапки открытого проекта.
   *
   * Отличается от `toggleProject` тем, что не переключает раздел: пользователь
   * уже в проекте и возвращается на его главную страницу. Открытые вкладки
   * остаются смонтированными, поэтому возврат не перечитывает книги.
   */
  function backToProjectList() {
    projectOpen = true;
    projectListMode = true;
  }

  /** Сохранение оформления и режима интерфейса в их секции настроек.
   *
   * Изменение применяется сразу (кнопка реагирует мгновенно), а сохранение идёт
   * асинхронно; событие `settings:changed` подтверждает записанное значение.
   */
  async function saveAppearance(values: Record<string, unknown>) {
    try {
      await saveSettingsValues(INTERFACE_SETTINGS_SECTION, values);
    } catch (error) {
      // Отдельного индикатора в шапке нет: сбой сохранения остаётся в журнале
      // диагностики, откуда его берёт отчёт поддержки.
      void logEvent({
        message: `Оформление не сохранено: ${String(error)}`,
        severity: 'error',
        source: 'core',
      }).catch(() => undefined);
    }
  }

  /** Переключение темы кнопкой в шапке: на противоположную явную сторону.
   *
   * Третьего положения «как в системе» у кнопки нет: этот режим выбирают в
   * настройках, а нажатие всегда ставит противоположную сторону той, что сейчас
   * показана, — в том числе когда интерфейс следует теме ОС. Иначе очередное
   * нажатие возвращало бы системный режим и мешало простому переключению.
   */
  function toggleTheme() {
    const next = oppositeTheme(resolvedTheme);
    themePreference = next;
    applyAppThemeTracked(next);
    persistBootAppearance({ theme: next, palette });
    void saveAppearance({ [THEME_SETTING_KEY]: next });
  }

  /** Смена темы области чтения (переключатель в нижней панели читалки).
   *
   * Тема области чтения общая для приложения и применяется ко всем вкладкам
   * сразу. Как и тема интерфейса, она применяется немедленно, а сохранение идёт
   * асинхронно; событие `settings:changed` подтверждает значение.
   */
  function changeReaderTheme(theme: ReaderThemeId) {
    const next = normalizeReaderThemeId(theme);
    if (next === readerTheme) {
      return;
    }
    readerTheme = next;
    applyAppReaderTheme(next);
    void saveAppearance({ [READER_THEME_SETTING_KEY]: next });
  }

  /** Смена гарнитуры книги (переключатель «с засечками / без засечек»).
   *
   * Гарнитура общая для приложения и применяется ко всем вкладкам сразу: шрифт
   * выбирает читатель, а не книга, поэтому он не должен сбрасываться при
   * переключении вкладки.
   */
  function changeReaderFont(font: ReaderFontId) {
    const next = normalizeReaderFontId(font);
    if (next === readerFont) {
      return;
    }
    readerFont = next;
    applyAppReaderFont(next);
    void saveAppearance({ [READER_FONT_SETTING_KEY]: next });
  }

  /** Выбор активной вкладки. */
  function selectTab(id: string) {
    registry = updateCurrentProjectTabs(registry, (state) => activateTab(state, id));
  }

  /** Закрытие вкладки. */
  function removeTab(id: string) {
    registry = updateCurrentProjectTabs(registry, (state) => closeTab(state, id));
  }

  /** Дублирование вкладки. */
  function duplicateCurrentTab(id: string) {
    registry = updateCurrentProjectTabs(registry, (state) => duplicateTab(state, id, openTabsLimit));
  }

  /** Перемещение вкладки на новую позицию: меняет порядок и нумерацию. */
  function reorderTab(id: string, toIndex: number) {
    registry = updateCurrentProjectTabs(registry, (state) => moveTab(state, id, toIndex));
  }

  /** Смена раскладки областей чтения проекта. */
  function changeProjectLayout(layout: ProjectLayout) {
    const id = registry.currentProjectId;
    if (!id) {
      return;
    }
    registry = setProjectLayout(registry, id, layout);
  }

  /** Изменение состояния чтения вкладки. */
  function handleTabState(id: string, state: { zoom: number; position: number }) {
    registry = updateCurrentProjectTabs(registry, (current) => updateTab(current, id, state));
  }

  /** Правка оформления вкладки.
   *
   * Меняет только поля оформления (имя, описание, иконку, цвет): состав вкладок,
   * активная вкладка и состояние чтения не затрагиваются.
   */
  function editTabAppearance(id: string, patch: TabAppearancePatch) {
    registry = updateCurrentProjectTabs(registry, (current) =>
      applyTabAppearance(current, id, patch),
    );
  }

  /**
   * Переключение панели списка открытых книг.
   *
   * У проекта два независимых места под панели: слева — состав проекта
   * (вкладки или добавление книги), справа — всё про книгу (заметки, свойства,
   * поиск). Поэтому вкладки и заметки видны одновременно, как в макете: одно
   * не вытесняет другое. Внутри каждой стороны панели сменяют друг друга.
   */
  function toggleBooksPanel() {
    booksPanelOpen = !booksPanelOpen;
    if (booksPanelOpen) {
      addBookPanelOpen = false;
    }
  }

  /**
   * Открытие панели поиска по книге.
   *
   * Поиск живёт справа и занимает место панели книги: свойства и заметки
   * закрываются, состав проекта слева остаётся. Функция только открывает: её
   * зовут и кнопка, и эффект читалки, поэтому повторный вызов не должен
   * закрывать уже открытую панель.
   */
  function openSearchPanel() {
    if (searchPanelOpen) {
      return;
    }
    searchPanelOpen = true;
    if (propertiesPanelOpen) {
      propertiesPanelOpen = false;
      propertiesTab = null;
    }
    notesPanelOpen = false;
  }

  /** Закрытие панели поиска вместе с подсветкой найденного. */
  function closeSearchPanel() {
    searchPanelOpen = false;
    reader?.closeBookSearch?.();
  }

  /** Переключение панели заметок. */
  function toggleNotesPanel() {
    if (notesPanelOpen) {
      notesPanelOpen = false;
      return;
    }
    openNotesPanel();
  }

  /**
   * Показ панели заметок.
   *
   * Заметки стоят справа. Свойства файла и поиск делят с ними это место и
   * закрываются, а состав проекта слева остаётся открытым.
   */
  function showNotesPanel() {
    notesPanelOpen = true;
    if (searchPanelOpen) {
      searchPanelOpen = false;
      reader?.closeBookSearch?.();
    }
    if (propertiesPanelOpen) {
      propertiesPanelOpen = false;
      reader?.closeBookSearch?.();
    }
    propertiesTab = null;
  }

  /**
   * Открытие панели заметок.
   *
   * Панель справа: открытие заметок не закрывает состав вкладок слева — это
   * разные вопросы (что открыто в проекте и что отмечено в книге).
   */
  function openNotesPanel() {
    showNotesPanel();
    void notesController.load();
  }

  /**
   * Переключение панели книги (содержание, поиск, закладки, страницы, пометки).
   *
   * Панель стоит справа и делит место с заметками и поиском: они закрываются.
   * Состав проекта слева остаётся открытым — это разные вопросы.
   */
  function togglePropertiesPanel() {
    propertiesPanelOpen = !propertiesPanelOpen;
    if (propertiesPanelOpen) {
      notesPanelOpen = false;
      if (searchPanelOpen) {
        searchPanelOpen = false;
        reader?.closeBookSearch?.();
      }
    }
    // Пометки файла остаются на странице и при закрытии панели: выбор показа
    // переживает переключение вкладок и панелей, а снять его можно кнопкой
    // «Скрыть все» в самой панели.
  }

  /** Закрытие панели заметок без зависимости от текущего состояния.
   *
   * Используется автозакрытием при переходе к заметке из панели на узком окне.
   */
  function closeNotesPanel() {
    notesPanelOpen = false;
  }

  /** Переход чтения к заметке в тексте книги. */
  function goToNote(note: Note) {
    selectedNoteId = note.id;
    reader?.goto(note);
  }

  /** Клик по подсветке заметки в книге: панель открывается, заметка выбирается. */
  function selectNote(noteId: string) {
    selectedNoteId = noteId;
    // Клик по заметке лишь выбирает её и открывает панель: активный инструмент
    // не переключается, чтобы создание заметок не зависело от прежнего выбора.
    openNotesPanel();
  }

  /**
   * Клик по полосе встроенной пометки: открыть свойства файла на пометках.
   *
   * На странице у пометки нет меню — только полоса слева. Щелчок по ней ведёт
   * в список пометок к этой записи: панель открывается на нужной вкладке, а
   * список прокручивается к пометке.
   */
  function selectAnnotation(annotationId: string) {
    revealAnnotationId = annotationId;
    // Показ сужается до этой пометки: остальные снимаются, и в списке остаётся
    // включённой одна кликнутая.
    reader?.selectAnnotation?.(annotationId);
    propertiesPanelOpen = true;
    booksPanelOpen = false;
    addBookPanelOpen = false;
    notesPanelOpen = false;
    if (searchPanelOpen) {
      searchPanelOpen = false;
      reader?.closeBookSearch?.();
    }
    propertiesTab = 'annotations';
  }


  /** Перечитывание реестра заметок при внешнем изменении хранилища.
   *
   * Реестр перечитывается по событию `notes:changed`, чтобы раздел показывал
   * актуальное состояние без перезапуска. Если раздел ни разу не открывали,
   * запрос не выполняется: реестр читается при открытии раздела, а не заранее.
   * Вызов не отслеживается: иначе запись реестра перезапустила бы этот же
   * эффект. Заметки активной книги перечитывает контроллер по своему событию
   * (`markChanged`).
   */
  $effect(() => {
    const marker = notesRevision;
    if (marker === 0) {
      return;
    }
    untrack(() => {
      if (notesLibraryLoaded) {
        void loadNotesLibrary();
      }
    });
  });

  /** Потребление отложенного перехода к заметке после появления вкладки.
   *
   * Цель ждёт, пока книга станет активной, набор — загруженным, а читалка —
   * доступной, и только затем делает заметку выбранной и переводит к ней чтение.
   */
  $effect(() => {
    const target = pendingNoteTarget;
    if (!target) {
      return;
    }
    if (notesBookKey !== target.bookKey) {
      return;
    }
    if (notesController.setId !== target.setId) {
      return;
    }
    if (!target.noteId) {
      pendingNoteTarget = null;
      notesPanelOpen = true;
      return;
    }
    const note = notesController.findNote(target.noteId);
    if (!note) {
      return;
    }
    pendingNoteTarget = null;
    notesPanelOpen = true;
    goToNote(note);
  });

  /** Возврат к списку проектов. */
  /** Создание проекта. */
  function createNewProject(name: string) {
    registry = createProject(registry, name);
    projectListMode = false;
  }

  /** Открытие проекта из списка. */
  function openProject(id: string) {
    registry = selectProject(registry, id);
    projectListMode = false;
  }

  /** Переименование проекта. */
  function renameExistingProject(id: string, name: string) {
    registry = renameProject(registry, id, name);
  }

  /** Правка пользовательского оформления проекта. */
  function editExistingProjectAppearance(id: string, patch: ProjectAppearancePatch) {
    registry = applyProjectAppearance(registry, id, patch);
  }

  /** Удаление проекта. */
  function removeExistingProject(id: string) {
    registry = removeProject(registry, id);
    if (registry.currentProjectId === null) {
      projectListMode = true;
    }
  }

  /** Переход к библиотеке для добавления книги в текущий проект. */
  function requestAddBook() {
    // Панель добавления занимает место панели вкладок и не уводит из проекта:
    // простой сценарий — найти книгу по имени и добавить её вкладкой.
    showAddBookPanel();
  }

  /**
   * Показ панели быстрого добавления книги.
   *
   * Панель лежит поверх книги, поэтому вкладки слева остаются открытыми: после
   * закрытия панели сразу виден состав проекта. Сама панель закрывается
   * крестиком или `Esc`.
   */
  function showAddBookPanel() {
    // Панель вкладок открывается под панелью добавления: закрыв добавление,
    // пользователь видит, что книга уже в составе.
    booksPanelOpen = true;
    addBookPanelOpen = true;
    if (searchPanelOpen) {
      searchPanelOpen = false;
      reader?.closeBookSearch?.();
    }
    if (propertiesPanelOpen) {
      propertiesPanelOpen = false;
      propertiesTab = null;
    }
  }

  /**
   * Добавление книги вкладкой из панели.
   *
   * Панель остаётся открытой: книга видна справа, а под рукой — поиск для
   * следующей. Добавление нескольких книг подряд — обычный случай.
   */
  function addBookFromPanel(book: { path: string; title: string; format: string }) {
    if (!project) {
      pendingBook = book;
      pickerOpen = true;
      return;
    }
    registry = updateCurrentProjectTabs(registry, (state) =>
      openBook(state, book, openTabsLimit),
    );
  }

  /** Закрытие панели быстрого добавления. */
  function closeAddBookPanel() {
    addBookPanelOpen = false;
  }

  /** Переход из панели заметок в реестр всех наборов.
   *
   * Проект остаётся смонтированным: возврат к вкладкам не перечитывает книги.
   */
  function openNotesRegistryFromProject() {
    notesLibraryOpen = true;
    librariesOpen = false;
    settingsOpen = false;
    void ensureNotesLibrary();
  }

  /** Переход из панели добавления в полный каталог библиотеки.
   *
   * Проект не теряется: панель закрывается, каталог открывается на месте
   * раздела, а вернуться можно кнопкой в шапке проекта.
   */
  function openLibraryFromAddPanel() {
    addBookPanelOpen = false;
    // Цель добавления — открытый проект: каталог покажет, куда идёт книга, и
    // не будет уводить в проект после каждого добавления.
    addTargetProjectId = registry.currentProjectId;
    addedToProjectCount = 0;
    projectOpen = false;
    settingsOpen = false;
    notesLibraryOpen = false;
    librariesOpen = true;
    librarySourcesRequested = false;
  }

  /** Имя проекта, в который добавляется книга из каталога. */
  const addTargetProjectName = $derived(
    registry.projects.find((item) => item.id === addTargetProjectId)?.name ?? null,
  );

  /** Добавление книги в целевой проект без ухода из каталога.
   *
   * Возвращает `true`, когда книга легла вкладкой в проект: тогда каталог
   * остаётся на месте и показывает счётчик добавленного.
   */
  function addBookToProjectFromLibrary(book: {
    path: string;
    title: string;
    format: string;
  }): boolean {
    const projectId = addTargetProjectId;
    if (!projectId) {
      return false;
    }
    const before = registry.projects.find((item) => item.id === projectId)?.tabs.length ?? 0;
    registry = updateProjectTabs(registry, projectId, (state) =>
      openBook(state, book, openTabsLimit),
    );
    const after = registry.projects.find((item) => item.id === projectId)?.tabs.length ?? 0;
    if (after === before) {
      return true;
    }
    addedToProjectCount += 1;
    return true;
  }

  /** Возврат из каталога в проект, куда добавляли книги. */
  function returnToAddTarget() {
    const projectId = addTargetProjectId;
    addTargetProjectId = null;
    if (!projectId) {
      return;
    }
    registry = selectProject(registry, projectId);
    showProjectArea();
  }

  /** Завершение захода в каталог без возврата (переход в другой раздел). */
  function clearAddTarget() {
    addTargetProjectId = null;
    addedToProjectCount = 0;
  }

  /** Переуказание файла недоступной книги вкладки.
   *
   * Проект не знает, откуда книга: пользователь выбирает любой файл на
   * диске, как при добавлении вложения.
   */
  function requestRepoint(tabId: string) {
    repointTabId = tabId;
    void chooseBookFile();
  }

  /** Размещение книги: переуказание вкладки, текущий проект или выбор проекта.
   *
   * Переуказание заменяет книгу вкладки; иначе книга открывается вкладкой в
   * текущем проекте, а при его отсутствии откладывается до выбора проекта.
   * Возвращает, открылась ли книга сразу (без диалога выбора).
   */
  function placeBook(book: { path: string; title: string; format: string }): boolean {
    if (repointTabId) {
      registry = updateCurrentProjectTabs(registry, (state) =>
        replaceTabBook(state, repointTabId as string, book),
      );
      repointTabId = null;
      return true;
    }
    if (registry.currentProjectId !== null) {
      registry = updateCurrentProjectTabs(registry, (state) => openBook(state, book, openTabsLimit));
      return true;
    }
    // Текущего проекта нет: книга ждёт выбора или создания проекта.
    pendingBook = book;
    pickerOpen = true;
    return false;
  }

  /** Показ области проекта после открытия книги. */
  function showProjectArea() {
    projectOpen = true;
    projectListMode = false;
    settingsOpen = false;
    librariesOpen = false;
    notesLibraryOpen = false;
  }

  /** Открытие выбранной с диска книги вкладкой или переуказание файла вкладки. */
  async function chooseBookFile() {
    const selected = await openDialog({
      multiple: false,
      directory: false,
      filters: [
        {
          name: t('app.dialog.books'),
          extensions: [
            'epub',
            'pdf',
            'djvu',
            'fb2',
            'fbz',
            'mobi',
            'azw3',
            'cbz',
            'cbr',
            'docx',
            'txt',
            'md',
            'html',
          ],
        },
        { name: t('app.dialog.allFiles'), extensions: ['*'] },
      ],
    });
    const chosen = Array.isArray(selected) ? selected[0] : selected;
    if (typeof chosen !== 'string' || !chosen) {
      repointTabId = null;
      return;
    }
    const book = {
      path: chosen,
      title: fileName(chosen),
      format: formatFromPath(chosen),
    };
    if (placeBook(book)) {
      showProjectArea();
    }
  }

  /** Человекочитаемое имя книги по последнему сегменту пути. */
  function fileName(path: string): string {
    return lastSegment(path, { stripExt: true });
  }

  /** Открытие книги вкладкой проекта из библиотеки.
   *
   * Проект выбирается явно: если он уже открыт, книга идёт в него;
   * иначе показывается диалог выбора проекта.
   */
  function openBookInProject(value: { path: string; title: string; format: string }) {
    if (!value.path) {
      return;
    }
    const book = {
      path: value.path,
      title: value.title || fileName(value.path),
      format: value.format || formatFromPath(value.path),
    };
    // Заход в каталог с целью: книга идёт в тот проект, из которого пришли, и
    // каталог не закрывается — иначе несколько книг подряд не выбрать.
    if (addBookToProjectFromLibrary(book)) {
      return;
    }
    if (placeBook(book)) {
      showProjectArea();
    }
  }

  /** Открытие набора в выбранном проекте (кнопка панели реестра). */
  function openNotesLibrarySet(set: NoteSet, projectId: string) {
    openNotesSetInProject(set, null, projectId);
  }

  /** Открытие заметки набора в выбранном проекте. */
  function openNotesLibraryNote(set: NoteSet, note: Note, projectId: string) {
    openNotesSetInProject(set, note.id, projectId);
  }

  /** Создание проекта из панели реестра и открытие в нём набора. */
  function createProjectForNotes(set: NoteSet, name: string, note: Note | null) {
    registry = createProject(registry, name);
    const id = registry.currentProjectId;
    if (id) {
      openNotesSetInProject(set, note?.id ?? null, id);
    }
  }

  /** Открытие набора в проекте: книга активируется, а не дублируется. */
  function openNotesSetInProject(set: NoteSet, noteId: string | null, projectId: string) {
    const key = set.bookKey.trim();
    if (!key || key === 'no-library') {
      notesLibraryError = t('app.error.notesBookUnavailable');
      return;
    }
    const target = registry.projects.find((item) => item.id === projectId);
    if (!target) {
      return;
    }
    // Активный набор запоминается до загрузки заметок: `load` выберет его,
    // когда вкладка книги появится.
    notesController.rememberActiveSet(key, set.id);
    pendingNoteTarget = { bookKey: key, setId: set.id, noteId };
    // Набор открывается вместе со своей панелью: она занимает место вкладок,
    // поэтому панель вкладок закрывается сразу. Иначе обе кнопки выглядели бы
    // нажатыми, а видна была бы одна панель. Заметки читает эффект `pending`:
    // он ждёт активации книги, и только загруженный набор открывается.
    showNotesPanel();
    const book = { path: key, title: bookTitleOf(set), format: formatFromPath(key) };
    registry = rememberSetProject(
      selectProject(registry, projectId),
      set.id,
      projectId,
    );
    registry = updateProjectTabs(registry, projectId, (state) =>
      openOrActivateBook(state, book, openTabsLimit),
    );
    showProjectArea();
  }

  /** Запоминание проекта набора, показанного в открытой книге. */
  function rememberShownSetProject(setId: string) {
    if (!project) {
      return;
    }
    registry = rememberSetProject(registry, setId, project.id);
  }

  /** Выбор проекта из диалога: книга открывается вкладкой в нём. */
  function pickProject(id: string) {
    registry = selectProject(registry, id);
    pickerOpen = false;
    if (pendingBook) {
      const book = pendingBook as BookRef;
      registry = updateCurrentProjectTabs(registry, (state) =>
        openBook(state, book, openTabsLimit),
      );
      pendingBook = null;
    }
    showProjectArea();
  }

  /** Создание проекта из диалога выбора: становится текущим, книга — в нём. */
  function createProjectAndOpen(name: string) {
    registry = createProject(registry, name);
    pickerOpen = false;
    if (pendingBook) {
      const book = pendingBook;
      pendingBook = null;
      registry = updateCurrentProjectTabs(registry, (state) => openBook(state, book, openTabsLimit));
    }
    showProjectArea();
  }

  /** Закрытие диалога выбора без открытия книги. */
  function closeProjectPicker() {
    pickerOpen = false;
    pendingBook = null;
  }

  /** Проверка обновлений ядра и прикладных плагинов. */
  async function checkUpdates(manual: boolean) {
    try {
      const [core, plugins] = await Promise.all([
        checkCoreUpdate(),
        listPluginUpdates().catch(() => ({ updates: [], errors: [] })),
      ]);
      updateCore = core.core;
      updatePlugins = plugins.updates;
      updateCurrentVersion = core.core?.current_version ?? updateCurrentVersion;
      // Ошибки обеих проверок: место без нужного индекса относится к обеим, и
      // молчать о нём нельзя — иначе «обновлений нет» читается как «всё свежее».
      updateError = [...new Set([...core.errors, ...plugins.errors])].join('\n');
      if (updateCore || updatePlugins.length > 0) {
        updateDialogOpen = true;
      } else if (manual) {
        updateError = t('app.update.none');
      }
    } catch (error) {
      updateError = String(error);
      if (manual) {
        updateDialogOpen = true;
      }
    }
  }

  /** Автоматическая проверка обновлений при запуске. */
  async function checkUpdatesOnStartup() {
    if (updateStartupChecked) {
      return;
    }
    updateStartupChecked = true;
    const config = initialUpdate.status?.config;
    if (!config?.check_on_startup || !config.source) {
      return;
    }
    await checkUpdates(false);
  }

  /** Установка доступных обновлений: сначала плагины, затем ядро. */
  async function applyUpdates() {
    updateBusy = true;
    updateError = '';
    try {
      for (const item of updatePlugins) {
        await updatePluginFromStore(item.store, item.package.name || item.name);
      }
      if (updateCore) {
        await applyCoreUpdate();
        updateCoreApplied = true;
      }
      updateDone = true;
      updatePlugins = [];
      updateCore = null;
    } catch (error) {
      updateError = String(error);
    } finally {
      updateBusy = false;
    }
  }

  /** Закрытие диалога обновлений без установки. */
  function closeUpdateDialog() {
    if (updateCoreApplied) {
      void restartAfterUpdates();
      return;
    }
    updateDialogOpen = false;
    updateDone = false;
    updateError = '';
  }

  /** Отказ от предлагаемой версии ядра. */
  async function skipUpdateVersion() {
    if (!updateCore) {
      closeUpdateDialog();
      return;
    }
    try {
      await skipCoreUpdate(updateCore.version);
      closeUpdateDialog();
    } catch (error) {
      updateError = String(error);
    }
  }

  /** Перезапуск после установки обновлений. */
  async function restartAfterUpdates() {
    updateDialogOpen = false;
    try {
      if (updateCoreApplied) {
        await quitForCoreUpdate();
      } else {
        await restartApplication();
      }
    } catch (error) {
      updateError = String(error);
      updateDialogOpen = true;
    }
  }

  /** Обновление сведений об активной библиотеке из ядра. */
  async function refreshActiveLibrary() {
    try {
      const result = await fetchActiveLibrary();
      activeLibrary = (result as ActiveLibrary | null) ?? null;
    } catch {
      activeLibrary = null;
    }
  }

  onMount(() => {
    let unlisten: (() => void) | undefined;
    let unlistenNotes: (() => void) | undefined;
    let unlistenSettings: (() => void) | undefined;
    // Отслеживание ширины окна: на телефонной ширине вкладки разделов уходят из
    // верхней панели в нижнюю полосу.
    const mobileQuery = window.matchMedia(NARROW_MAX_WIDTH);
    syncMobileMode(mobileQuery.matches);
    const onMobileChange = (event: MediaQueryListEvent) => {
      // Принудительный выбор не зависит от ширины: пересчёт нужен только «Авто».
      if (interfaceMode === 'auto') {
        syncMobileMode(event.matches);
        // Режим тоже следует ширине: атрибут раскладки меняется вместе с ней,
        // иначе десктопные правила не включатся после расширения окна.
        applyInterfaceMode(modeForWidth(event.matches));
      }
    };
    mobileQuery.addEventListener('change', onMobileChange);
    // Тема операционной системы нужна кнопке в шапке: при предпочтении «как в
    // системе» интерфейс показывает тему ОС, а нажатие ставит противоположную ей.
    const colorSchemeQuery = window.matchMedia('(prefers-color-scheme: dark)');
    systemPrefersDark = colorSchemeQuery.matches;
    const onColorSchemeChange = (event: MediaQueryListEvent) => {
      systemPrefersDark = event.matches;
    };
    colorSchemeQuery.addEventListener('change', onColorSchemeChange);
    void checkUpdatesOnStartup();
    void (async () => {
      unlisten = await listenEvent('source-catalog-changed', (value) => {
        const payload = value as ActiveLibrary | null;
        if (payload?.path) {
          activeLibrary = payload;
        } else {
          // Библиотеку выгрузили (например, удалили из списка): раздел должен
          // вернуться к списку библиотек, а не показывать пустой каталог.
          activeLibrary = null;
          libraryOpened = false;
          librarySourcesRequested = true;
          void refreshActiveLibrary();
        }
      });
      unlistenNotes = await listenEvent('notes:changed', () => {
        notesRevision += 1;
        notesController.markChanged();
      });
      unlistenSettings = await listenEvent('settings:changed', (value) => {
        // Применяется только то, что действительно изменилось: событие приходит
        // по каждой сохранённой секции и содержит все её значения. Повторное
        // применение темы — это полная перерисовка документа, и на сохранении
        // любого поля (например, лимита вкладок) она давала заметную паузу.
        const theme = themeFromSettingsEvent(value);
        if (theme !== null && theme !== themePreference) {
          themePreference = theme;
          applyAppThemeTracked(theme);
        }
        // Палитра меняется в настройках; здесь достаточно применить её.
        const nextPalette = paletteFromSettingsEvent(value);
        if (nextPalette !== null && nextPalette !== palette) {
          palette = nextPalette;
          applyAppPalette(nextPalette);
        }
        // Зеркало оформления для экрана загрузки следующего запуска: обновляется
        // при любом изменении темы или палитры, независимо от источника.
        if (theme !== null || nextPalette !== null) {
          persistBootAppearance({
            theme: theme ?? themePreference,
            palette: nextPalette ?? palette,
          });
        }
        // Тема области чтения меняется как из нижней панели читалки, так и из
        // настроек; применяется ко всем вкладкам сразу.
        const nextReaderTheme = readerThemeFromSettingsEvent(value);
        if (nextReaderTheme !== null && nextReaderTheme !== readerTheme) {
          readerTheme = nextReaderTheme;
          applyAppReaderTheme(nextReaderTheme);
        }
        // Гарнитура книги меняется в настройках; переключатель в панели чтения
        // пишет то же значение, поэтому источник не важен.
        const nextReaderFont = readerFontFromSettingsEvent(value);
        if (nextReaderFont !== null && nextReaderFont !== readerFont) {
          readerFont = nextReaderFont;
          applyAppReaderFont(nextReaderFont);
        }
        // Лимит открытых вкладок меняется в настройках; применяется сразу.
        const nextOpenTabsLimit = openTabsLimitFromSettingsEvent(value);
        if (nextOpenTabsLimit !== null && nextOpenTabsLimit !== openTabsLimit) {
          openTabsLimit = nextOpenTabsLimit;
        }
        // Режим интерфейса выбирается в настройках. Смена режима пересчитывает
        // раскладку сразу: принудительный выбор не ждёт изменения ширины окна.
        const nextInterfaceMode = interfaceModeFromSettingsEvent(value);
        if (nextInterfaceMode !== null && nextInterfaceMode !== interfaceMode) {
          interfaceMode = nextInterfaceMode;
          applyInterfaceMode(
            nextInterfaceMode === 'auto'
              ? modeForWidth(window.matchMedia(NARROW_MAX_WIDTH).matches)
              : nextInterfaceMode,
          );
          syncMobileMode(window.matchMedia(NARROW_MAX_WIDTH).matches);
        }
        // Масштаб шкалы меняется в настройках; применяется одной переменной и
        // пересчитывает всю шкалу без перезапуска.
        const nextInterfaceScale = interfaceScaleFromSettingsEvent(value);
        if (nextInterfaceScale !== null && nextInterfaceScale !== interfaceScale) {
          interfaceScale = nextInterfaceScale;
          applyInterfaceScale(nextInterfaceScale);
        }
        // Язык интерфейса применяется к текстам и формату дат целиком: смена
        // настройки перерисовывает все области без перезапуска.
        const nextLocale = localeFromSettingsEvent(value);
        if (nextLocale !== null && nextLocale !== currentLocale()) {
          applyAppLocale(nextLocale);
        }
      });
    })();
    return () => {
      mobileQuery.removeEventListener('change', onMobileChange);
      colorSchemeQuery.removeEventListener('change', onColorSchemeChange);
      unlisten?.();
      unlistenNotes?.();
      unlistenSettings?.();
    };
  });

  /** Сообщение об ошибке загрузки или сохранения реестра. */
  /** Сохранение реестра проектов с небольшой задержкой.
   *
   * Глубокий снимок берётся лениво — уже в момент сохранения, а не на каждое
   * изменение реестра: до истечения задержки сериализовать нечего.
   */
  $effect(() => {
    // Подписка на изменения реестра; сам снимок берётся отложенно.
    void registry;
    const timer = setTimeout(() => {
      void saveRegistry($state.snapshot(registry));
    }, 300);
    return () => clearTimeout(timer);
  });

  /** Сохранение снимка реестра в ядро с сообщением об ошибке. */
  async function saveRegistry(snapshot: ProjectRegistry) {
    try {
      await invokeCommand('save_projects', { projects: serializeRegistry(snapshot) });
    } catch (error) {
      // Сбой записи реестра остаётся в журнале: индикатора замечаний в шапке нет.
      void logEvent({
        message: `Реестр проектов не сохранён: ${String(error)}`,
        severity: 'error',
        source: 'core',
      }).catch(() => undefined);
    }
  }

  /** Переход к разделу проекта клавишей: список проектов — точка входа.
   *
   * Действие повторяет кнопку раздела в шапке, чтобы клавиша и кнопка не
   * расходились в поведении.
   */
  function hotkeyProjectSection() {
    toggleProject();
  }

  /** Смена темы клавишей: то же переключение, что у кнопки в шапке. */
  function hotkeyTheme() {
    toggleTheme();
  }

  /** Набор обработчиков оболочки для общего диспетчера клавиатуры. */
  const APP_HOTKEYS = {
    'app.section.project': hotkeyProjectSection,
    'app.section.library': toggleLibraries,
    'app.section.notes': toggleNotesLibrary,
    'app.settings': toggleSettings,
    'app.theme': hotkeyTheme,
    'app.dismiss': dismissTop,
  } as const;

  /** Регистрация клавиш оболочки и единственного слушателя окна.
   *
   * Слушатель снимается вместе с оболочкой; обработчики областей проекта
   * и чтения регистрируются там, где живут их действия, — в одном диспетчере.
   */
  $effect(() => {
    const unregister = hotkeys.register('app', APP_HOTKEYS);
    const onKeyDown = (event: KeyboardEvent) => {
      hotkeys.handle(event);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      unregister();
    };
  });

  /** Модальные окна поверх приложения: пока они открыты, клавиши не меняют то,
   * что за ними. Настройки и панели слоями не считаются — это разделы. */
  $effect(() => {
    hotkeys.setModalOpen(pickerOpen || updateDialogOpen);
  });
</script>

<!--
  Оболочка: на десктопе слева постоянное меню, справа — шапка с контекстом и
  содержимое. На телефоне меню нет: там прежняя шапка и нижняя навигация.
-->
<div class="flex h-full" data-mobile={mobileWindow ? 'true' : 'false'}>
  {#if !mobileWindow && !focusMode}
    <SideNav
      projectActive={projectListVisible}
      libraryActive={librariesVisible}
      notesActive={notesLibraryVisible}
      {settingsOpen}
      settingsAlert={settingsNeedsAttention}
      theme={resolvedTheme}
      collapsed={navCollapsed}
      onProject={toggleProject}
      onLibrary={toggleLibraries}
      onNotes={toggleNotesLibrary}
      onSettings={toggleSettings}
      onTheme={toggleTheme}
      onToggleCollapsed={toggleNavCollapsed}
    />
  {/if}

  <div class="flex min-h-0 min-w-0 flex-1 flex-col">
  <!--
    Строка контекста: где находится пользователь и что выбрано. В проекте
    её нет: там сверху стоит панель активной вкладки с номером, названием и путём
    книги — она и называет место работы. Скрывается в сосредоточенном чтении и в
    настройках (у них своя шапка).
  -->
  {#if !focusMode && !settingsOpen && !(projectVisible && !projectListMode)}
    <AppBar
      section={appContext.section}
      selection={appContext.selection}
      detail={appContext.detail}
      sectionIsContext={appContext.sectionIsContext}
      mobile={mobileWindow}
    >
      {#snippet leading()}
        <!--
          Возврат раздела стоит в шапке: она называет его, и здесь же находится
          выход на уровень выше. Из страницы книги — к её библиотеке, из книг
          библиотеки — к списку библиотек.
        -->
        {#if librariesVisible && libraryBookTitle}
          <Button
            variant="panel"
            class="h-auto self-stretch px-3 tablet:px-6"
            title={t('app.library.book.back')}
            ariaLabel={t('app.library.book.back')}
            testId="library-book-back"
            onclick={() => libraryPage?.closeBook()}
          >
            <Icon name="chevron-left" />
          </Button>
        {:else if librariesVisible && activeLibrary?.path && !librarySourcesOpen}
          <Button
            variant="panel"
            class="h-auto self-stretch px-3 tablet:px-6"
            title={t('app.library.libraries.toList')}
            ariaLabel={t('app.library.libraries.toList')}
            testId="library-choose"
            onclick={openLibrariesList}
          >
            <Icon name="chevron-left" />
          </Button>
        {/if}
      {/snippet}
      {#snippet trailing()}
        <!--
          Переключение «Библиотеки / Подборки»: обе части хранилища книг, но
          разные сущности. Кнопка стоит в шапке раздела, поэтому видна и в
          списке библиотек, и в книгах.
        -->
        {#if librariesVisible}
          <Button
            variant={collectionsOpen ? 'primary' : 'ghost'}
            size="sm"
            ariaPressed={collectionsOpen}
            title={t('app.library.collections.title')}
            ariaLabel={t('app.library.collections.title')}
            testId="nav-collections"
            onclick={toggleCollections}
          >
            <Icon name="layers" />
            <span class="max-tablet:hidden">{t('app.library.collections.title')}</span>
          </Button>
        {/if}
      {/snippet}
    </AppBar>
  {/if}

  <div class="relative flex min-h-0 flex-1">
  <div class="flex min-h-0 min-w-0 flex-1 flex-col">
    <div class="relative flex min-h-0 flex-1 overflow-hidden">
      <main class="flex min-w-0 flex-1">
      {#if notesLibraryVisible}
        <div class="flex min-h-0 min-w-0 flex-1">
          <NotesLibraryPage
            sets={notesLibrarySets}
            projects={registry.projects}
            projectHistory={registry.noteSetProjects}
            loading={notesLibraryLoading}
            error={notesLibraryError}
            onOpenSet={openNotesLibrarySet}
            onOpenNote={openNotesLibraryNote}
            onCreateProject={createProjectForNotes}
          />
        </div>
      {/if}
      <div class="flex min-h-0 min-w-0 flex-1" class:hidden={!projectVisible}>
        <ProjectArea
          bind:this={reader}
          project={project}
          projects={registry.projects}
          currentProjectId={registry.currentProjectId}
          listMode={projectListMode}
          {focusMode}
          onToggleFocus={() => (focusMode = !focusMode)}
          booksOpen={booksPanelOpen}
          notesOpen={notesPanelOpen}
          propertiesOpen={propertiesPanelOpen}
          searchOpen={searchPanelOpen}
          onOpenSearchPanel={openSearchPanel}
          onCloseSearch={closeSearchPanel}
          propertiesTab={propertiesTab}
          {revealAnnotationId}
          notes={notesController.items}
          noteSets={notesController.sets}
          activeSetId={notesController.setId}
          notesLoading={notesController.loading}
          hasBook={notesBookKey !== null}
          visible={projectVisible}
          selectedNoteId={selectedNoteId}
          tool={notesController.tool}
          {readerTheme}
          {readerFont}
          onChangeReaderFont={changeReaderFont}
          {palette}
          {openTabsLimit}
          onChangeReaderTheme={changeReaderTheme}
          allowedNoteTypes={currentNoteTypes}
          onToolChange={notesController.setTool}
          onSelectTab={selectTab}
          onCloseTab={removeTab}
          onDuplicateTab={duplicateCurrentTab}
          onReorderTab={reorderTab}
          onEditTabAppearance={editTabAppearance}
          onAddBook={requestAddBook}
          onAddFile={chooseBookFile}
          addBookOpen={addBookPanelOpen}
          onAddFromPanel={addBookFromPanel}
          onOpenLibrary={openLibraryFromAddPanel}
          onCloseAddBook={closeAddBookPanel}
          onOpenNotesRegistry={openNotesRegistryFromProject}
          onToggleBooks={toggleBooksPanel}
          onChangeLayout={changeProjectLayout}
          onToggleNotes={toggleNotesPanel}
          onToggleProperties={togglePropertiesPanel}
          onSelectPropertiesTab={(tab) => (propertiesTab = tab)}
          onCloseNotes={closeNotesPanel}
          onQuote={notesController.addQuote}
          onTextNote={notesController.addTextNote}
          onEditNoteText={notesController.editText}
          onShape={notesController.addShape}
          onPlaceNote={notesController.place}
          onDeleteNote={notesController.remove}
          onChangeNoteColor={notesController.recolor}
          onEditNote={notesController.editDetails}
          onGoToNote={goToNote}
          onSelectNote={selectNote}
          onSelectAnnotation={selectAnnotation}
          onSelectSet={notesController.selectSet}
          onCreateSet={notesController.createSet}
          onRenameSet={notesController.renameSet}
          onRemoveSet={notesController.removeSet}
          onTabState={handleTabState}
          onFlowingChange={(flowing) => (activeFlowing = flowing)}
          onRepointTab={requestRepoint}
          onCreateProject={createNewProject}
          onOpenProject={openProject}
          onRenameProject={renameExistingProject}
          onRemoveProject={removeExistingProject}
          onEditProjectAppearance={editExistingProjectAppearance}
          onBackToProjects={backToProjectList}
        />
      </div>
      <div class="flex min-h-0 min-w-0 flex-1" class:hidden={!librariesVisible}>
        <!--
          Страница подборок монтируется только открытой: скрытая оставалась бы
          в разметке со своими полями и мешала поискам по подписям страницы
          книги.
        -->
        {#if collectionsOpen}
          <div class="flex min-h-0 min-w-0 flex-1 flex-col">
            <CollectionsPage
              visible={librariesVisible && collectionsOpen}
              onOpenCollection={openCollectionInCatalog}
            />
          </div>
        {/if}
        <div class="flex min-h-0 min-w-0 flex-1 flex-col" class:hidden={librarySourcesOpen || collectionsOpen}>
          <LibraryPage
            bind:this={libraryPage}
            initialActiveLibrary={activeLibrary}
            visible={librariesVisible && !librarySourcesOpen && !collectionsOpen}
            collectionBooks={openCollection?.books ?? null}
            collectionName={openCollection?.name ?? null}
            onExitCollection={exitCollection}
            targetProjectName={project?.name ?? null}
            onOpenInProject={openBookInProject}
            onBookChange={(title) => (libraryBookTitle = title)}
            addTargetName={addTargetProjectName}
            addedCount={addedToProjectCount}
            onReturnToProject={returnToAddTarget}
          />
        </div>
        <div class="flex min-h-0 min-w-0 flex-1" class:hidden={!librarySourcesOpen || collectionsOpen}>
          <LibrariesPage
            onOpened={() => {
              // Библиотека открыта: показываем список книг и читаем сведения о ней.
              librarySourcesRequested = false;
              libraryOpened = true;
              void refreshActiveLibrary();
            }}
          />
        </div>
      </div>
      <!--
        Настройки — такая же страница, как остальные разделы: шапка с заголовком
        и полосой управления, меню разделов слева и прокручиваемое содержимое.
        Собственной рамки у раздела нет, поэтому он читается как часть общего
        каркаса, а не как отдельное окно поверх него.
      -->
      <div class="flex min-h-0 min-w-0 flex-1 flex-col" class:hidden={!settingsOpen}>
        <PageShell
          testId="settings-page"
          width="full"
          title={t('app.settings')}
        >
          {#snippet actions()}
            <!--
              Требование перезапуска стоит в шапке: оно относится ко всем
              настройкам, а не к разделу плагинов, и должно быть видно сразу.
              Место под значок занято постоянной обёрткой: появление сообщения
              ничего не сдвигает, а сам значок монтируется целиком и сразу в
              окончательном виде.
            -->
            <span
              class="flex h-[calc(var(--spacing)*5.5)] flex-none items-center"
              aria-live="polite"
            >
              {#if settingsNeedsAttention}
                <Badge
                  variant="warning"
                  title={t('app.store.restartRequired')}
                  testId="plugins-restart-note"
                >
                  {t('app.store.restartRequiredShort')}
                </Badge>
              {/if}
            </span>
            <Button
              variant="secondary"
              size="icon"
              title={t('app.settings.close')}
              ariaLabel={t('app.settings.close')}
              onclick={closeSettings}
            >
              <Icon name="close" />
            </Button>
          {/snippet}

          {#snippet controls()}
            <div
              class="flex w-full min-w-0 flex-wrap items-center gap-2"
              role="navigation"
              aria-label={t('app.settings.sections')}
            >
              <Button
                variant={settingsSection === 'general' ? 'primary' : 'ghost'}
                ariaPressed={settingsSection === 'general'}
                testId="settings-section-general"
                onclick={() => selectSettingsSection('general')}
              >
                {t('app.settings.general')}
              </Button>
              <Button
                variant={settingsSection === 'system' ? 'primary' : 'ghost'}
                ariaPressed={settingsSection === 'system'}
                testId="settings-section-system"
                onclick={() => selectSettingsSection('system')}
              >
                {t('app.settings.updates')}
              </Button>
            </div>
          {/snippet}

          <div class="flex min-h-0 min-w-0 flex-1 flex-col" class:hidden={settingsSection !== 'general'}>
            <SettingsPage
              initialDeclarations={initialSettings.declarations}
              initialError={initialSettings.error}
            />
          </div>
          <div class="flex min-h-0 min-w-0 flex-1 flex-col" class:hidden={settingsSection !== 'system'}>
            <StorePage
              initialPlugins={initialStore.plugins}
              initialStores={initialStore.stores}
              initialError={initialStore.error}
              initialPending={initialStore.activationPending}
              initialUpdate={initialUpdate.status}
              initialPluginUpdates={updatePlugins}
              onPendingChange={(pending) => (settingsNeedsAttention = pending)}
            />
          </div>
        </PageShell>
      </div>
    </main>
    </div>
  </div>

  <ProjectPickerDialog
    open={pickerOpen}
    projects={registry.projects}
    onSelect={pickProject}
    onCreate={createProjectAndOpen}
    onOpenChange={(value) => {
      if (!value) {
        closeProjectPicker();
      }
    }}
  />

  <UpdateDialog
    bind:open={updateDialogOpen}
    core={updateCore}
    plugins={updatePlugins}
    currentVersion={updateCurrentVersion}
    busy={updateBusy}
    error={updateError}
    done={updateDone}
    onApply={applyUpdates}
    onLater={closeUpdateDialog}
    onSkip={skipUpdateVersion}
    onRestart={restartAfterUpdates}
  />
  </div>

  <!--
    Нижняя навигация телефона: разделы и служебные действия (тема, настройки)
    прижаты к нижнему краю и удобны пальцу. Меню в верхней панели на
    телефоне не рисуется: активна ровно одна компоновка, разметка не дублируется.
    Скрывается в сосредоточенном чтении и в полноэкранных настройках — там своя
    шапка с закрытием.
  -->
  {#if mobileWindow && !focusMode && !settingsOpen}
    <div class="flex-none" data-testid="mobile-nav-slot">
      <SectionNav
        projectActive={projectListVisible}
        libraryActive={librariesVisible}
        notesActive={notesLibraryVisible}
        {settingsOpen}
        settingsAlert={settingsNeedsAttention}
        theme={resolvedTheme}
        mobile
        onProject={toggleProject}
        onLibrary={toggleLibraries}
        onNotes={toggleNotesLibrary}
        onSettings={toggleSettings}
        onTheme={toggleTheme}
      />
    </div>
  {/if}
  </div>
</div>
