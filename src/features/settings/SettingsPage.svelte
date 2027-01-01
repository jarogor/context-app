<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { Card, ErrorToast, UiRenderer, collectValues, createAsyncState } from '@context/ui';
  import { t } from '@context/i18n';
  import type { UiIntent, UiNode, UiSpaceDeclaration } from '@context/ui-schema';
  import { listenEvent } from '../../shared/app-bridge';
  import {
    loadSettingsUi,
    saveSettingsSections,
    sendSettingsIntent,
    type NormalizedDeclaration,
    type SettingsSectionValues,
  } from './settings';

  interface Props {
    initialDeclarations?: NormalizedDeclaration[];
    initialError?: string;
    only?: readonly string[];
    onDirtyChange?: (dirty: boolean) => void;
    }

  let {
    initialDeclarations,
    initialError = '',
    only,
    onDirtyChange,
  }: Props = $props();

  let declarations = $state<NormalizedDeclaration[]>(untrack(() => initialDeclarations ?? []));

  const visible = $derived(
    only
      ? declarations.filter(
          (item) => item.declaration && only.includes(item.declaration.id),
        )
      : declarations,
  );
  let draft = $state<Record<string, Record<string, unknown>>>({});
  let saved = $state<Record<string, Record<string, unknown>>>({});

  const asyncState = createAsyncState();

  let ignoreChanged = new Set<string>();

  asyncState.error = untrack(() => initialError);

  function valuesFromNodes(nodes: UiNode[]): Record<string, unknown> {
    return collectValues(nodes);
  }

  function syncSaved(list: NormalizedDeclaration[]) {
    const next: Record<string, Record<string, unknown>> = {};
    for (const item of list) {
      if (item.declaration) {
        next[item.declaration.id] = valuesFromNodes(item.declaration.nodes);
      }
    }
    saved = next;
  }

  syncSaved(untrack(() => declarations));

  const hasChanges = $derived.by(() => {
    for (const [id, values] of Object.entries(draft)) {
      const base = saved[id] ?? {};
      const keys = new Set([...Object.keys(base), ...Object.keys(values)]);
      for (const key of keys) {
        if (JSON.stringify(values[key] ?? null) !== JSON.stringify(base[key] ?? null)) {
          return true;
        }
      }
    }
    return false;
  });

  $effect(() => {
    onDirtyChange?.(hasChanges);
  });

  async function load() {
    const result = await asyncState.run(loadSettingsUi);
    if (result) {
      declarations = result.declarations;
      syncSaved(result.declarations);
      asyncState.error = result.error;
    }
  }

  async function dispatch(intent: UiIntent) {
    const result = await asyncState.run(() => sendSettingsIntent(intent));
    if (result) {
      declarations = result.declarations;
      syncSaved(result.declarations);
      asyncState.error = result.error;
    }
  }

  export function save() {
    const sections: SettingsSectionValues[] = Object.entries(draft).map(([section, values]) => ({
      section,
      values,
    }));
    if (sections.length === 0) {
      return;
    }
    const pending = draft;
    ignoreChanged = new Set(sections.map((item) => item.section));
    draft = {};
    void writeSections(sections, pending);
  }

  async function writeSections(
    sections: SettingsSectionValues[],
    pending: Record<string, Record<string, unknown>>,
  ) {
    const result = await asyncState.run(() => saveSettingsSections(sections));
    if (!result) {
      draft = pending;
      return;
    }
    asyncState.error = result.error;
    if (result.error) {
      draft = pending;
      return;
    }
    saved = { ...saved, ...pending };
  }

  function updateDraft(id: string, values: Record<string, unknown>) {
    draft = { ...draft, [id]: values };
  }

  onMount(() => {
    let unlisten: (() => void) | undefined;
    void (async () => {
      unlisten = await listenEvent('settings:changed', (value) => {
        const section = (value as { section?: unknown } | null)?.section;
        if (typeof section === 'string' && ignoreChanged.has(section)) {
          ignoreChanged.delete(section);
          return;
        }
        void load();
      });
      if (initialDeclarations === undefined) {
        await load();
      }
    })();
    return () => {
      unlisten?.();
    };
  });
</script>

{#snippet sectionsContent()}
  {#if visible.length === 0}
    <div class="p-6 text-center role-body text-base-content/70">
      {t('app.settings.empty')}
    </div>
  {:else}
    {#each visible as item, index (item.declaration?.id ?? index)}
      {#if item.declaration}
        <Card class="border border-line bg-base-100 p-5">
          <section data-testid="settings-section">
            <UiRenderer
              declaration={item.declaration}
              diagnostics={item.diagnostics}
              showGroup
              baseline={saved[(item.declaration as UiSpaceDeclaration).id] ?? {}}
              onintent={dispatch}
              onvalues={(values: Record<string, unknown>) =>
                updateDraft((item.declaration as UiSpaceDeclaration).id, values)}
            />
          </section>
        </Card>
      {/if}
    {/each}
  {/if}
{/snippet}


<div class="flex w-full flex-col gap-5" data-testid="settings-embedded">
  {@render sectionsContent()}
</div>

<ErrorToast message={asyncState.error} />
