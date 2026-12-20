<script lang="ts">
  import type { Snippet } from 'svelte';
  import { cn } from '../utils';

  interface Props {
    /** Дополнительные классы. */
    class?: string;
    /** Содержимое панели. */
    children: Snippet;
  }

  let { class: className = '', children }: Props = $props();
</script>

<div
  class={cn(
    'bg-surface-100 dark:bg-surface-800 text-surface-950-50 rounded-[var(--radius)]  p-4',
    className,
  )}
>
  {@render children()}
</div>
