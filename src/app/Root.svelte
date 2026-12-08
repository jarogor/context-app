<script lang="ts">
  import App from './App.svelte';
  import BootstrapLoading from '../features/lifecycle/BootstrapLoading.svelte';
  import BootstrapError from '../features/lifecycle/BootstrapError.svelte';
  import {
    loadBootstrap,
    type ActiveLibrary,
    type AppearanceBootstrap,
    type SettingsBootstrap,
    type StoreBootstrap,
  } from '../features/lifecycle/bootstrap';
  import type { UpdateBootstrap } from '../features/update/update';
  import { normalizeRegistry } from '../features/project/project-registry';
  import { DEFAULT_OPEN_TABS_LIMIT, DEFAULT_PANE_LIMIT } from '../features/project/project';
  import { DEFAULT_OPEN_LAST_PROJECT } from '../features/project/open-last-project';
  import { DEFAULT_PALETTE, DEFAULT_READER_FONT, DEFAULT_READER_THEME } from '@context/ui';
  import {
    DEFAULT_INTERFACE_MODE,
    DEFAULT_INTERFACE_SCALE,
  } from '../features/appearance/interface-mode';
  import { DEFAULT_LOCALE } from '@context/i18n';

  /** Фаза начальной загрузки приложения. */
  type Phase = 'boot' | 'ready' | 'error';

  /** Текущая фаза: загрузка, готовность или ошибка загрузки. */
  let phase = $state<Phase>('boot');

  /** Сообщение об ошибке загрузки. */
  let bootstrapError = $state<string | null>(null);

  /** Снимок реестра проектов, переданный оболочке при запуске. */
  let initialRegistry: unknown = $state(null);

  /** Сведения об активной библиотеке, переданные оболочке при запуске. */
  let initialLibrary: ActiveLibrary | null = $state(null);

  /** Оформление, применённое до первого рендера. */
  let initialAppearance: AppearanceBootstrap = $state({
    theme: 'system',
    palette: DEFAULT_PALETTE,
    readerTheme: DEFAULT_READER_THEME,
    readerFont: DEFAULT_READER_FONT,
    locale: DEFAULT_LOCALE,
    interfaceMode: DEFAULT_INTERFACE_MODE,
    interfaceScale: DEFAULT_INTERFACE_SCALE,
  });

  /** Декларации настроек, загруженные до первого рендера. */
  let initialSettings: SettingsBootstrap = $state({ declarations: [], error: '' });

  /** Каталог плагинов и сторов, загруженный до первого рендера. */
  let initialStore: StoreBootstrap = $state({
    plugins: [],
    stores: [],
    activationPending: false,
    error: '',
  });

  /** Лимит открытых вкладок проекта, загруженный до первого рендера. */
  let initialOpenTabsLimit = $state(DEFAULT_OPEN_TABS_LIMIT);

  /** Предел областей раскладки, загруженный до первого рендера. */
  let initialPaneLimit = $state(DEFAULT_PANE_LIMIT);

  /** Открывать ли последний проект при запуске, загруженное до первого рендера. */
  let openLastProject = $state(DEFAULT_OPEN_LAST_PROJECT);

  /** Состояние обновлений, загруженное до первого рендера. */
  let initialUpdate: UpdateBootstrap = $state({ status: null, error: '' });

  /** Счётчик повторных попыток: перезапускает эффект загрузки. */
  let attempt = $state(0);

  /** Повторная попытка начальной загрузки после ошибки. */
  function retry() {
    phase = 'boot';
    bootstrapError = null;
    attempt += 1;
  }

  // Загрузка состояния до показа оболочки: оболочка монтируется только при
  // `phase === 'ready'`, поэтому первый её рендер уже содержит список
  // проектов. Эффект зависит от `attempt`, что позволяет повторить загрузку.
  $effect(() => {
    void attempt;
    if (phase !== 'boot') {
      return;
    }
    let active = true;
    void (async () => {
      try {
        const state = await loadBootstrap();
        if (!active) {
          return;
        }
        initialRegistry = state.registry;
        initialLibrary = state.activeLibrary;
        initialAppearance = state.appearance;
        initialSettings = state.settings;
        initialStore = state.store;
        initialOpenTabsLimit = state.openTabsLimit;
        initialPaneLimit = state.paneLimit;
        openLastProject = state.openLastProject;
        initialUpdate = state.update;
        phase = 'ready';
      } catch (error) {
        if (!active) {
          return;
        }
        bootstrapError = String(error);
        phase = 'error';
      }
    })();
    return () => {
      active = false;
    };
  });

  /** Реестр начального состояния для оболочки.
   *
   * Текущий проект восстанавливается только по настройке: по умолчанию
   * пользователь выбирает проект сам.
   */
  const registry = $derived(normalizeRegistry(initialRegistry, { openLastProject }));
</script>

{#if phase === 'ready'}
  <App
    initialRegistry={registry}
    initialLibrary={initialLibrary}
    initialAppearance={initialAppearance}
    initialSettings={initialSettings}
    initialStore={initialStore}
    initialOpenTabsLimit={initialOpenTabsLimit}
    initialPaneLimit={initialPaneLimit}
    initialUpdate={initialUpdate}
  />
{:else if phase === 'error'}
  <BootstrapError error={bootstrapError} onRetry={retry} />
{:else}
  <BootstrapLoading />
{/if}
