<script lang="ts">
  import { t } from '@context/i18n';
  import { onMount, untrack } from 'svelte';
  import {
    Badge,
    Button,
    Card,
    Checkbox,
    ErrorToast,
    Icon,
    IconButton,
    SectionHeading,
    createAsyncState,
  } from '@context/ui';
  import { listenEvent, openDialog } from '../../shared/app-bridge';
  import AppInfoPage from '../settings/AppInfoPage.svelte';
  import SourceEditor from './SourceEditor.svelte';
  import {
    addStore as addStoreEntry,
    installPluginFromFile,
    listPluginUpdates,
    loadActivationPending,
    loadStoreCatalog,
    removeStore as removeStoreEntry,
    resetPluginSource,
    setPluginEnabled,
    uninstallPlugin,
    updatePluginFromStore,
    type PluginEntry,
    type PluginUpdate,
    type Store,
  } from './plugin-store';
  import {
    applyCoreUpdate,
    checkCoreUpdate,
    clearUpdateSource,
    loadUpdateStatus,
    quitForCoreUpdate,
    saveCheckOnStartup,
    saveUpdateSource,
    type AvailableCore,
    type UpdateStatus,
  } from '../update/update';

  interface Props {
    onPendingChange?: (pending: boolean) => void;
    initialPlugins?: PluginEntry[];
    initialStores?: Store[];
    initialPending?: boolean;
    initialError?: string;
    initialUpdate?: UpdateStatus | null;
    initialPluginUpdates?: PluginUpdate[];
  }

  let {
    onPendingChange,
    initialPlugins,
    initialStores,
    initialPending,
    initialError,
    initialUpdate = null,
    initialPluginUpdates = [],
  }: Props = $props();

  let plugins: PluginEntry[] = $state(untrack(() => initialPlugins ?? []));

  let stores: Store[] = $state(untrack(() => initialStores ?? []));

  let updateStatus: UpdateStatus | null = $state(untrack(() => initialUpdate));

  let checkOnStartup = $state(untrack(() => initialUpdate?.config.check_on_startup ?? true));

  let availableCore: AvailableCore | null = $state(null);

  let coreSource = $state('');

  let coreReady = $state(false);

  let pluginUpdates: PluginUpdate[] = $state(untrack(() => initialPluginUpdates));

  let appMessage = $state('');

  let pluginsMessage = $state('');

  let appErrors: string[] = $state([]);

  let pluginErrors: string[] = $state([]);

  let installing = $state(false);

  const asyncState = createAsyncState();

  asyncState.error = untrack(() => initialError ?? '');

  function setPending(pending: boolean) {
    onPendingChange?.(pending);
  }

  function titleOf(location: string): string {
    if (/^https?:\/\//i.test(location)) {
      try {
        return new URL(location).host;
      } catch {
        return t('app.store.updatesFor');
      }
    }
    const parts = location.replace(/[\\/]+$/, '').split(/[\\/]/);
    return parts[parts.length - 1] || t('app.store.updatesFor');
  }


  const appSource = $derived(coreSource || updateStatus?.config.source?.location || '');

  async function saveAppSource(location: string, kind: 'file' | 'network') {
    const value = location.trim();
    if (!value) {
      return;
    }
    await asyncState.run(async () => {
      await saveUpdateSource({ kind, location: value });
      updateStatus = await loadUpdateStatus();
      availableCore = null;
      coreSource = '';
      appMessage = '';
      appErrors = [];
    });
  }

  async function chooseAppSourceFolder() {
    const selected = await openDialog({ multiple: false, directory: true });
    const path = Array.isArray(selected) ? selected[0] : selected;
    if (typeof path === 'string' && path) {
      await saveAppSource(path, 'file');
    }
  }

  async function resetAppSource() {
    await asyncState.run(async () => {
      await clearUpdateSource();
      updateStatus = await loadUpdateStatus();
      availableCore = null;
      coreSource = '';
      appMessage = '';
      appErrors = [];
    });
  }

  async function checkAppUpdates() {
    await asyncState.run(async () => {
      const result = await checkCoreUpdate();
      availableCore = result.core;
      coreSource = result.source?.location ?? '';
      appErrors = result.errors;
      appMessage = result.core
        ? t('app.store.newVersion', { version: result.core.version })
        : appErrors.length > 0
          ? ''
          : t('app.store.noUpdates');
    });
  }

  async function applyCore() {
    await asyncState.run(async () => {
      const outcome = await applyCoreUpdate();
      coreReady = true;
      appMessage = t('app.store.installed', { version: outcome.version });
    });
  }

  async function restartCore() {
    await quitForCoreUpdate();
  }


  const defaultPluginSource = $derived(
    stores.find((store) => store.location !== appSource) ?? null,
  );

  const extraPluginSources = $derived(
    stores.filter((store) => store.location !== appSource && store !== defaultPluginSource),
  );

  function pluginSourceId(location: string): string {
    const suffix = Math.random().toString(36).slice(2, 8);
    return `plugins-${Date.now().toString(36)}-${suffix}-${location.length}`;
  }

  async function saveDefaultPluginSource(location: string, kind: 'file' | 'network') {
    const value = location.trim();
    if (!value) {
      return;
    }
    await asyncState.run(async () => {
      if (defaultPluginSource) {
        await removeStoreEntry(defaultPluginSource.id);
      }
      await addStoreEntry({
        id: pluginSourceId(value),
        kind,
        title: titleOf(value),
        location: value,
      });
      pluginUpdates = [];
      pluginsMessage = '';
      pluginErrors = [];
      stores = (await loadStoreCatalog()).stores;
    });
  }

  async function chooseDefaultPluginFolder() {
    const selected = await openDialog({ multiple: false, directory: true });
    const path = Array.isArray(selected) ? selected[0] : selected;
    if (typeof path === 'string' && path) {
      await saveDefaultPluginSource(path, 'file');
    }
  }

  async function addPluginSource(location: string, kind: 'file' | 'network') {
    const value = location.trim();
    if (!value) {
      return;
    }
    await asyncState.run(async () => {
      await addStoreEntry({
        id: pluginSourceId(value),
        kind,
        title: titleOf(value),
        location: value,
      });
      pluginErrors = [];
      stores = (await loadStoreCatalog()).stores;
    });
  }

  async function resetDefaultPluginSource() {
    await asyncState.run(async () => {
      await resetPluginSource();
      pluginUpdates = [];
      pluginsMessage = '';
      pluginErrors = [];
      stores = (await loadStoreCatalog()).stores;
    });
  }

  async function removePluginSource(id: string) {
    await asyncState.run(async () => {
      await removeStoreEntry(id);
      stores = (await loadStoreCatalog()).stores;
    });
  }

  async function checkPluginUpdates() {
    await asyncState.run(async () => {
      const result = await listPluginUpdates();
      pluginUpdates = result.updates;
      pluginErrors = result.errors;
      pluginsMessage =
        result.updates.length > 0
          ? t('app.store.pluginsAvailable')
          : result.errors.length > 0
            ? ''
            : t('app.store.noUpdates');
    });
  }

  async function updatePlugin(item: PluginUpdate) {
    await asyncState.run(async () => {
      await updatePluginFromStore(item.store, item.package.name || item.name);
      await load();
    });
  }

  async function updateAllPlugins() {
    await asyncState.run(async () => {
      for (const item of pluginUpdates) {
        await updatePluginFromStore(item.store, item.package.name || item.name);
      }
      await load();
    });
  }


  function updateFor(plugin: PluginEntry): PluginUpdate | undefined {
    return pluginUpdates.find(
      (item) =>
        (item.package.id !== undefined && item.package.id === plugin.id) ||
        item.package.name === plugin.name ||
        item.name === plugin.name,
    );
  }

  async function setEnabled(id: string, enabled: boolean) {
    await asyncState.run(async () => {
      await setPluginEnabled(id, enabled);
      await load();
    });
  }

  async function installFromFile() {
    installing = true;
    try {
      await asyncState.run(async () => {
        const selected = await openDialog({
          multiple: false,
          directory: false,
          filters: [{ name: t('app.store.pluginFilter'), extensions: ['zip'] }],
        });
        const path = Array.isArray(selected) ? selected[0] : selected;
        if (typeof path !== 'string' || !path) {
          return;
        }
        await installPluginFromFile(path);
        await load();
      });
    } finally {
      installing = false;
    }
  }

  async function uninstall(id: string) {
    await asyncState.run(async () => {
      await uninstallPlugin(id);
      await load();
    });
  }


  async function toggleCheckOnStartup(enabled: boolean) {
    checkOnStartup = enabled;
    await asyncState.run(async () => {
      await saveCheckOnStartup(enabled);
    });
  }

  async function load() {
    const catalog = await asyncState.run(loadStoreCatalog);
    if (catalog) {
      plugins = catalog.plugins;
      stores = catalog.stores;
    }
    try {
      setPending(await loadActivationPending());
    } catch {
    }
    try {
      updateStatus = await loadUpdateStatus();
      checkOnStartup = updateStatus.config.check_on_startup;
      const last = updateStatus.last_check;
      if (last?.core) {
        availableCore = last.core;
        coreSource = last.source?.location ?? '';
      }
    } catch {
    }
    try {
      const result = await listPluginUpdates();
      pluginUpdates = result.updates;
      pluginErrors = result.errors;
    } catch {
      pluginUpdates = [];
    }
  }

  onMount(() => {
    let unlisten: (() => void) | undefined;
    if (initialPending !== undefined) {
      setPending(initialPending);
    }
    void (async () => {
      unlisten = await listenEvent('plugin-store:changed', () => {
        void load();
      });
      if (initialPlugins === undefined || initialStores === undefined) {
        await load();
      }
    })();
    return () => {
      unlisten?.();
    };
  });
