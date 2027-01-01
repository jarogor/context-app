<script lang="ts">
  import type { Snippet } from 'svelte';
  import { cn } from '../utils';
  import RowActions from './RowActions.svelte';

  interface Props {
    onclick?: (event: MouseEvent) => void;
    selected?: boolean;
    expanded?: boolean;
    disabled?: boolean;
    ariaLabel?: string;
    title?: string;
    testId?: string;
    buttonTestId?: string;
    titleContent: Snippet;
    trailing?: Snippet;
    meta?: Snippet;
    actions?: Snippet;
    style?: string;
    class?: string;
  }

  let {
    onclick,
    selected = false,
    expanded,
    disabled = false,
    ariaLabel,
    title,
    testId,
    buttonTestId,
    titleContent,
    trailing,
    meta,
    actions,
    style = '',
    class: className = '',
  }: Props = $props();

  const box = $derived(
    cn(
      'transition-colors',
      selected
        ? 'bg-[var(--row-fill-selected,var(--surface-selected))] text-[var(--row-ink-selected,var(--color-base-content))]'
        : onclick && !disabled
          ? 'bg-[var(--row-fill,transparent)] text-[var(--row-ink,inherit)] hover:bg-[var(--row-fill-hover,var(--surface-hover))] hover:text-[var(--row-ink-hover,var(--row-ink,inherit))] hover:[--meta-ink:var(--row-ink-hover,var(--color-base-content))] hover:[--meta-strong-ink:var(--row-ink-hover,var(--color-base-content))]'
          : 'bg-[var(--row-fill,transparent)] text-[var(--row-ink,inherit)]',
    ),
  );

  const rowStyle = $derived(
    style
      ? `${style}; --meta-ink: var(${selected ? '--row-ink-selected' : '--row-ink'}, var(--color-base-content)); --meta-strong-ink: var(${selected ? '--row-ink-selected' : '--row-ink'}, var(--color-base-content));`
      : undefined,
  );
</script>

<div
  class={cn(box, 'flex items-stretch', className)}
  data-testid={testId}
  data-selected={selected ? 'true' : undefined}
  style={rowStyle || undefined}
>
  <button
    type="button"
    data-testid={buttonTestId}
    class={cn(
      'flex min-w-0 flex-1 flex-col gap-1.5 px-3.5 py-3 text-left [font-family:inherit]',
      onclick && !disabled ? 'cursor-pointer' : 'cursor-default',
      disabled ? 'cursor-not-allowed opacity-60' : '',
    )}
    {disabled}
    aria-label={ariaLabel}
    {title}
    aria-current={selected ? 'true' : undefined}
    aria-expanded={expanded}
    {onclick}
  >
    <span class="flex min-w-0 items-center gap-2">
      {@render titleContent()}
      {#if trailing}
        <span class="ml-auto flex shrink-0 items-center gap-2">{@render trailing()}</span>
      {/if}
    </span>
    {#if meta}
      {@render meta()}
    {/if}
  </button>

  {#if actions}
    <RowActions class="py-3 pr-3">
      {@render actions()}
    </RowActions>
  {/if}
</div>
