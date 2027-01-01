<script lang="ts">
  import type { Snippet } from 'svelte';
  import { cn } from '../utils';

  interface Props {
    class?: string;
    children: Snippet;
  }

  let { class: className = '', children }: Props = $props();
</script>

<div
  class={cn('card rounded-box border border-base-content/10 bg-base-100 p-4', className)}
>
  {@render children()}
</div>