</script>


<div class="flex w-full flex-col gap-5" data-testid="store-page">
    
    <Card class="border border-line bg-base-100 p-5">
      <SectionHeading title={t('app.update.application')}>
        {#snippet aside()}
          
          <span
            class="role-caption truncate text-base-content/70"
            title={[...(appMessage ? [appMessage] : []), ...appErrors].join('\n')}
            data-testid="app-update-message"
          >
            {appMessage || (appErrors.length > 0 ? appErrors[0] : '')}
          </span>
        {/snippet}
        {#snippet actions()}
          
          <IconButton
            action="refresh"
            title={t('app.store.check')}
            ariaLabel={t('app.store.check')}
            onclick={checkAppUpdates}
          />
        {/snippet}
      </SectionHeading>

      <div class="flex flex-wrap items-center gap-2">
        {#if updateStatus}
          <Badge variant="muted">{updateStatus.current_version}</Badge>
        {/if}
        
        <label class="flex cursor-pointer items-center gap-2">
          <Checkbox
            checked={checkOnStartup}
            onchange={(event) => toggleCheckOnStartup(event.currentTarget.checked)}
          />
          <span class="role-caption text-base-content/70">{t('app.store.checkOnStartup')}</span>
        </label>
        {#if availableCore}
          <span class="role-caption text-base-content/70">→</span>
          <Badge variant="muted">{availableCore.version}</Badge>
          {#if !coreReady}
            <Button variant="primary" size="sm" onclick={applyCore}>
              {t('app.store.update')}
            </Button>
          {/if}
        {/if}
        {#if coreReady}
          <Button variant="primary" size="sm" onclick={restartCore}>
            {t('app.update.restart')}
          </Button>
        {/if}
      </div>

      {#if availableCore?.notes}
        
        <p class="mt-1 role-caption text-base-content/70">{availableCore.notes}</p>
      {/if}

      <div class="mt-4 pt-3">
        <SourceEditor
          label={t('app.store.source')}
          ariaLabel={t('app.store.appSource')}
          testId="store-app-source"
          value={appSource}
          kind={updateStatus?.config.source?.kind ?? 'file'}
          onSave={(location, kind) => saveAppSource(location, kind)}
          onChooseFolder={chooseAppSourceFolder}
          onReset={() => resetAppSource()}
        />
      </div>
    </Card>

    
    <Card class="border border-line bg-base-100 p-5">
      <SectionHeading title={t('app.update.plugins')}>
        {#snippet aside()}
          
          <span
            class="role-caption truncate text-base-content/70"
            title={[...(pluginsMessage ? [pluginsMessage] : []), ...pluginErrors].join('\n')}
            data-testid="plugin-update-message"
          >
            {pluginsMessage || (pluginErrors.length > 0 ? pluginErrors[0] : '')}
          </span>
        {/snippet}
        {#snippet actions()}
          {#if pluginUpdates.length > 1}
            <Button variant="secondary" size="sm" onclick={updateAllPlugins}>
              {t('app.store.updateAll')}
            </Button>
          {/if}
          
          <IconButton
            action="refresh"
            title={t('app.store.check')}
            ariaLabel={t('app.store.check')}
            onclick={checkPluginUpdates}
          />
        {/snippet}
      </SectionHeading>

      
      <div class="flex flex-col gap-3 pb-3">
        <SourceEditor
          label={t('app.store.source')}
          ariaLabel={t('app.store.pluginSourceDefault')}
          testId="store-plugin-source"
          value={defaultPluginSource?.location ?? ''}
          addLabel={t('app.store.pluginSourceAdd')}
          onAdd={(location, kind) => addPluginSource(location, kind)}
          onSave={(location, kind) => saveDefaultPluginSource(location, kind)}
          onChooseFolder={chooseDefaultPluginFolder}
          onReset={() => resetDefaultPluginSource()}
        >
          {#snippet extra()}
            <Button variant="secondary" size="sm" disabled={installing} onclick={installFromFile}>
              <Icon name="plus" />
              {t('app.store.installFromFile')}
            </Button>
          {/snippet}
        </SourceEditor>

        {#if extraPluginSources.length > 0}
          <div class="flex flex-col gap-2">
            <span class="role-caption text-base-content/70"
              >{t('app.store.pluginSourcesExtra')}</span
            >
            <ul class="flex list-none flex-col divide-y divide-line p-0" data-testid="store-plugin-sources">
              {#each extraPluginSources as store (store.id)}
                <li
                  class="flex items-center justify-between gap-3 py-2"
                >
                  <code class="break-all role-mono text-base-content/70">{store.location || '—'}</code>
                  <IconButton
                    action="delete"
                    title={t('app.store.removeSource')}
                    ariaLabel={t('app.store.removeSource')}
                    onclick={() => removePluginSource(store.id)}
                  />
                </li>
              {/each}
            </ul>
          </div>
        {/if}
      </div>

      {#if plugins.length === 0}
        <div class="p-4 text-center role-body text-base-content/70">{t('app.store.noPlugins')}</div>
      {:else}
        <ul class="flex list-none flex-col divide-y divide-line p-0" data-testid="store-plugins">
          {#each plugins as plugin (plugin.id)}
            {@const update = updateFor(plugin)}
            <li
              class="flex flex-wrap items-center justify-between gap-3 py-2.5"
            >
              <label class="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                <Checkbox
                  checked={plugin.enabled}
                  onchange={(event) => setEnabled(plugin.id, event.currentTarget.checked)}
                />
                <span class="flex min-w-0 items-baseline gap-2">
                  <span class="role-title">{plugin.name}</span>
                  
                  {#if update}
                    <span class="role-caption text-base-content/70">
                      {t('app.store.updateAvailable', {
                        version: update.package.version || '—',
                      })}
                    </span>
                  {/if}
                </span>
              </label>
              <div class="flex shrink-0 flex-wrap items-center justify-end gap-2">
                {#if update}
                  <Badge variant="muted">
                    {plugin.version || '—'} → {update.package.version || '—'}
                  </Badge>
                  <Button variant="primary" size="sm" onclick={() => updatePlugin(update)}>
                    {t('app.store.update')}
                  </Button>
                {:else if plugin.version}
                  <Badge variant="muted">{plugin.version}</Badge>
                {/if}
                {#if plugin.removable}
                  <IconButton
                    action="delete"
                    title={t('app.store.deletePlugin')}
                    ariaLabel={t('app.store.deletePlugin')}
                    onclick={() => uninstall(plugin.id)}
                  />
                {/if}
              </div>
            </li>
          {/each}
        </ul>
      {/if}
    </Card>

    <div data-testid="app-info-page">
      <AppInfoPage />
    </div>
</div>

<ErrorToast message={asyncState.error} />
