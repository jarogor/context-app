<script lang="ts" module>
  import type { IconName } from './Icon.svelte';

  export interface MetaItem {
    icon?: IconName;
    badge?: string;
    label?: string;
    labelAfter?: string;
    value: string;
    breakBefore?: boolean;
    strong?: boolean;
    mono?: boolean;
    hint?: boolean;
    title?: string;
    testId?: string;
    tone?: 'danger';
  }
</script>

<script lang="ts">
  import Icon from './Icon.svelte';
  import FormatBadge from './FormatBadge.svelte';
  import { cn } from '../utils';

  interface Props {
    items: MetaItem[];
    direction?: 'row' | 'column';
    class?: string;
  }

  let { items, direction = 'row', class: className = '' }: Props = $props();
</script>

<div
  class={cn(
    'flex w-full role-caption text-[var(--meta-ink,var(--color-base-content))]',
    direction === 'column'
      ? 'flex-col items-start gap-y-1'
      : 'flex-wrap items-center gap-x-3 gap-y-1',
    className,
  )}
>
  {#each items as item, index (index)}
    {#if item.breakBefore && direction === 'row'}
      <span class="basis-full" aria-hidden="true"></span>
    {/if}
    <span
      class="inline-flex min-w-0 items-center gap-1"
      title={item.title ?? item.value}
      aria-label={item.icon || item.label ? `${item.label ?? ''} ${item.value}`.trim() : undefined}
    >
      {#if item.icon}
        <Icon name={item.icon} class="h-3.5 w-3.5" />
      {/if}
      {#if item.badge}
        
        <FormatBadge label={item.badge} testId={`${item.testId ?? 'meta'}-badge`} />
      {/if}
      {#if item.label}
        <span class="shrink-0">{item.label}</span>
      {/if}
      <span
        class={cn(
          'min-w-0 truncate',
          item.strong ? 'font-medium text-[var(--meta-strong-ink,var(--color-base-content))]' : '',
          item.tone === 'danger' ? 'text-error' : '',
          item.hint ? 'font-mono text-[0.85em] opacity-80' : '',
          item.mono ? 'font-mono text-[0.95em]' : '',
        )}
        data-testid={item.testId}
      >
        {item.value}
      </span>
      {#if item.labelAfter}
        <span class="shrink-0">{item.labelAfter}</span>
      {/if}
    </span>
  {/each}
</div>
