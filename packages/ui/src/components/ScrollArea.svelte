<script lang="ts">
  import type { Snippet } from 'svelte';
  import { cn } from '../utils';

  interface Props {
    children: Snippet;
    testId?: string;
    class?: string;
  }

  let { children, testId, class: className = '' }: Props = $props();
</script>

<div
  class={cn('@container flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto', className)}
  data-testid={testId}
>
  {@render children()}
</div>
