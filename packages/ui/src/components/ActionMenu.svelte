<script lang="ts" module>
  export interface MenuAction {
    id: string;
    label: string;
    icon?: IconName;
    separatorBefore?: boolean;
    dangerIcon?: boolean;
    destructive?: boolean;
    disabled?: boolean;
  }

  export interface MenuColor {
    id: string;
    label: string;
    color: string;
    selected?: boolean;
  }

  export interface MenuIcon {
    id: string;
    label: string;
    selected?: boolean;
  }

  export interface MenuMark {
    fill: string;
    ink: string;
  }
</script>

<script lang="ts">
  import { DropdownMenu } from 'bits-ui';
  import { t } from '@context/i18n';
  import { cn } from '../utils';
  import { buttonVariants } from './Button.svelte';
  import ColorPicker from './ColorPicker.svelte';
  import Icon, { type IconName } from './Icon.svelte';
  import Button from './Button.svelte';
  import IconPicker from './IconPicker.svelte';
  import { menuActionIcon } from '../menu-icons';

  interface Props {
    items: MenuAction[];
    onselect?: (id: string) => void;
    colors?: MenuColor[];
    oncolorselect?: (id: string) => void;
    colorsLabel?: string;
    oncolorreset?: () => void;
    colorResetLabel?: string;
    icons?: MenuIcon[];
    oniconselect?: (id: string) => void;
    oniconreset?: () => void;
    iconResetLabel?: string;
    iconsLabel?: string;
    ariaLabel: string;
    title?: string;
    disabled?: boolean;
    class?: string;
    testId?: string;
    plain?: boolean;
    mark?: MenuMark;
  }

  let {
    items,
    onselect,
    colors = [],
    oncolorselect,
    oncolorreset,
    colorResetLabel,
    colorsLabel,
    icons = [],
    oniconselect,
    oniconreset,
    iconResetLabel,
    iconsLabel,
    ariaLabel,
    title,
    disabled = false,
    class: className = '',
    testId,
    plain = false,
    mark,
  }: Props = $props();

  let open = $state(false);

  const swatches = $derived(
    colors.map((color) => ({
      id: color.id,
      label: color.label,
      value: color.color,
      selected: color.selected,
    })),
  );

  const iconSwatches = $derived(
    icons.map((icon) => ({
      id: icon.id,
      label: icon.label,
      selected: icon.selected,
    })),
  );

  function pickColor(id: string): void {
    oncolorselect?.(id);
    open = false;
  }

  function pickIcon(id: string): void {
    oniconselect?.(id);
    open = false;
  }

  function resetColor(): void {
    oncolorreset?.();
  }

  function resetIcon(): void {
    oniconreset?.();
  }

  const triggerClass = $derived(
    cn(
      buttonVariants({ variant: 'secondary', size: 'icon' }),
      plain
        ? ' bg-transparent text-current shadow-none hover:bg-hover data-[state=open]:bg-hover'
        : 'text-base-content/70',
      className,
    ),
  );
  const triggerStyle = $derived(
    mark ? `background-color: ${mark.fill}; color: ${mark.ink};` : undefined,
  );
</script>

<DropdownMenu.Root bind:open>
  <DropdownMenu.Trigger
    {disabled}
    {title}
    aria-label={ariaLabel}
    data-testid={testId}
    class={triggerClass}
    style={triggerStyle}
  >
    <Icon name="more" />
  </DropdownMenu.Trigger>
  
  <DropdownMenu.Portal>
    <DropdownMenu.Content
      sideOffset={4}
      align="end"
      class="overlay-surface text-base-content z-50 min-w-[calc(var(--spacing)*45)] overflow-hidden rounded-box p-1"
    >
      {#if colors.length > 0 || icons.length > 0}
        
        <div class="flex w-full flex-col">
          {#if colors.length > 0}
            <div
              class="flex items-stretch overflow-hidden rounded-field {icons.length >
              0
                ? 'rounded-b-none'
                : ''}"
            >
              <ColorPicker
                colors={swatches}
                onpick={pickColor}
                ariaLabel={colorsLabel ?? t('app.color.choose')}
                testIdPrefix="menu-color"
                class="bg-transparent"
              />
              {#if oncolorreset}
                <Button
                  variant="ghost"
                  size="icon"
                  class="m-1 size-7 shrink-0 self-start"
                  title={colorResetLabel}
                  ariaLabel={colorResetLabel}
                  testId="menu-color-reset"
                  onclick={resetColor}
                >
                  <Icon name="close" class="h-4 w-4" />
                </Button>
              {/if}
            </div>
          {/if}
          {#if colors.length > 0 && icons.length > 0}
            <div class="my-1 h-px bg-line" aria-hidden="true"></div>
          {/if}
          {#if icons.length > 0}
            <div
              class="flex items-stretch overflow-hidden rounded-field {colors.length >
              0
                ? 'rounded-t-none'
                : ''}"
            >
              <IconPicker
                icons={iconSwatches}
                onpick={pickIcon}
                ariaLabel={iconsLabel ?? t('app.icon.choose')}
                testIdPrefix="menu-icon"
                class="bg-transparent"
              />
              {#if oniconreset}
                <Button
                  variant="ghost"
                  size="icon"
                  class="m-1 size-7 shrink-0 self-start"
                  title={iconResetLabel}
                  ariaLabel={iconResetLabel}
                  testId="menu-icon-reset"
                  onclick={resetIcon}
                >
                  <Icon name="close" class="h-4 w-4" />
                </Button>
              {/if}
            </div>
          {/if}
        </div>
      {/if}
      {#if (colors.length > 0 || icons.length > 0) && items.length > 0}
        <div class="my-1 h-px bg-line"></div>
      {/if}
      {#each items as item (item.id)}
        {#if item.separatorBefore && item.id !== items[0]?.id}
          <div class="my-1 h-px bg-line" aria-hidden="true"></div>
        {/if}
        <DropdownMenu.Item
          disabled={item.disabled}
          onSelect={() => onselect?.(item.id)}
          class={cn(
            'data-[highlighted]:bg-hover flex cursor-pointer items-center rounded-field px-2 py-2 text-sm outline-none select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
            item.destructive &&
              'text-error data-[highlighted]:bg-error/10 data-[highlighted]:text-error',
          )}
        >
          {#if menuActionIcon(item.id, item.icon)}
            
            <Icon
              name={menuActionIcon(item.id, item.icon)!}
              class={cn(
                'mr-2 size-4 shrink-0',
                item.dangerIcon ? 'text-error opacity-100' : 'opacity-70',
              )}
            />
          {/if}
          {item.label}
        </DropdownMenu.Item>
      {/each}
    </DropdownMenu.Content>
  </DropdownMenu.Portal>
</DropdownMenu.Root>
