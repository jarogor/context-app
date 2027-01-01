<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { Badge, Button, Icon, PageShell } from '@context/ui';
  import AppBar from './AppBar.svelte';
  import SectionNav from './SectionNav.svelte';
  import SideNav from './SideNav.svelte';
  import SettingsPage from '../features/settings/SettingsPage.svelte';
  import StorePage from '../features/store/StorePage.svelte';
  import LibraryPage from '../features/library/LibraryPage.svelte';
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
    setTabNoteSet,
    updateTab,
    activeTab,
    type BookRef,
    type TabAppearancePatch,
  } from '../features/project/project';
  import {
    activateProjectPane,
    addProjectPane,
    currentProject,
    createProject,
    removeProject,
    removeProjectPane,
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
  import type { ActiveLibraryEntry } from '../features/library/library-history';
  import { LIBRARY_COLOR_SWATCHES } from '../features/library/library-appearance';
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
  import {
    DEFAULT_PANE_LIMIT,
    normalizeOpenTabsLimit,
    normalizePaneLimit,
    type PaneDirection,
    type ProjectLayout,
  } from '../features/project/project';
  import { openTabsLimitFromSettingsEvent } from '../features/project/open-tabs-limit';
  import { paneLimitFromSettingsEvent } from '../features/project/pane-limit';
  import { invokeCommand, listenEvent, openDialog } from '../shared/app-bridge';
  import { hotkeys } from '../features/hotkeys';
  import { dismissTopLayer } from '../features/hotkeys/dismiss-layer';
  import { modeForWidth, NARROW_MAX_WIDTH } from '../shared/breakpoints';
  import { activeLibrary as fetchActiveLibrary } from '../shared/base-plugin';
  import { lastSegment } from '../shared/path';
  import {
    applyAppReaderFont,
    applyAppReaderTheme,
    applyAppThemeTracked,
    INTERFACE_SETTINGS_SECTION,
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
    DEFAULT_READER_FONT,
    DEFAULT_READER_THEME,
    normalizeReaderFontId,
    normalizeReaderThemeId,
    normalizeThemePreference,
    oppositeTheme,
    resolveTheme,
    type ReaderFontId,
    type ReaderThemeId,
    type ResolvedTheme,
    type ThemePreference,
  } from '@context/ui';

  interface Props {
    initialRegistry: ProjectRegistry;
    initialLibrary: ActiveLibrary | null;
    initialAppearance: AppearanceBootstrap;
    initialSettings: SettingsBootstrap;
    initialStore: StoreBootstrap;
    initialOpenTabsLimit: number;
    initialPaneLimit?: number;
    initialUpdate?: UpdateBootstrap;
  }

  let {
    initialRegistry,
    initialLibrary,
    initialAppearance,
    initialSettings,
    initialStore,
    initialOpenTabsLimit,
    initialPaneLimit = DEFAULT_PANE_LIMIT,
    initialUpdate = { status: null, error: '' },
  }: Props = $props();

  type SettingsSection = 'general' | 'system';


  let settingsOpen = $state(false);

  let settingsSection = $state<SettingsSection>('general');

  let settingsDirty = $state(false);

  let settingsPage: { save: () => void } | undefined = $state();

  let librariesOpen = $state(false);

  let notesLibraryOpen = $state(false);

  let notesLibrarySets: NoteSet[] = $state([]);

  let notesLibraryError: string = $state('');

  let notesLibraryLoading = $state(false);

  let notesLibraryLoaded = $state(false);

  let notesLibraryLoadToken = 0;

  let pendingNoteTarget: { bookKey: string; setId: string; noteId: string | null } | null =
    $state(null);

  let mobileWindow = $state(false);

  const NAV_COLLAPSED_KEY = 'context.nav-collapsed';

  function readCollapsedPreference(): boolean {
    try {
      return localStorage.getItem(NAV_COLLAPSED_KEY) === 'true';
    } catch {
      return false;
    }
  }

  let navCollapsed = $state(readCollapsedPreference());

  function toggleNavCollapsed(): void {
    navCollapsed = !navCollapsed;
    try {
      localStorage.setItem(NAV_COLLAPSED_KEY, String(navCollapsed));
    } catch {
    }
  }


  let updateDialogOpen = $state(false);

  let updateCore: AvailableCore | null = $state(null);

  let updatePlugins: PluginUpdate[] = $state([]);

  let updateCurrentVersion = $state(untrack(() => initialUpdate.status?.current_version ?? ''));

  let updateBusy = $state(false);

  let updateError = $state('');

  let updateDone = $state(false);

  let updateCoreApplied = $state(false);

  let updateStartupChecked = false;

  let activeLibrary: ActiveLibrary | null = $state(untrack(() => initialLibrary));

  let libraryBookTitle: string | null = $state(null);

  let libraryContext = $state<ActiveLibraryEntry | null>(null);

  let projectOpen = $state(true);

  let focusMode = $state(false);

  let pickerOpen = $state(false);

  let pendingBook: { path: string; title: string; format: string } | null = null;

  let booksPanelOpen = $state(true);

  let notesPanelOpen = $state(false);

  let propertiesPanelOpen = $state(false);

  let searchPanelOpen = $state(false);

  let addTargetProjectId: string | null = $state(null);

  let addedToProjectCount = $state(0);

  let addBookPanelOpen = $state(false);

  let propertiesTab: PropertiesTabId | null = $state(null);

  let revealAnnotationId: string | null = $state(null);

  let selectedNoteId: string | null = $state(null);

  let notesRevision = $state(0);

  let themePreference = $state<ThemePreference>(
    untrack(() => normalizeThemePreference(initialAppearance.theme)),
  );


  let readerTheme = $state<ReaderThemeId>(
    untrack(() => normalizeReaderThemeId(initialAppearance.readerTheme ?? DEFAULT_READER_THEME)),
  );

  let readerFont = $state<ReaderFontId>(
    untrack(() => normalizeReaderFontId(initialAppearance.readerFont ?? DEFAULT_READER_FONT)),
  );

  let openTabsLimit = $state(untrack(() => normalizeOpenTabsLimit(initialOpenTabsLimit)));

  let paneLimit = $state(untrack(() => normalizePaneLimit(initialPaneLimit)));

  let interfaceMode = $state<InterfaceMode>(untrack(() => initialAppearance.interfaceMode ?? 'auto'));

  let interfaceScale = $state<number>(untrack(() => initialAppearance.interfaceScale ?? 100));

  function syncMobileMode(narrow: boolean): void {
    mobileWindow = (interfaceMode === 'auto' ? modeForWidth(narrow) : interfaceMode) === 'tablet';
  }

  let systemPrefersDark = $state(
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false,
  );

  const resolvedTheme: ResolvedTheme = $derived(resolveTheme(themePreference, systemPrefersDark));

  let reader:
    | {
        goto: (note: Note) => void;
        selectAnnotation?: (annotationId: string) => void;
        closeBookSearch?: () => void;
      }
    | undefined = $state();

  let registry: ProjectRegistry = $state(untrack(() => initialRegistry));

  const project = $derived(currentProject(registry));

  const currentTab = $derived(
    project ? activeTab({ tabs: project.tabs, activeTabId: project.activeTabId }) : null,
  );

  const notesBookKey = $derived.by(() => {
    const tab = currentTab;
    return tab ? bookKey(tab.path) : null;
  });

  let activeFlowing = $state(false);

  const currentNoteTypes: readonly NoteType[] = $derived.by(() => {
    const tab = currentTab;
    return allowedNoteTypes(tab !== null && !activeFlowing);
  });

  const notesController = createNotesController(
    () => notesBookKey,
    () => currentNoteTypes,
    () => currentTab?.title ?? '',
    (setId) => rememberShownSetProject(setId),
    () => currentTab?.noteSetId ?? null,
    (setId) => rememberTabNoteSet(setId),
  );

  function rememberTabNoteSet(setId: string | null) {
    const id = currentTab?.id;
    if (!id) {
      return;
    }
    registry = updateCurrentProjectTabs(registry, (current) =>
      setTabNoteSet(current, id, setId ?? undefined),
    );
  }

  let repointTabId: string | null = $state(null);

  let libraryPage:
    | {
        resetBook: () => void;
        closeBook: () => void;
        showDetails: () => void;
        openSwitcherFromHeader: () => void;
      }
    | undefined = $state();

  const projectVisible = $derived(projectOpen && !settingsOpen && !librariesOpen && !notesLibraryOpen);

  const projectSectionActive = $derived(projectVisible);

  const librariesVisible = $derived(librariesOpen && !settingsOpen && !notesLibraryOpen);

  const notesLibraryVisible = $derived(notesLibraryOpen && !settingsOpen && !librariesOpen);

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

  const appContext = $derived.by(() => {
    if (librariesVisible) {
      return {
        section: libraryContext?.label ?? sectionTitle,
        selection: libraryBookTitle,
        detail: null,
        sectionIsContext: false,
      };
    }
    return { section: sectionTitle, selection: null, detail: null, sectionIsContext: true };
  });

  const libraryColor = $derived(
    libraryContext?.color ? LIBRARY_COLOR_SWATCHES[libraryContext.color] : undefined,
  );

  let settingsNeedsAttention = $state(untrack(() => initialStore.activationPending));

  function toggleSettings() {
    settingsOpen = !settingsOpen;
  }

  function closeSettings() {
    settingsOpen = false;
  }

  function dismissTop(): boolean {

    if (settingsOpen) {
      closeSettings();
      return true;
    }
    return dismissTopLayer();
  }

  function toggleLibraries() {
    settingsOpen = false;
    notesLibraryOpen = false;
    librariesOpen = true;
    clearAddTarget();
    libraryPage?.resetBook();
  }

  function toggleNotesLibrary() {
    settingsOpen = false;
    librariesOpen = false;
    clearAddTarget();
    notesLibraryOpen = true;
    void ensureNotesLibrary();
  }

  function ensureNotesLibrary() {
    if (notesLibraryLoaded || notesLibraryLoading) {
      return;
    }
    void loadNotesLibrary();
  }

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

  function toggleProject() {
    settingsOpen = false;
    librariesOpen = false;
    notesLibraryOpen = false;
    clearAddTarget();
    projectOpen = true;
  }

  function selectSettingsSection(section: SettingsSection) {
    settingsSection = section;
  }

  async function saveAppearance(values: Record<string, unknown>) {
    try {
      await saveSettingsValues(INTERFACE_SETTINGS_SECTION, values);
    } catch (error) {
      void logEvent({
        message: `Оформление не сохранено: ${String(error)}`,
        severity: 'error',
        source: 'core',
      }).catch(() => undefined);
    }
  }

  function toggleTheme() {
    const next = oppositeTheme(resolvedTheme);
    themePreference = next;
    applyAppThemeTracked(next);
    persistBootAppearance({ theme: next });
    void saveAppearance({ [THEME_SETTING_KEY]: next });
  }

  function changeReaderTheme(theme: ReaderThemeId) {
    const next = normalizeReaderThemeId(theme);
    if (next === readerTheme) {
      return;
    }
    readerTheme = next;
    applyAppReaderTheme(next);
    void saveAppearance({ [READER_THEME_SETTING_KEY]: next });
  }

  function changeReaderFont(font: ReaderFontId) {
    const next = normalizeReaderFontId(font);
    if (next === readerFont) {
      return;
    }
    readerFont = next;
    applyAppReaderFont(next);
    void saveAppearance({ [READER_FONT_SETTING_KEY]: next });
  }

  function selectTab(id: string) {
    const projectId = registry.currentProjectId;
    if (!projectId) {
      return;
    }
    flushPendingTabStates();
    registry = activateProjectPane(registry, projectId, id, paneLimit);
  }

  function removeTab(id: string) {
    flushPendingTabStates();
    const inLayout = (project?.paneTabIds ?? []).includes(id);
    registry = updateCurrentProjectTabs(registry, (state) => closeTab(state, id));
    const projectId = registry.currentProjectId;
    if (projectId && inLayout) {
      registry = removeProjectPane(registry, projectId, id);
    }
  }

  function duplicateCurrentTab(id: string) {
    registry = updateCurrentProjectTabs(registry, (state) => duplicateTab(state, id, openTabsLimit));
  }

  function reorderTab(id: string, toIndex: number) {
    registry = updateCurrentProjectTabs(registry, (state) => moveTab(state, id, toIndex));
  }

  function changeProjectLayout(layout: ProjectLayout) {
    const id = registry.currentProjectId;
    if (!id) {
      return;
    }
    flushPendingTabStates();
    registry = setProjectLayout(registry, id, layout);
  }

  function addTabPane(id: string, direction: PaneDirection) {
    const projectId = registry.currentProjectId;
    if (!projectId) {
      return;
    }
    flushPendingTabStates();
    registry = addProjectPane(registry, projectId, id, direction, paneLimit);
  }

  function removeTabPane(id: string) {
    const projectId = registry.currentProjectId;
    if (!projectId) {
      return;
    }
    flushPendingTabStates();
    registry = removeProjectPane(registry, projectId, id);
  }

  let pendingTabStates = new Map<string, { zoom: number; position: number }>();
  let pendingTabTimer: ReturnType<typeof setTimeout> | null = null;

  function handleTabState(id: string, state: { zoom: number; position: number }) {
    const projectId = registry.currentProjectId;
    if (!projectId) {
      return;
    }
    pendingTabStates.set(`${projectId}\u0000${id}`, state);
    if (pendingTabTimer !== null) {
      clearTimeout(pendingTabTimer);
    }
    pendingTabTimer = setTimeout(flushPendingTabStates, 250);
  }

  function flushPendingTabStates() {
    if (pendingTabTimer !== null) {
      clearTimeout(pendingTabTimer);
      pendingTabTimer = null;
    }
    if (pendingTabStates.size === 0) {
      return;
    }
    const pending = pendingTabStates;
    pendingTabStates = new Map();
    let next = registry;
    for (const [key, state] of pending) {
      const separator = key.indexOf('\u0000');
      const projectId = key.slice(0, separator);
      const tabId = key.slice(separator + 1);
      const projectRecord = next.projects.find((item) => item.id === projectId);
      const tabRecord = projectRecord?.tabs.find((item) => item.id === tabId);
      if (!tabRecord || (tabRecord.zoom === state.zoom && tabRecord.position === state.position)) {
        continue;
      }
      next = updateProjectTabs(next, projectId, (current) => updateTab(current, tabId, state));
    }
    if (next !== registry) {
      registry = next;
    }
  }

  function editTabAppearance(id: string, patch: TabAppearancePatch) {
    registry = updateCurrentProjectTabs(registry, (current) =>
      applyTabAppearance(current, id, patch),
    );
  }

  function toggleBooksPanel() {
    booksPanelOpen = !booksPanelOpen;
    if (booksPanelOpen) {
      addBookPanelOpen = false;
    }
  }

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

  function closeSearchPanel() {
    searchPanelOpen = false;
    reader?.closeBookSearch?.();
  }

  function toggleNotesPanel() {
    if (notesPanelOpen) {
      notesPanelOpen = false;
      return;
    }
    openNotesPanel();
  }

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

  function openNotesPanel() {
    showNotesPanel();
    void notesController.load();
  }

  function togglePropertiesPanel() {
    propertiesPanelOpen = !propertiesPanelOpen;
    if (propertiesPanelOpen) {
      notesPanelOpen = false;
      if (searchPanelOpen) {
        searchPanelOpen = false;
        reader?.closeBookSearch?.();
      }
    }
  }

  function closeNotesPanel() {
    notesPanelOpen = false;
  }

  function goToNote(note: Note) {
    selectedNoteId = note.id;
    reader?.goto(note);
  }

  function selectNote(noteId: string) {
    selectedNoteId = noteId;
    openNotesPanel();
  }

  function selectAnnotation(annotationId: string) {
    revealAnnotationId = annotationId;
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

  function createNewProject(name: string) {
    flushPendingTabStates();
    registry = createProject(registry, name);
  }

  function openProject(id: string) {
    flushPendingTabStates();
    registry = selectProject(registry, id);
  }

  function renameExistingProject(id: string, name: string) {
    registry = renameProject(registry, id, name);
  }

  function editExistingProjectAppearance(id: string, patch: ProjectAppearancePatch) {
    registry = applyProjectAppearance(registry, id, patch);
  }

  function removeExistingProject(id: string) {
    flushPendingTabStates();
    registry = removeProject(registry, id);
  }

  function requestAddBook() {
    showAddBookPanel();
  }

  function showAddBookPanel() {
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

  function closeAddBookPanel() {
    addBookPanelOpen = false;
  }

  function openNotesRegistryFromProject() {
    notesLibraryOpen = true;
    librariesOpen = false;
    settingsOpen = false;
    void ensureNotesLibrary();
  }

  function openLibraryFromAddPanel() {
    addBookPanelOpen = false;
    addTargetProjectId = registry.currentProjectId;
    addedToProjectCount = 0;
    projectOpen = false;
    settingsOpen = false;
    notesLibraryOpen = false;
    librariesOpen = true;
  }

  const addTargetProjectName = $derived(
    registry.projects.find((item) => item.id === addTargetProjectId)?.name ?? null,
  );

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

  function returnToAddTarget() {
    const projectId = addTargetProjectId;
    addTargetProjectId = null;
    if (!projectId) {
      return;
    }
    registry = selectProject(registry, projectId);
    showProjectArea();
  }

  function clearAddTarget() {
    addTargetProjectId = null;
    addedToProjectCount = 0;
  }

  function requestRepoint(tabId: string) {
    repointTabId = tabId;
    void chooseBookFile();
  }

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
    pendingBook = book;
    pickerOpen = true;
    return false;
  }

  function showProjectArea() {
    projectOpen = true;
    settingsOpen = false;
    librariesOpen = false;
    notesLibraryOpen = false;
  }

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

  function fileName(path: string): string {
    return lastSegment(path, { stripExt: true });
  }

  function openBookInProject(value: { path: string; title: string; format: string }) {
    if (!value.path) {
      return;
    }
    const book = {
      path: value.path,
      title: value.title || fileName(value.path),
      format: value.format || formatFromPath(value.path),
    };
    if (addBookToProjectFromLibrary(book)) {
      return;
    }
    if (placeBook(book)) {
      showProjectArea();
    }
  }

  function openNotesLibrarySet(set: NoteSet, projectId: string) {
    openNotesSetInProject(set, null, projectId);
  }

  function createProjectForNotes(set: NoteSet, name: string) {
    registry = createProject(registry, name);
    const id = registry.currentProjectId;
    if (id) {
      openNotesSetInProject(set, null, id);
    }
  }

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
    notesController.rememberActiveSet(key, set.id);
    pendingNoteTarget = { bookKey: key, setId: set.id, noteId };
    showNotesPanel();
    booksPanelOpen = false;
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

  function rememberShownSetProject(setId: string) {
    if (!project) {
      return;
    }
    registry = rememberSetProject(registry, setId, project.id);
  }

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

  function closeProjectPicker() {
    pickerOpen = false;
    pendingBook = null;
  }

  async function checkUpdates(manual: boolean) {
    try {
      const [core, plugins] = await Promise.all([
        checkCoreUpdate(),
        listPluginUpdates().catch(() => ({ updates: [], errors: [] })),
      ]);
      updateCore = core.core;
      updatePlugins = plugins.updates;
      updateCurrentVersion = core.core?.current_version ?? updateCurrentVersion;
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

  function closeUpdateDialog() {
    if (updateCoreApplied) {
      void restartAfterUpdates();
      return;
    }
    updateDialogOpen = false;
    updateDone = false;
    updateError = '';
  }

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
    const mobileQuery = window.matchMedia(NARROW_MAX_WIDTH);
    syncMobileMode(mobileQuery.matches);
    const onMobileChange = (event: MediaQueryListEvent) => {
      if (interfaceMode === 'auto') {
        syncMobileMode(event.matches);
        applyInterfaceMode(modeForWidth(event.matches));
      }
    };
    mobileQuery.addEventListener('change', onMobileChange);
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
          activeLibrary = null;
          void refreshActiveLibrary();
        }
      });
      unlistenNotes = await listenEvent('notes:changed', () => {
        notesRevision += 1;
        notesController.markChanged();
      });
      unlistenSettings = await listenEvent('settings:changed', (value) => {
        const theme = themeFromSettingsEvent(value);
        if (theme !== null && theme !== themePreference) {
          themePreference = theme;
          applyAppThemeTracked(theme);
        }
        if (theme !== null) {
          persistBootAppearance({
            theme: theme ?? themePreference,
          });
        }
        const nextReaderTheme = readerThemeFromSettingsEvent(value);
        if (nextReaderTheme !== null && nextReaderTheme !== readerTheme) {
          readerTheme = nextReaderTheme;
          applyAppReaderTheme(nextReaderTheme);
        }
        const nextReaderFont = readerFontFromSettingsEvent(value);
        if (nextReaderFont !== null && nextReaderFont !== readerFont) {
          readerFont = nextReaderFont;
          applyAppReaderFont(nextReaderFont);
        }
        const nextOpenTabsLimit = openTabsLimitFromSettingsEvent(value);
        if (nextOpenTabsLimit !== null && nextOpenTabsLimit !== openTabsLimit) {
          openTabsLimit = nextOpenTabsLimit;
        }
        const nextPaneLimit = paneLimitFromSettingsEvent(value);
        if (nextPaneLimit !== null && nextPaneLimit !== paneLimit) {
          paneLimit = nextPaneLimit;
        }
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
        const nextInterfaceScale = interfaceScaleFromSettingsEvent(value);
        if (nextInterfaceScale !== null && nextInterfaceScale !== interfaceScale) {
          interfaceScale = nextInterfaceScale;
          applyInterfaceScale(nextInterfaceScale);
        }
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

  $effect(() => {
    void registry;
    const timer = setTimeout(() => {
      void saveRegistry($state.snapshot(registry));
    }, 300);
    return () => clearTimeout(timer);
  });

  async function saveRegistry(snapshot: ProjectRegistry) {
    try {
      await invokeCommand('save_projects', { projects: serializeRegistry(snapshot) });
    } catch (error) {
      void logEvent({
        message: `Реестр проектов не сохранён: ${String(error)}`,
        severity: 'error',
        source: 'core',
      }).catch(() => undefined);
    }
  }

  function hotkeyProjectSection() {
    toggleProject();
  }

  function hotkeyTheme() {
    toggleTheme();
  }

  const APP_HOTKEYS = {
    'app.section.project': hotkeyProjectSection,
    'app.section.library': toggleLibraries,
    'app.section.notes': toggleNotesLibrary,
    'app.settings': toggleSettings,
    'app.theme': hotkeyTheme,
    'app.dismiss': dismissTop,
  } as const;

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

  $effect(() => {
    hotkeys.setModalOpen(pickerOpen || updateDialogOpen);
  });
</script>


<div class="flex h-full" data-mobile={mobileWindow ? 'true' : 'false'}>
  {#if !mobileWindow && !focusMode}
    <SideNav
      projectActive={projectSectionActive}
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
  
  {#if !focusMode && !settingsOpen && !projectVisible}
    <AppBar
      section={appContext.section}
      selection={appContext.selection}
      detail={appContext.detail}
      sectionIsContext={appContext.sectionIsContext}
      mobile={mobileWindow}
      sectionIcon={librariesVisible && libraryBookTitle
        ? (libraryContext?.icon ?? 'library')
        : notesLibraryVisible
          ? 'note'
          : (libraryContext?.icon ?? 'library')}
      sectionColor={librariesVisible ? libraryColor : undefined}
      onSection={
        librariesVisible && libraryContext && !libraryBookTitle
          ? () => libraryPage?.openSwitcherFromHeader()
          : undefined
      }
      sectionActionLabel={t('app.library.switcher.open')}
      showLeading={librariesVisible && Boolean(libraryBookTitle)}
    >
      {#snippet leading()}
        
        <Button
          variant="ghost"
          class="h-auto self-stretch px-3"
          title={t('app.library.book.back')}
          ariaLabel={t('app.library.book.back')}
          testId="library-book-back"
          onclick={() => libraryPage?.closeBook()}
        >
          <Icon name="chevron-left" />
        </Button>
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
          notesRevision={notesRevision}
          notesLoading={notesController.loading}
          hasBook={notesBookKey !== null}
          visible={projectVisible}
          selectedNoteId={selectedNoteId}
          {readerTheme}
          {readerFont}
          onChangeReaderFont={changeReaderFont}
          {openTabsLimit}
          {paneLimit}
          onAddPane={addTabPane}
          onRemovePane={removeTabPane}
          onChangeReaderTheme={changeReaderTheme}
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
        />
      </div>
      <div class="flex min-h-0 min-w-0 flex-1" class:hidden={!librariesVisible}>
        <div class="flex min-h-0 min-w-0 flex-1 flex-col">
          <LibraryPage
            bind:this={libraryPage}
            initialActiveLibrary={activeLibrary}
            visible={librariesVisible}
            targetProjectName={project?.name ?? null}
            onOpenInProject={openBookInProject}
            onBookChange={(title) => (libraryBookTitle = title)}
            onActiveLibrary={(entry) => (libraryContext = entry)}
            addTargetName={addTargetProjectName}
            addedCount={addedToProjectCount}
            onReturnToProject={returnToAddTarget}
          />
        </div>
      </div>
      
      <div class="flex min-h-0 min-w-0 flex-1 flex-col" class:hidden={!settingsOpen}>
        <PageShell
          testId="settings-page"
          width="full"
          title={t('app.settings')}
        >
          {#snippet actions()}
            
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
            
            {#if settingsSection === 'general'}
              <Button
                variant="primary"
                disabled={!settingsDirty}
                testId="settings-save"
                onclick={() => settingsPage?.save()}
              >
                {t('app.action.save')}
              </Button>
            {/if}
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
              bind:this={settingsPage}
              onDirtyChange={(value) => (settingsDirty = value)}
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

  
  {#if mobileWindow && !focusMode && !settingsOpen}
    <div class="flex-none" data-testid="mobile-nav-slot">
      <SectionNav
        projectActive={projectSectionActive}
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
