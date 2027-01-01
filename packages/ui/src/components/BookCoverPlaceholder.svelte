<script lang="ts">
  import { cn } from '../utils';

  interface Props {
    class?: string;
    testId?: string;
  }

  let { class: className = '', testId }: Props = $props();
</script>

<div
  class={cn(
    'flex aspect-[2/3] w-full items-center justify-center rounded-field bg-base-300 text-base-content/70',
    className,
  )}
  data-testid={testId}
  aria-hidden="true"
>
  <svg viewBox="0 0 24 24" width="46%" height="46%" fill="none" stroke="currentColor" stroke-width="1.2">
    <path
      d="M4 5.2c2.2-1.2 4.6-1.2 6.8 0 .5.3.7.6.7 1.1v12.5c0-.5-.2-.8-.7-1.1-2.2-1.2-4.6-1.2-6.8 0V5.2Z"
      stroke-linejoin="round"
    />
    <path
      d="M20 5.2c-2.2-1.2-4.6-1.2-6.8 0-.5.3-.7.6-.7 1.1v12.5c0-.5.2-.8.7-1.1 2.2-1.2 4.6-1.2 6.8 0V5.2Z"
      stroke-linejoin="round"
    />
  </svg>
</div>
