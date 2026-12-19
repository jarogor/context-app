<script lang="ts" module>
  /** Пункт меню действий. */
  export interface MenuAction {
    /** Идентификатор действия. */
    id: string;
    /** Отображаемая подпись. */
    label: string;
    /** Значок слева от подписи; подпись остаётся главным носителем смысла. */
    icon?: IconName;
    /** Отделить пункт от предыдущих: делит меню на смысловые группы. */
    separatorBefore?: boolean;
    /**
     * Значок опасного действия: красный цвет темы.
     *
     * Подпись остаётся обычной, предупреждает именно значок — так пункт не
     * читается как недоступный и при этом привлекает внимание к последствиям.
     */
    dangerIcon?: boolean;
    /** Опасное действие (удаление). */
    destructive?: boolean;
    /** Недоступность пункта. */
    disabled?: boolean;
  }

  /** Образец выбора цвета в меню. */
  export interface MenuColor {
    /** Идентификатор цвета, передаваемый в обработчик выбора. */
    id: string;
    /** Подпись цвета для доступности и подсказки. */
    label: string;
    /** CSS-значение цвета образца. */
    color: string;
    /** Выбран ли цвет в данный момент. */
    selected?: boolean;
  }

  /** Образец выбора иконки в меню. */
  export interface MenuIcon {
    /** Идентификатор иконки, передаваемый в обработчик выбора. */
    id: string;
    /** Подпись иконки для доступности и подсказки. */
    label: string;
    /** Выбрана ли иконка в данный момент. */
    selected?: boolean;
  }

  /** Пара «заливка и подпись» метки пользовательского цвета. */
  export interface MenuMark {
    /** Фон плашки. */
    fill: string;
    /** Цвет подписи на плашке. */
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
  import IconPicker from './IconPicker.svelte';
  import { menuActionIcon } from '../menu-icons';

  interface Props {
    /** Пункты меню. */
    items: MenuAction[];
    /** Обработчик выбора пункта. */
    onselect?: (id: string) => void;
    /** Строка выбора цвета над пунктами меню. */
    colors?: MenuColor[];
    /** Обработчик выбора цвета. */
    oncolorselect?: (id: string) => void;
    /** Метка доступности строки цветов. */
    colorsLabel?: string;
    /** Сброс выбранного цвета; без обработчика кнопки сброса нет. */
    oncolorreset?: () => void;
    /** Подпись кнопки сброса цвета. */
    colorResetLabel?: string;
    /** Сетка выбора иконки над пунктами меню. */
    icons?: MenuIcon[];
    /** Обработчик выбора иконки. */
    oniconselect?: (id: string) => void;
    /** Сброс выбранной иконки; без обработчика кнопки сброса нет. */
    oniconreset?: () => void;
    /** Подпись кнопки сброса иконки. */
    iconResetLabel?: string;
    /** Метка доступности сетки иконок. */
    iconsLabel?: string;
    /** Метка доступности кнопки-триггера. */
    ariaLabel: string;
    /** Подпись-подсказка триггера. */
    title?: string;
    /** Недоступность триггера. */
    disabled?: boolean;
    /** Дополнительные классы триггера. */
    class?: string;
    /** Идентификатор триггера для тестов. */
    testId?: string;
    /**
     * Триггер без собственной плашки: видна только иконка и подсветка при
     * наведении и нажатии.
     *
     * Нужно там, где меню стоит внутри элемента со своим фоном (например, на
     * цветной вкладке): рамка и заливка кнопки спорили бы с ним.
     */
    plain?: boolean;
    /**
     * Цвет метки пользовательского элемента.
     *
     * Меню списка показывает цвет записи своей кнопкой: строки списков
     * остаются одинаковыми, а цвет читается на небольшой кнопке. Без значения
     * кнопка берёт обычные цвета темы.
     */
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

  /** Состояние раскрытия меню: закрываем после выбора цвета. */
  let open = $state(false);

  /** Образцы палитры в форме общего компонента выбора цвета. */
  const swatches = $derived(
    colors.map((color) => ({
      id: color.id,
      label: color.label,
      value: color.color,
      selected: color.selected,
    })),
  );

  /** Образцы иконок в форме общего компонента выбора иконки. */
  const iconSwatches = $derived(
    icons.map((icon) => ({
      id: icon.id,
      label: icon.label,
      selected: icon.selected,
    })),
  );

  /** Выбор цвета и закрытие меню. */
  function pickColor(id: string): void {
    oncolorselect?.(id);
    open = false;
  }

  /** Выбор иконки и закрытие меню. */
  function pickIcon(id: string): void {
    oniconselect?.(id);
    open = false;
  }

  /** Сброс цвета: значение снимается, меню остаётся открытым. */
  function resetColor(): void {
    oncolorreset?.();
  }

  /** Сброс иконки: значение снимается, меню остаётся открытым. */
  function resetIcon(): void {
    oniconreset?.();
  }

  /** Стили кнопки меню: тонкая рамка, как у прочих иконочных действий. */
  const triggerClass = $derived(
    cn(
      buttonVariants({ variant: 'secondary', size: 'icon' }),
      // Без плашки кнопка наследует и фон, и цвет владельца: на цветной вкладке
      // значок остаётся контрастным ей, а не спорит с ней собственной заливкой.
      plain
        ? ' bg-transparent text-current shadow-none hover:bg-surface-50 dark:hover:bg-surface-700 data-[state=open]:bg-surface-50 dark:data-[state=open]:bg-surface-700'
        : 'text-surface-700-300',
      className,
    ),
  );
  /** Стиль кнопки меню, когда элемент несёт пользовательский цвет.
   *
   * Кнопка окрашивается тихой ступенью цвета элемента с собственной подписью:
   * цвет виден сразу, но не спорит с выделением строки и не выглядит тяжелее
   * самого элемента. Строки списков при этом остаются одинаковыми.
   */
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
  <!-- Всплывающий слой приподнимается мягкой тенью: меню читается отрывом от
       подложки на любом фоне, без контурной обводки. -->
  <DropdownMenu.Portal>
    <DropdownMenu.Content
      sideOffset={4}
      align="end"
      class="bg-surface-50 dark:bg-surface-800 text-surface-950-50 z-50 min-w-[calc(var(--spacing)*45)] overflow-hidden rounded-md p-1 shadow-overlay"
    >
      {#if colors.length > 0 || icons.length > 0}
        <!--
          Цвет и иконка — единый блок оформления. Плашку задаёт строка, а не сама
          палитра: тогда кнопка сброса стоит на том же фоне и в тех же границах,
          что и выбор, который она снимает, — видно, к чему она относится. У цвета
          кнопка во всю высоту ряда образцов; у иконок она стоит у первого ряда, а
          не посреди двух — по центру двух рядов она не читалась ни к чему.

          Палитры внутри строк прозрачны: фон и скругление принадлежат строке,
          поэтому стык двух строк не виден, а внешние углы блока скруглены.

          Крестик, а не круговое обновление: обновление читается как загрузка.
        -->
        <div class="flex w-fit flex-col">
          {#if colors.length > 0}
            <div
              class="flex items-stretch overflow-hidden rounded-[var(--radius)] bg-surface-50 dark:bg-surface-600 {icons.length >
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
                <button
                  type="button"
                  class="m-1 flex size-7 shrink-0 cursor-pointer items-center justify-center self-start rounded-[0.25rem] text-surface-700-300 transition-colors hover:bg-surface-50 dark:hover:bg-surface-700 hover:text-surface-950-50 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none"
                  title={colorResetLabel}
                  aria-label={colorResetLabel}
                  data-testid="menu-color-reset"
                  onclick={resetColor}
                >
                  <Icon name="close" class="h-4 w-4" />
                </button>
              {/if}
            </div>
          {/if}
          {#if icons.length > 0}
            <div
              class="flex items-stretch overflow-hidden rounded-[var(--radius)] bg-surface-50 dark:bg-surface-600 {colors.length >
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
                <button
                  type="button"
                  class="m-1 flex size-7 shrink-0 cursor-pointer items-center justify-center self-start rounded-[0.25rem] text-surface-700-300 transition-colors hover:bg-surface-50 dark:hover:bg-surface-700 hover:text-surface-950-50 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none"
                  title={iconResetLabel}
                  aria-label={iconResetLabel}
                  data-testid="menu-icon-reset"
                  onclick={resetIcon}
                >
                  <Icon name="close" class="h-4 w-4" />
                </button>
              {/if}
            </div>
          {/if}
        </div>
      {/if}
      {#if (colors.length > 0 || icons.length > 0) && items.length > 0}
        <div class="my-1 h-px bg-surface-50 dark:bg-surface-600"></div>
      {/if}
      {#each items as item (item.id)}
        {#if item.separatorBefore && item.id !== items[0]?.id}
          <div class="my-1 h-px bg-surface-50 dark:bg-surface-600" aria-hidden="true"></div>
        {/if}
        <DropdownMenu.Item
          disabled={item.disabled}
          onSelect={() => onselect?.(item.id)}
          class={cn(
            'data-[highlighted]:bg-surface-100 dark:data-[highlighted]:bg-surface-700 flex cursor-pointer items-center rounded-sm px-2 py-[calc(var(--spacing)*1.5)] text-sm outline-none select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
            item.destructive &&
              'text-error-700-300 data-[highlighted]:bg-error-100-900 data-[highlighted]:text-error-700-300',
          )}
        >
          {#if menuActionIcon(item.id, item.icon)}
            <!-- Значок стоит слева в своей колонке: подписи пунктов выровнены
                 друг по другу независимо от того, есть ли у пункта значок.
                 Значок берётся из общего каталога по смыслу действия, поэтому
                 одинаковые пункты в разных меню выглядят одинаково. -->
            <Icon
              name={menuActionIcon(item.id, item.icon)!}
              class={cn(
                'mr-2 size-4 shrink-0',
                item.dangerIcon ? 'text-error-700-300 opacity-100' : 'opacity-70',
              )}
            />
          {/if}
          {item.label}
        </DropdownMenu.Item>
      {/each}
    </DropdownMenu.Content>
  </DropdownMenu.Portal>
</DropdownMenu.Root>
