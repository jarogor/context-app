<script lang="ts">
  import { cn } from '../utils';

  interface Props {
    rows?: number;
    rowClass?: string;
    testId?: string;
    class?: string;
  }

  import { t } from '@context/i18n';

  let {
    rows = 3,
    rowClass = 'h-9',
    testId,
    class: className = '',
  }: Props = $props();

  const indices = $derived(Array.from({ length: Math.max(1, rows) }, (_, index) => index));
</script>

<div
  class={cn('flex flex-col gap-2', className)}
  data-testid={testId}
  role="status"
  aria-label={t('app.skeleton.loading')}
>
  {#each indices as index (index)}
    <div
      class={cn('skeleton', rowClass)}
      aria-hidden="true"
    ></div>
  {/each}
</div>
