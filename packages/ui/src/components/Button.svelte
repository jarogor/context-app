<script lang="ts" module>
 import { type VariantProps, tv } from 'tailwind-variants';

 /** Варианты оформления кнопки «Печатного листа».
 *
 * Три веса действия вместо ряда равнозначных кнопок: `primary` — главное
 * действие раздела (одно на экран), `secondary` — обычное, `ghost` —
 * вспомогательное внутри плотных панелей. Опасные действия выделены отдельно.
 * На указателе-пальце (`pointer: coarse`) размеры поднимаются до сенсорной
 * цели (`pointer-coarse:min-h-11` = 44px).
 *
 * `panel` — клавиша панели: действие, принадлежащее самой полосе, а не её
 * содержимому (свернуть меню, вернуться к списку). В покое у неё нет ни
 * заливки, ни тени, ни обводки, ни скругления — только подпись и значок, поэтому
 * она читается частью полосы. Наведение и нажатие подсвечивают её долей
 * основного цвета текста в фоне полосы (`--panel-key-*`): на светлой стороне
 * полоса темнеет, на тёмной светлеет. Подсветка не спорит с формой полосы, а
 * показывает её участок — поэтому клавиша раскладывается по полосе без полей
 * (`self-stretch`, отступы родителя снимаются на месте использования), а не
 * висит плашкой внутри неё. Начертание тише обычной кнопки — без полужирности и
 * на ступень приглушённее цветом, — но подпись различима.
 *
 * Нажатое состояние (`aria-pressed`) клавиша показывает тем же участком полосы,
 * а не цветной плашкой: она остаётся частью полосы и в выбранном виде, поэтому
 * не получает скругления и чужого фона, как обычная кнопка.
 */
 export const buttonVariants = tv({
 base: 'focus-visible:ring-ring/35 inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-[var(--radius)] text-sm font-medium whitespace-nowrap transition-[color,background-color,box-shadow,transform] outline-none focus-visible:ring-[3px] active:translate-y-px disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-45 disabled:active:translate-y-0 [&_svg]:pointer-events-none [&_svg]:shrink-0',
 variants: {
 variant: {
 primary: 'bg-primary text-primary-foreground hover:brightness-110',
 secondary:
 'border border-[var(--border-strong)] bg-[var(--control-surface)] text-foreground hover:bg-[var(--control-surface-hover)]',
 ghost: 'text-muted-foreground hover:bg-surface-hover hover:text-foreground',
 danger: 'bg-destructive text-destructive-foreground hover:brightness-110',
 'ghost-danger':
 'text-destructive hover:bg-destructive-soft ',
 panel:
 'rounded-none bg-transparent font-normal text-[var(--muted-foreground)] shadow-none hover:bg-[var(--panel-key-hover)] hover:text-[var(--foreground)] aria-pressed:bg-[var(--panel-key-active)] aria-pressed:text-[var(--foreground)] active:translate-y-0 active:bg-[var(--panel-key-active)]',
 },
 size: {
 md: 'h-9 px-4 py-2 pointer-coarse:min-h-11',
 sm: 'h-8 gap-1.5 px-3 pointer-coarse:min-h-11',
 icon: 'size-9 [&_svg]:size-[1.125em] pointer-coarse:size-11',
 },
 },
 defaultVariants: {
 variant: 'secondary',
 size: 'md',
 },
 });

 /** Допустимые варианты кнопки. */
 export type ButtonVariant = VariantProps<typeof buttonVariants>['variant'];
</script>

<script lang="ts">
 import type { Snippet } from 'svelte';
 import { cn } from '../utils';

 interface Props {
 /** Вариант оформления. */
 variant?: 'primary'| 'secondary'| 'ghost'| 'danger'| 'ghost-danger'| 'panel';
 /** Размер кнопки. */
 size?: 'md'| 'sm'| 'icon';
 /** Тип кнопки. */
 type?: 'button'| 'submit';
 /** Недоступность. */
 disabled?: boolean;
 /** Дополнительные классы. */
 class?: string;
 /** Подпись-подсказка. */
 title?: string;
 /** Метка доступности. */
 ariaLabel?: string;
 /** Идентификатор для тестов. */
 testId?: string;
 /** Состояние нажатой (активной) кнопки. */
 ariaPressed?: boolean;
 /** Признак текущего элемента набора (`aria-current`). */
 ariaCurrent?: 'page';
 /** Раскрытие связанной области (`aria-expanded`). */
 ariaExpanded?: boolean;
 /** Обработчик нажатия. */
 onclick?: (event: MouseEvent) => void;
 /** Содержимое кнопки. */
 children: Snippet;
 }

 let {
 variant = 'secondary',
 size = 'md',
 type = 'button',
 disabled = false,
 class: className = '',
 title,
 ariaLabel,
 testId,
 ariaPressed,
 ariaCurrent,
 ariaExpanded,
 onclick,
 children,
 }: Props = $props();
</script>

<button
 {type}
 {disabled}
 {title}
 aria-label={ariaLabel}
 aria-pressed={ariaPressed}
 aria-current={ariaCurrent}
 aria-expanded={ariaExpanded}
 data-testid={testId}
 {onclick}
 class={cn(buttonVariants({ variant, size }), className)}
>
 {@render children()}
</button>
