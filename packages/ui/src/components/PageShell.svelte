<script lang="ts">
  import type { Snippet } from 'svelte';
  import { t } from '@context/i18n';
  import type { IconName } from './Icon.svelte';
  import ScrollArea from './ScrollArea.svelte';
  import EmptyState from './EmptyState.svelte';
  import ErrorState from './ErrorState.svelte';
  import Skeleton from './Skeleton.svelte';

  interface Props {
    eyebrow?: string;
    title?: string;
    subtitle?: string;
    actions?: Snippet;
    controls?: Snippet;
    children?: Snippet;
    side?: Snippet;
    panel?: boolean;
    panelOpen?: boolean;
    loading?: boolean;
    error?: string;
    onRetry?: () => void;
    empty?: boolean;
    emptyIcon?: IconName;
    emptyTitle?: string;
    emptyAction?: Snippet;
    loadingContent?: Snippet;
    errorContent?: Snippet;
    emptyContent?: Snippet;
    loadingText?: string;
    emptyText?: string;
    loadingTestId?: string;
    errorTestId?: string;
    emptyTestId?: string;
    testId?: string;
    class?: string;
    width?: 'content' | 'full';
  }

  let {
    eyebrow = '',
    title = '',
    subtitle = '',
    actions,
    controls,
    children,
    side,
    panel = false,
    panelOpen = true,
    loading = false,
    error = '',
    onRetry,
    empty = false,
    emptyIcon,
    emptyTitle = '',
    emptyAction,
    loadingContent,
    errorContent,
    emptyContent,
    loadingText,
    emptyText = '',
    loadingTestId,
    errorTestId,
    emptyTestId,
    testId,
    class: className = '',
    width = 'content',
  }: Props = $props();

  const state = $derived(loading ? 'loading' : error ? 'error' : empty ? 'empty' : 'content');

  const hasHeader = $derived(Boolean(eyebrow || title || subtitle || actions));

  const contentHidden = $derived(panel && panelOpen);
</script>

{#snippet header()}
  {#if hasHeader}
    
    <header
      class="flex min-h-[var(--context-bar-height)] flex-none flex-wrap items-center gap-x-3 gap-y-2 border-b border-base-content/10 bg-base-100 px-3 py-1.5 tablet:gap-x-4"
      data-testid="page-header"
    >
      <div class="flex min-w-0 flex-1 items-center gap-2">
        {#if eyebrow}
          <span class="role-caption text-base-content/70">{eyebrow}</span>
        {/if}
        {#if title}
          <h1 class="truncate role-subtitle text-base-content" data-testid="page-title">
            {title}
          </h1>
        {/if}
        {#if subtitle}
          <span class="truncate role-caption text-base-content/70">{subtitle}</span>
        {/if}
      </div>
      {#if actions}
        <div class="flex min-w-0 flex-wrap items-center gap-2">{@render actions()}</div>
      {/if}
    </header>
  {/if}
{/snippet}

{#snippet controlStrip()}
  {#if controls}
    
    <div
      class="flex flex-none flex-wrap items-center gap-3 border-b border-base-content/10 bg-base-100 px-4 py-2 tablet:px-6"
      data-testid="page-controls"
    >
      {@render controls()}
    </div>
  {/if}
{/snippet}

{#snippet content()}
  {#if state === 'loading'}
    {#if loadingContent}
      {@render loadingContent()}
    {:else}
      <Skeleton rows={4} testId={loadingTestId} />
      {#if loadingText}
        <p class="mt-2 role-caption text-base-content/70" aria-hidden="true">
          {loadingText ?? t('app.loading')}
        </p>
      {/if}
    {/if}
  {:else if state === 'error'}
    {#if errorContent}
      {@render errorContent()}
    {:else}
      <ErrorState message={error} onretry={onRetry} testId={errorTestId} />
    {/if}
  {:else if state === 'empty'}
    {#if emptyContent}
      {@render emptyContent()}
    {:else}
      <EmptyState
        icon={emptyIcon}
        title={emptyTitle || emptyText}
        action={emptyAction}
        testId={emptyTestId}
      />
    {/if}
  {:else if children}
    {@render children()}
  {/if}
{/snippet}

<div
  class="flex min-h-0 min-w-0 flex-1 flex-col"
  data-testid={testId}
  data-layout={panel ? 'panel' : undefined}
>
  {#if !panel}
    {@render header()}
    {@render controlStrip()}
  {/if}

  {#if panel && (hasHeader || controls)}
    <div
      class="flex flex-none flex-col {contentHidden
        ? 'max-large-tablet:invisible'
        : ''}"
    >
      {@render header()}
      {@render controlStrip()}
    </div>
  {/if}

  <div class="relative flex min-h-0 min-w-0 flex-1">
    
    <div
      class="flex min-h-0 min-w-0 flex-1 flex-col {contentHidden ? 'max-large-tablet:invisible' : ''}"
      data-testid={panel ? 'page-content' : undefined}
    >
      <ScrollArea class={className}>
        <div
          class="flex w-full shrink-0 flex-col gap-4 px-4 pt-4 pb-[max(1.5rem,var(--safe-bottom))] tablet:px-6 tablet:pt-5 tablet:pb-[max(2rem,var(--safe-bottom))] {width ===
          'full'
            ? 'min-h-full'
            : 'max-w-[var(--content-max-width)]'}"
        >
          {@render content()}
        </div>
      </ScrollArea>
    </div>
    {@render side?.()}
  </div>
</div>
