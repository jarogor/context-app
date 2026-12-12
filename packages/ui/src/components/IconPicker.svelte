<script lang="ts" module>
  /** Иконка в единой палитре выбора иконок. */
  export interface IconSwatch {
    /** Идентификатор иконки, передаваемый в обработчик выбора. */
    id: string;
    /** Подпись иконки для доступности и подсказки. */
    label: string;
    /** Выбрана ли иконка в данный момент. */
    selected?: boolean;
  }
</script>

<script lang="ts">
  import { cn } from '../utils';
  import Icon, { type IconName } from './Icon.svelte';

  interface Props {
    /** Образцы палитры иконок. */
    icons: IconSwatch[];
    /** Обработчик выбора иконки. */
    onpick: (id: string) => void;
    /** Сброс иконки; без обработчика кнопки сброса нет. */
    onreset?: () => void;
    /** Подпись кнопки сброса для доступности и подсказки. */
    resetLabel?: string;
    /** Метка доступности группы иконок. */
    ariaLabel?: string;
    /** Префикс идентификаторов для проверок. */
    testIdPrefix?: string;
    /** Число колонок сетки: десять иконок стоят двумя рядами по пять. */
    columns?: number;
    /** Дополнительные классы контейнера. */
    class?: string;
  }

  import { t } from '@context/i18n';

  let {
    icons,
    onpick,
    onreset,
    resetLabel,
    ariaLabel,
    testIdPrefix = 'icon',
    columns = 5,
    class: className = '',
  }: Props = $props();
</script>

<!--
  Палитра иконок — сетка кнопок-иконок, как палитра цветов: та же роль в выборе
  оформления, только вместо цвета образец — иконка. Колонок ровно пять, поэтому
  десять иконок стоят двумя ровными рядами, а не рваной строкой. Выбранная
  иконка и иконка под курсором подсвечиваются фоном.

  Сброс стоит сбоку от сетки, а не строкой меню: он относится ко всему выбору
  иконки. Собственной рамки у сетки нет: она стоит внутри меню и всплывающего
  слоя, и лишний контур спорил бы с их обводкой.
-->
<div class={cn('flex items-center gap-1', className)}>
  <div
    class="grid w-[calc(var(--spacing)*33)] justify-items-center gap-1 rounded-[var(--radius)] bg-[var(--picker-surface)] px-2 py-1"
    style="grid-template-columns: repeat({columns}, minmax(0, 1fr))"
    role="group"
    aria-label={ariaLabel ?? t('app.icon.label')}
    data-testid={`${testIdPrefix}-picker`}
  >
    {#each icons as item (item.id)}
      <button
        type="button"
        class="flex size-5 cursor-pointer items-center justify-center rounded-[0.25rem] text-[var(--muted-foreground)] transition-colors duration-100 focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:outline-none {item.selected
          ? 'bg-[var(--surface-selected-soft)] text-[var(--foreground)]'
          : 'hover:bg-[var(--surface-hover)]'}"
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
  {#if onreset}
    <button
      type="button"
      class="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius)] bg-[var(--picker-surface)] text-[var(--muted-foreground)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--foreground)] focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:outline-none"
      title={resetLabel}
      aria-label={resetLabel}
      data-testid={`${testIdPrefix}-reset`}
      onclick={onreset}
    >
      <Icon name="refresh" class="h-4 w-4" />
    </button>
  {/if}
</div>
