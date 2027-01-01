<script lang="ts">
  import type { Snippet } from 'svelte';
  import { cn } from '../utils';

  interface Props {
    title: string;
    aside?: Snippet;
    actions?: Snippet;
    testId?: string;
    class?: string;
  }

  let { title, aside, actions, testId, class: className = '' }: Props = $props();
</script>

<div
  class={cn('mb-3 flex min-w-0 flex-wrap items-center justify-between gap-2', className)}
  data-testid={testId}
  data-block-heading
>
  <div class="flex min-w-0 items-baseline gap-2">
    <h2 class="role-heading shrink-0">{title}</h2>
    {#if aside}
      {@render aside()}
    {/if}
  </div>
  {#if actions}
    <div class="flex flex-none flex-wrap items-center justify-end gap-0">
      {@render actions()}
    </div>
  {/if}
</div>
