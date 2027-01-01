<script lang="ts">
  import { cn } from '../utils';

  interface Props {
    label: string;
    testId?: string;
    class?: string;
  }

  let { label, testId, class: className = '' }: Props = $props();
</script>

<span
  class={cn(
    'badge badge-ghost shrink-0 px-[0.4em]',
    'text-[0.85em] leading-[1.5] tracking-wide',
    className,
  )}
  data-testid={testId}
>
  {label}
</span>
