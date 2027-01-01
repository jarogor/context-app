<script lang="ts" module>
  export interface ColorSwatch {
    id: string;
    label: string;
    value: string;
    selected?: boolean;
  }
</script>

<script lang="ts">
  import { cn } from '../utils';

  interface Props {
    colors: ColorSwatch[];
    onpick: (id: string) => void;
    ariaLabel?: string;
    testIdPrefix?: string;
    size?: 'md' | 'sm';
    class?: string;
  }

  import { t } from '@context/i18n';

  let {
    colors,
    onpick,
    ariaLabel,
    testIdPrefix = 'color',
    size = 'md',
    class: className = '',
  }: Props = $props();

  const SWATCH_SIZE = { md: 5, sm: 4 };
  const SWATCH_GAP = { md: 1, sm: 0.75 };
  const PICKER_CHROME = 4;

  const pickerWidth = $derived(
    Number(
      (
        SWATCH_SIZE[size] * colors.length +
        Math.max(0, colors.length - 1) * SWATCH_GAP[size] +
        PICKER_CHROME
      ).toFixed(2),
    ),
  );
</script>


<div
  class={cn(
    'inline-flex h-10 items-center gap-[calc(var(--spacing)*1)] rounded-field bg-base-200 px-2 py-1',
    size === 'sm' && 'h-8 gap-[calc(var(--spacing)*0.75)] py-[0.1875rem]',
    className,
  )}
  style="width: calc(var(--spacing) * {pickerWidth})"
  role="group"
  aria-label={ariaLabel ?? t('app.color.label')}
  data-testid={`${testIdPrefix}-picker`}
>
  {#each colors as color (color.id)}
    <button
      type="button"
      class="group flex shrink-0 cursor-pointer items-center justify-center focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:outline-none {size ===
      'sm'
        ? 'size-4'
        : 'size-5'}"
      title={color.label}
      aria-label={color.label}
      aria-pressed={color.selected ? 'true' : 'false'}
      data-testid="{testIdPrefix}-{color.id}"
      onclick={() => onpick(color.id)}
    >
      
      <span
        class="transition-[width,height,border-radius] duration-100 {color.selected
          ? 'size-full rounded-selector'
          : 'size-[60%] rounded-full group-hover:size-full'}"
        style="background: {color.value}"
        aria-hidden="true"
      ></span>
    </button>
  {/each}
</div>
