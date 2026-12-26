<script lang="ts" module>
  import { type VariantProps, tv } from 'tailwind-variants';

  /** Варианты оформления значка «Печатного листа».
   *
   * Значок — метка, а не кнопка: тип, состояние, сорт. `default` — акцентный,
   * `muted` — приглушённый, `outline` — тонкий контур без заливки, `success` и
   * `warning` — состояния. */
  export const badgeVariants = tv({
    base: 'badge text-xs',
    variants: {
      variant: {
        default: 'badge-primary',
        muted: 'badge-ghost',
        outline: 'badge-outline',
        success: 'badge-success',
        warning: 'badge-warning',
        danger: 'badge-error',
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
