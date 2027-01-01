<script lang="ts">
  import type { Snippet } from 'svelte';
  import { t } from '@context/i18n';
  import Icon, { type IconName } from './Icon.svelte';
  import { cn } from '../utils';

  interface Props {
    title: string;
    icon?: IconName;
    header?: Snippet;
    badge?: Snippet;
    headerActions?: Snippet;
    search?: Snippet;
    banner?: Snippet;
    tabs?: Snippet;
    showSearch?: boolean;
    children?: Snippet;
    onClose?: () => void;
    overlay?: boolean;
    testId?: string;
    side?: 'left' | 'right';
    responsive?: boolean;
    flush?: boolean;
    class?: string;
    headerStyle?: string;
    style?: string;
  }

  let {
    title,
    icon,
    header,
    badge,
    headerActions,
    search,
    banner,
    tabs,
    showSearch = true,
    children,
    onClose,
    testId,
    side = 'right',
    responsive = true,
    overlay = false,
    flush = false,
    class: className = '',
    headerStyle = '',
    style = '',
  }: Props = $props();

  const positionClass = $derived(
    overlay
      ? 'absolute inset-y-0 left-0 z-[var(--layer-panel)] surface-popup'
      : responsive
        ? 'max-large-tablet:absolute max-large-tablet:inset-0 max-large-tablet:z-[var(--layer-panel)] max-large-tablet:w-auto'
        : '',
  );


  const panelClass = $derived(
    cn(
      'flex h-full min-w-0 flex-none flex-col border-base-content/10',
      side === 'left' ? 'border-r' : 'border-l',
      'bg-base-100',
      flush ? 'text-base-content' : '',
      positionClass,
      className,
    ),
  );

  const showClose = $derived(Boolean(onClose));
</script>

<aside
  class={panelClass}
  data-side={side}
  data-testid={testId}
  data-flush={flush ? 'true' : undefined}
  style="padding-left: var(--safe-left); padding-right: var(--safe-right); {style}"
>
  
  {#if header}
    <div
      class="flex min-h-[var(--panel-header-height)] flex-none items-stretch border-b border-base-content/10 {headerStyle
        ? 'bg-[var(--row-fill-selected,transparent)] text-[var(--row-ink-selected,inherit)]'
        : ''}"
      style={headerStyle || undefined}
      aria-label={title}
      data-testid="side-panel-header"
    >
      {#if onClose && showClose}
        <span class="flex shrink-0 pl-3 {overlay ? '' : 'large-tablet:hidden'}">
          <button
            type="button"
            class="btn btn-ghost btn-sm btn-square pointer-coarse:h-11 pointer-coarse:w-11 hover:bg-base-content/10"
            title={t('app.sidePanel.close')}
            aria-label={t('app.sidePanel.close')}
            data-testid="side-panel-close"
            onclick={onClose}
          >
            <Icon name="close" />
          </button>
        </span>
      {/if}
      <div class="flex min-w-0 flex-1 flex-col">{@render header()}</div>
    </div>
  {:else}
    <div
      class="flex h-[var(--panel-header-height)] flex-none flex-nowrap items-center gap-2 overflow-hidden border-b border-base-content/10 px-3 {headerStyle
        ? 'bg-[var(--row-fill-selected,transparent)] text-[var(--row-ink-selected,inherit)]'
        : ''}"
      style={headerStyle || undefined}
      data-testid="side-panel-header"
    >
      {#if onClose && showClose}
        <span class="flex {overlay ? '' : 'large-tablet:hidden'}">
          <button
            type="button"
            class="btn btn-ghost btn-sm btn-square pointer-coarse:h-11 pointer-coarse:w-11 hover:bg-base-content/10"
            title={t('app.sidePanel.close')}
            aria-label={t('app.sidePanel.close')}
            data-testid="side-panel-close"
            onclick={onClose}
          >
            <Icon name="close" />
          </button>
        </span>
      {/if}
      {#if icon}
        
        <Icon name={icon} class="h-4 w-4 shrink-0 text-current opacity-80" />
      {/if}
      <span class="role-heading min-w-0 truncate text-base-content">{title}</span>
      {#if badge}
        {@render badge()}
      {/if}
      {#if headerActions}
        <div class="ml-auto flex min-w-0 flex-nowrap items-center justify-end gap-2">
          {@render headerActions()}
        </div>
      {/if}
    </div>
  {/if}
  
  {#if banner}
    <div class="flex-none px-2 pt-2">{@render banner()}</div>
  {/if}
  {#if tabs}
    <div class="px-2 py-1.5">
      {@render tabs()}
    </div>
  {/if}
  {#if search && showSearch}
    <div class="px-2 pb-2 {tabs ? '' : 'pt-2'}">{@render search()}</div>
  {/if}
  <div class="flex min-h-0 flex-1 flex-col">{@render children?.()}</div>
</aside>
