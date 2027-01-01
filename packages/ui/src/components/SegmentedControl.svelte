<script lang="ts" module>
  import type { IconName } from './Icon.svelte';

  export interface SegmentedItem {
    value: string;
    label: string;
    icon: IconName;
  }
</script>

<script lang="ts">
  import { cn } from '../utils';
  import Button from './Button.svelte';
  import Icon from './Icon.svelte';

  interface Props {
    items: SegmentedItem[];
    value: string;
    ariaLabel: string;
    onchange: (value: string) => void;
    class?: string;
  }

  let { items, value, ariaLabel, onchange, class: className = '' }: Props = $props();
</script>


<div
  class={cn(
    'join shrink-0 gap-0',
    className,
  )}
  role="group"
  aria-label={ariaLabel}
>
  {#each items as item (item.value)}
    <Button
      variant={value === item.value ? 'selected' : 'secondary'}
      size="icon"
      title={item.label}
      ariaLabel={item.label}
      ariaPressed={value === item.value}
      class="join-item shrink-0 [&_svg]:size-4"
      onclick={() => onchange(item.value)}
    >
      <Icon name={item.icon} />
    </Button>
  {/each}
</div>
