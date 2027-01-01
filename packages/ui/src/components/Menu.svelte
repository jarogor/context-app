<script lang="ts">
  import type { Snippet } from 'svelte';
  import { cn } from '../utils';

  interface Props {
    ariaLabel?: string;
    class?: string;
    children: Snippet;
  }

  let { ariaLabel, class: className = '', children }: Props = $props();
</script>

<nav aria-label={ariaLabel} class={cn('flex flex-col gap-1', className)}>
  {@render children()}
</nav>
