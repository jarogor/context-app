<script lang="ts" module>
  export interface SelectOption {
    value: string;
    label: string;
    disabled?: boolean;
  }
</script>

<script lang="ts">
  import { Select as SelectPrimitive } from 'bits-ui';
  import { cn } from '../utils';
  import Icon from './Icon.svelte';

  interface Props {
    value?: string;
    items: SelectOption[];
    placeholder?: string;
    id?: string;
    disabled?: boolean;
    size?: 'md' | 'sm';
    class?: string;
    ariaLabel?: string;
    onchange?: (value: string) => void;
  }

  let {
    value = $bindable(''),
    items,
    placeholder,
    id,
    disabled = false,
    size = 'md',
    class: className = '',
    ariaLabel,
    onchange
  }: Props = $props();

  function handleValueChange(next: string) {
    onchange?.(next);
  }
</script>

<SelectPrimitive.Root
  type="single"
  {items}
  bind:value
  {disabled}
  onValueChange={handleValueChange}
>
  <SelectPrimitive.Trigger
    {id}
    aria-label={ariaLabel}
    class={cn(
      'select w-full border-base-content/15 bg-base-100',
      size === 'sm' && 'select-sm',
      className,
    )}
  >
    <SelectPrimitive.Value {placeholder} class="truncate text-left" />
  </SelectPrimitive.Trigger>
  <SelectPrimitive.Portal>
    <SelectPrimitive.Content
      class="dropdown-content surface-popup bg-base-100 text-base-content z-50 max-h-[var(--bits-select-content-available-height)] min-w-[var(--bits-select-anchor-width)] overflow-hidden rounded-box"
      sideOffset={4}
    >
      <SelectPrimitive.Viewport class="menu p-1">
        {#each items as item (item.value)}
          <SelectPrimitive.Item
            value={item.value}
            label={item.label}
            disabled={item.disabled}
            class="data-[highlighted]:bg-base-content/10 data-[selected]:bg-base-200 flex w-full cursor-pointer items-center gap-2 rounded-field px-2 py-[calc(var(--spacing)*1.5)] text-sm outline-none select-none data-[selected]:font-medium data-[disabled]:pointer-events-none data-[disabled]:opacity-50"
          >
            {#snippet children({ selected })}
              <span class="flex-1 truncate text-left">{item.label}</span>
              {#if selected}
                <Icon name="check" class="text-primary shrink-0" />
              {/if}
            {/snippet}
          </SelectPrimitive.Item>
        {/each}
      </SelectPrimitive.Viewport>
    </SelectPrimitive.Content>
  </SelectPrimitive.Portal>
</SelectPrimitive.Root>
