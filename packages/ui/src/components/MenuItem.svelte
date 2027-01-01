<script lang="ts">
  import type { Snippet } from 'svelte';
  import { cn } from '../utils';

  interface Props {
    active?: boolean;
    disabled?: boolean;
    class?: string;
    onclick?: (event: MouseEvent) => void;
    children: Snippet;
  }

  let {
    active = false,
    disabled = false,
    class: className = '',
    onclick,
    children,
  }: Props = $props();
</script>

<button
  type="button"
  {disabled}
  aria-current={active ? 'page' : undefined}
  {onclick}
  class={cn(
    'w-full cursor-pointer rounded-field px-3 py-2 text-left text-sm transition-colors [font-family:inherit] disabled:cursor-not-allowed disabled:opacity-50 pointer-coarse:min-h-11',
    active
      ? 'bg-primary/15 font-semibold text-base-content'
      : 'text-base-content/70 hover:bg-base-content/10 hover:text-base-content',
    className,
  )}
>
  {@render children()}
</button>
