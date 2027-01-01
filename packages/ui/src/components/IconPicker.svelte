<script lang="ts" module>
  export interface IconSwatch {
    id: string;
    label: string;
    selected?: boolean;
  }
</script>

<script lang="ts">
  import { cn } from '../utils';
  import Icon, { type IconName } from './Icon.svelte';

  interface Props {
    icons: IconSwatch[];
    onpick: (id: string) => void;
    ariaLabel?: string;
    testIdPrefix?: string;
    columns?: number;
    class?: string;
  }

  import { t } from '@context/i18n';

  let {
    icons,
    onpick,
    ariaLabel,
    testIdPrefix = 'icon',
    columns = 5,
    class: className = '',
  }: Props = $props();
</script>


<div
  class={cn(
    'grid w-[calc(var(--spacing)*33)] justify-items-center gap-1 rounded-field bg-base-200 px-2 py-1',
    className,
  )}
  style="grid-template-columns: repeat({columns}, minmax(0, 1fr))"
  role="group"
  aria-label={ariaLabel ?? t('app.icon.label')}
  data-testid={`${testIdPrefix}-picker`}
>
  {#each icons as item (item.id)}
    <button
      type="button"
      class="flex size-5 cursor-pointer items-center justify-center rounded-field text-base-content/70 transition-colors duration-100 focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:outline-none {item.selected
        ? 'bg-selected text-base-content'
        : 'hover:bg-hover'}"
      title={item.label}
      aria-label={item.label}
      aria-pressed={item.selected ? 'true' : 'false'}
      data-testid="{testIdPrefix}-{item.id}"
      onclick={() => onpick(item.id)}
    >
      <Icon name={item.id as IconName} class="h-4 w-4" />
    </button>
  {/each}
</div>
