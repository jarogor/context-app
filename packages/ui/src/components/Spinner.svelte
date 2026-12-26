<script lang="ts">
  import { cn } from '../utils';

  interface Props {
    /** Дополнительные классы. */
    class?: string;
  }

  let { class: className = '' }: Props = $props();
</script>

<span
  class={cn('loading loading-spinner loading-sm text-base-content/70', className)}
  aria-hidden="true"
></span>
