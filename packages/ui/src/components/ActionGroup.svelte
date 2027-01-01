<script lang="ts">
  import type { Snippet } from 'svelte';
  import { cn } from '../utils';

  interface Props {
    ariaLabel: string;
    testId?: string;
    class?: string;
    children: Snippet;
  }

  let { ariaLabel, testId, class: className = '', children }: Props = $props();
</script>

<div
  class={cn(
    'join shrink-0 gap-0',
    className,
  )}
  role="group"
  aria-label={ariaLabel}
  data-testid={testId}
>
  {@render children()}
</div>
