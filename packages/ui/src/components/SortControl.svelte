<script lang="ts" module>
  export type SortDirection = 'asc' | 'desc';

  export interface SortOption {
    value: string;
    label: string;
  }
</script>

<script lang="ts">
  import { t } from '@context/i18n';
  import { cn } from '../utils';
  import Button from './Button.svelte';
  import Icon from './Icon.svelte';
  import Select from './Select.svelte';

  interface Props {
    items: SortOption[];
    value: string;
    direction: SortDirection;
    ariaLabel: string;
    onchange: (value: string) => void;
    ondirection: (direction: SortDirection) => void;
    testId?: string;
    class?: string;
    selectClass?: string;
  }

  let {
    items,
    value,
    direction,
    ariaLabel,
    onchange,
    ondirection,
    testId = 'sort',
    class: className = '',
    selectClass = '',
  }: Props = $props();

  const nextDirection: SortDirection = $derived(direction === 'asc' ? 'desc' : 'asc');

  const directionLabel = $derived(
    nextDirection === 'asc' ? t('app.sort.asc') : t('app.sort.desc'),
  );

  const directionIcon = $derived(direction === 'asc' ? 'sort-asc' : 'sort-desc');
</script>


<div
  class={cn('join min-w-0 shrink-0 gap-0', className)}
  data-testid={testId}
>
  <Select
    {value}
    {items}
    {ariaLabel}
    class={cn(
      'join-item min-w-0',
      selectClass,
    )}
    onchange={(next) => onchange(next)}
  />
  <Button
    variant="secondary"
    size="icon"
    title={directionLabel}
    ariaLabel={directionLabel}
    testId="{testId}-direction"
    class="join-item shrink-0 [&_svg]:size-4"
    onclick={() => ondirection(nextDirection)}
  >
    <Icon name={directionIcon} />
  </Button>
</div>
