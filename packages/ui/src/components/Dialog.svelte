<script lang="ts">
  import { Dialog as DialogPrimitive } from 'bits-ui';
  import type { Snippet } from 'svelte';
  import { t } from '@context/i18n';
  import { cn } from '../utils';
  import { centerDialog } from '../dialog-placement';
  import Icon from './Icon.svelte';

  interface Props {
    open?: boolean;
    title: string;
    class?: string;
    testId?: string;
    modal?: boolean;
    contained?: boolean;
    showClose?: boolean;
    nested?: boolean;
    header?: Snippet;
    children: Snippet;
    onOpenChange?: (open: boolean) => void;
  }

  let {
    open = $bindable(false),
    title,
    class: className = '',
    testId,
    modal = true,
    contained = false,
    showClose = true,
    nested = false,
    header,
    children,
    onOpenChange,
  }: Props = $props();

  const windowClass =
    'modal-box rounded-box border border-base-content/10 bg-base-100 opacity-100 shadow-2xl scale-100 flex max-h-full w-[min(32.5rem,calc(100vw_-_1.5rem))] max-w-none flex-col gap-4 overflow-y-auto p-4 role-body outline-none tablet:p-5';

  const fixedClass = 'fixed max-h-[85dvh]';

  const layerClass = $derived(
    nested ? 'z-[var(--layer-dialog-nested)]' : 'z-[var(--layer-dialog)]',
  );

  let content = $state<HTMLElement | null>(null);

  const maxHeightShare = $derived(modal ? 0.85 : 1);

  $effect(() => {
    const node = content;
    if (!open || !node) {
      return;
    }
    const area = node.parentElement;
    const place = () => {
      const box = area?.getBoundingClientRect();
      const fixed = getComputedStyle(node).position === 'fixed';
      centerDialog(
        node,
        fixed ? window.innerWidth : (box?.width ?? window.innerWidth),
        fixed ? window.innerHeight : (box?.height ?? window.innerHeight),
        maxHeightShare * window.innerHeight,
      );
    };
    place();
    const observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
    observer?.observe(node);
    if (area) {
      observer?.observe(area);
    }
    window.addEventListener('resize', place);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', place);
    };
  });
</script>

{#if modal}
  <DialogPrimitive.Root bind:open onOpenChange={(value) => onOpenChange?.(value)}>
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay class="fixed inset-0 bg-black/40 {layerClass}" />
      <DialogPrimitive.Content
        bind:ref={content}
        data-testid={testId}
        class={cn(layerClass, fixedClass, windowClass, className)}
      >
        {#if header}
          <DialogPrimitive.Title class="sr-only">{title}</DialogPrimitive.Title>
          {@render header()}
        {:else}
          <DialogPrimitive.Title class="text-base font-semibold">{title}</DialogPrimitive.Title>
        {/if}
        {@render children()}
        {#if showClose}
          <DialogPrimitive.Close
            aria-label={t('app.modal.close')}
            class="btn btn-circle btn-ghost btn-sm absolute top-4 right-4 hover:bg-base-content/10"
          >
            <Icon name="close" />
          </DialogPrimitive.Close>
        {/if}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  </DialogPrimitive.Root>
{:else}
  
  {#if open}
    <div
      class="z-[var(--layer-popup)] flex items-center justify-center bg-black/40 p-4 {contained
        ? 'absolute inset-0'
        : 'fixed inset-0'}"
      role="presentation"
    >
      <div
        bind:this={content}
        role="dialog"
        aria-modal="false"
        aria-label={title}
        tabindex="-1"
        data-testid={testId}
        class={cn(windowClass, 'absolute', className)}
      >
        {#if header}
          <h2 class="sr-only">{title}</h2>
          {@render header()}
        {:else}
          <h2 class="text-base font-semibold">{title}</h2>
        {/if}
        {@render children()}
        {#if showClose}
          <button
            type="button"
            aria-label={t('app.modal.close')}
            class="btn btn-circle btn-ghost btn-sm absolute top-4 right-4 hover:bg-base-content/10"
            onclick={() => {
              open = false;
              onOpenChange?.(false);
            }}
          >
            <Icon name="close" />
          </button>
        {/if}
      </div>
    </div>
  {/if}
{/if}
