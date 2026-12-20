<script lang="ts" module>
  import { type VariantProps, tv } from 'tailwind-variants';

  /** Варианты оформления значка «Печатного листа».
   *
   * Значок — метка, а не кнопка: тип, состояние, сорт. `default` — акцентный,
   * `muted` — приглушённый, `outline` — тонкий контур без заливки, `success` и
   * `warning` — состояния. */
  export const badgeVariants = tv({
    base: ' focus-visible:ring-primary-500 inline-flex w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-full  px-2 py-0.5 text-xs font-medium whitespace-nowrap transition-[color,box-shadow]',
    variants: {
      variant: {
        default: 'bg-primary-500 text-primary-contrast-500 ',
        muted: 'bg-root-bg-light dark:bg-surface-600 text-surface-700-300 ',
        outline: ' text-surface-700-300 bg-transparent',
        success: ' bg-success-500 text-primary-contrast-500',
        warning: ' bg-warning-500 text-primary-contrast-500',
        danger: ' bg-error-500 text-error-contrast-500',
      },
    },
    defaultVariants: {
      variant: 'muted',
    },
  });

  /** Допустимые варианты значка. */
  export type BadgeVariant = VariantProps<typeof badgeVariants>['variant'];
</script>

<script lang="ts">
  import type { Snippet } from 'svelte';
  import { cn } from '../utils';

  interface Props {
    /** Вариант оформления. */
    variant?: 'default' | 'muted' | 'outline' | 'success' | 'warning' | 'danger';
    /** Дополнительные классы. */
    class?: string;
    /** Inline-стиль: цвет метки данных (например, цвет элемента списка). */
    style?: string;
    /** Подпись-подсказка. */
    title?: string;
    /** Метка для тестов. */
    testId?: string;
    /** Содержимое. */
    children: Snippet;
  }

  let {
    variant = 'muted',
    class: className = '',
    style,
    title,
    testId,
    children,
  }: Props = $props();
</script>

<span class={cn(badgeVariants({ variant }), className)} {style} {title} data-testid={testId}>
  {@render children()}
</span>
