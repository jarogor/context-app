<script lang="ts" module>
  /** Вариант выбора в выпадающем списке. */
  export interface SelectOption {
    /** Машинное значение. */
    value: string;
    /** Отображаемая подпись. */
    label: string;
    /** Недоступность варианта. */
    disabled?: boolean;
  }
</script>

<script lang="ts">
  import { Select as SelectPrimitive } from 'bits-ui';
  import { cn } from '../utils';
  import Icon from './Icon.svelte';

  interface Props {
    /** Текущее значение. */
    value?: string;
    /** Варианты выбора. */
    items: SelectOption[];
    /** Подпись, когда значение не выбрано. */
    placeholder?: string;
    /** Идентификатор для label. */
    id?: string;
    /** Недоступность. */
    disabled?: boolean;
    /** Компактный размер триггера для панелей. */
    size?: 'md' | 'sm';
    /** Дополнительные классы триггера. */
    class?: string;
    /** Метка доступности триггера. */
    ariaLabel?: string;
    /** Обработчик выбора значения. */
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

  /** Передача выбранного значения потребителю. */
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
 'bg-surface-50 dark:bg-surface-800 text-surface-950-50 focus-visible:ring-primary-500 data-[placeholder]:text-surface-700-300 box-border flex w-full cursor-pointer items-center justify-between gap-2 rounded-[var(--radius)] px-3 transition-[color,box-shadow] outline-none focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50 pointer-coarse:min-h-11',
 size === 'sm'? 'h-8 role-caption': 'h-9 text-sm',
 className,
 )}
  >
    <SelectPrimitive.Value {placeholder} class="truncate text-left" />
    <Icon name="chevron-down" class="text-surface-700-300 h-4 w-4" />
  </SelectPrimitive.Trigger>
  <SelectPrimitive.Portal>
    <SelectPrimitive.Content
      class="bg-surface-50 dark:bg-surface-800 text-surface-950-50 z-50 max-h-[var(--bits-select-content-available-height)] min-w-[var(--bits-select-anchor-width)] overflow-hidden rounded-[var(--radius)] shadow-overlay"
      sideOffset={4}
    >
      <SelectPrimitive.Viewport class="p-1">
        {#each items as item (item.value)}
          <SelectPrimitive.Item
            value={item.value}
            label={item.label}
            disabled={item.disabled}
            class="data-[highlighted]:bg-surface-100 dark:data-[highlighted]:bg-surface-700
            data-[selected]:bg-surface-100 dark:data-[selected]:bg-surface-900
            bg-surface-50
            dark:bg-surface-800 flex w-full cursor-pointer items-center gap-2 rounded-sm px-2 py-[calc(var(--spacing)*1.5)] text-sm outline-none select-none data-[selected]:font-medium data-[disabled]:pointer-events-none data-[disabled]:opacity-50"
          >
            {#snippet children({ selected })}
              <span class="flex-1 truncate text-left">{item.label}</span>
              {#if selected}
                <Icon name="check" class="text-primary-700-300 shrink-0" />
              {/if}
            {/snippet}
          </SelectPrimitive.Item>
        {/each}
      </SelectPrimitive.Viewport>
    </SelectPrimitive.Content>
  </SelectPrimitive.Portal>
</SelectPrimitive.Root>
