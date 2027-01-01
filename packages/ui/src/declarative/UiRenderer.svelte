<script lang="ts">
  import type { UiIntent, UiSpaceDeclaration } from '@context/ui-schema';
  import { localize } from '@context/i18n';
  import { untrack } from 'svelte';
  import UiNodeView from './UiNodeView.svelte';
  import { collectValues } from './values';

  interface Props {
    declaration: UiSpaceDeclaration;
    diagnostics?: string[];
    onintent: (intent: UiIntent) => void;
    onvalues?: (values: Record<string, unknown>) => void;
    baseline?: Record<string, unknown>;
    showGroup?: boolean;
  }

  let {
    declaration,
    diagnostics = [],
    onintent,
    onvalues,
    baseline,
    showGroup = false,
  }: Props = $props();

  let values = $state<Record<string, unknown>>({});

  $effect(() => {
    values = collectValues(declaration.nodes);
  });

  $effect(() => {
    const snapshot = { ...values };
    untrack(() => onvalues?.(snapshot));
  });

  function setValue(name: string, value: unknown) {
    if (!name) {
      return;
    }
    values = { ...values, [name]: value };
  }

  function dispatch(action: string) {
    onintent({ space: declaration.space, id: declaration.id, action, values: { ...values } });
  }

  const groupDescription = $derived(
    typeof declaration.description === 'string' ? localize(declaration.description) : '',
  );
  const groupTitle = $derived(
    typeof declaration.title === 'string' ? localize(declaration.title) : '',
  );
</script>

{#if diagnostics.length > 0}
  <p class="text-error mb-2 text-xs" role="status">
    {diagnostics.join('; ')}
  </p>
{/if}
{#if showGroup && (groupTitle || groupDescription)}
  
  <div class="mb-3 flex items-center gap-3" data-testid="settings-group-heading">
    {#if groupTitle}
      <h2 class="role-heading shrink-0 text-base-content">
        {groupTitle}
      </h2>
    {/if}
    <span class="min-w-4 flex-1" aria-hidden="true"></span>
  </div>
  {#if groupDescription}
    <p class="mb-3 text-base-content/70 role-body" data-testid="settings-group-description">
      {groupDescription}
    </p>
  {/if}
{/if}
<div class="@container flex flex-col gap-5" data-testid="settings-group-body">
  {#each declaration.nodes as node}
    {#if node.type !== '#text'}
      <UiNodeView {node} {values} {baseline} onvalue={setValue} onaction={dispatch} />
    {/if}
  {/each}
</div>
