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
  import { DEFAULT_READER_FONT, DEFAULT_READER_THEME } from '@context/ui';
  import {
    DEFAULT_INTERFACE_MODE,
    DEFAULT_INTERFACE_SCALE,
  } from '../features/appearance/interface-mode';
  import { DEFAULT_LOCALE } from '@context/i18n';

  type Phase = 'boot' | 'ready' | 'error';

  let phase = $state<Phase>('boot');

  let bootstrapError = $state<string | null>(null);

  let initialRegistry: unknown = $state(null);

  let initialLibrary: ActiveLibrary | null = $state(null);

  let initialAppearance: AppearanceBootstrap = $state({
    theme: 'system',
    readerTheme: DEFAULT_READER_THEME,
    readerFont: DEFAULT_READER_FONT,
    locale: DEFAULT_LOCALE,
    interfaceMode: DEFAULT_INTERFACE_MODE,
    interfaceScale: DEFAULT_INTERFACE_SCALE,
  });

  let initialSettings: SettingsBootstrap = $state({ declarations: [], error: '' });

  let initialStore: StoreBootstrap = $state({
    plugins: [],
    stores: [],
    activationPending: false,
    error: '',
  });

  let initialOpenTabsLimit = $state(DEFAULT_OPEN_TABS_LIMIT);

  let initialPaneLimit = $state(DEFAULT_PANE_LIMIT);

  let openLastProject = $state(DEFAULT_OPEN_LAST_PROJECT);

  let initialUpdate: UpdateBootstrap = $state({ status: null, error: '' });

  let attempt = $state(0);

  function retry() {
    phase = 'boot';
    bootstrapError = null;
    attempt += 1;
  }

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
