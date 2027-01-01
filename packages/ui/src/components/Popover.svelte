<script lang="ts">
  import { Popover as PopoverPrimitive } from 'bits-ui';
  import type { Snippet } from 'svelte';
  import { cn } from '../utils';

  interface Props {
    open?: boolean;
    side?: 'top' | 'bottom' | 'left' | 'right';
    align?: 'start' | 'center' | 'end';
    trigger: Snippet<[{ props: Record<string, unknown> }]>;
    children: Snippet;
    class?: string;
    testId?: string;
  }

  let {
    open = $bindable(false),
    side = 'top',
    align = 'end',
    trigger,
    children,
    class: className = '',
    testId,
  }: Props = $props();
</script>

<PopoverPrimitive.Root bind:open>
  <PopoverPrimitive.Trigger>
    {#snippet child({ props })}
      {@render trigger({ props })}
    {/snippet}
  </PopoverPrimitive.Trigger>
  <PopoverPrimitive.Portal>
    <PopoverPrimitive.Content
      {side}
      {align}
      sideOffset={6}
      data-testid={testId}
      class={cn(
        'border border-line bg-base-100 text-base-content z-[var(--layer-popup)] min-w-[calc(var(--spacing)*48)] rounded-box p-2 outline-none',
        className,
      )}
    >
      {@render children()}
    </PopoverPrimitive.Content>
  </PopoverPrimitive.Portal>
</PopoverPrimitive.Root>
