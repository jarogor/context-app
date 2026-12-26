<script lang="ts">
  import type { Snippet } from 'svelte';
  import { cn } from '../utils';

  /**
   * Пункт бокового меню раздела — та же строка списка, что и `ListRow`.
   *
   * Меню навигации не вводит собственного вида: выбранный пункт отмечается
   * фоном (`bg-base-content/20`) и акцентным начертанием, наведение — фоном
   * `bg-base-content/10`, скругление — `rounded-field`. Контурная полоса слева
   * раньше выбивалась из остальных списков и делала пункт «квадратным» в
   * противовес мягким карточкам интерфейса.
   */
  interface Props {
    /** Выбранный пункт. */
    active?: boolean;
    /** Недоступность. */
    disabled?: boolean;
    /** Дополнительные классы. */
    class?: string;
    /** Обработчик выбора. */
    onclick?: (event: MouseEvent) => void;
    /** Содержимое пункта. */
    children: Snippet;
  }

  let {
    active = false,
    disabled = false,
    class: className = '',
    onclick,
    children,
  }: Props = $props();
</script>

<button
  type="button"
  {disabled}
  aria-current={active ? 'page' : undefined}
  {onclick}
  class={cn(
    'w-full cursor-pointer rounded-field px-3 py-2 text-left text-sm transition-colors [font-family:inherit] disabled:cursor-not-allowed disabled:opacity-50 pointer-coarse:min-h-11',
    active
      ? 'bg-base-content/20 font-semibold text-base-content'
      : 'text-base-content/70 hover:bg-base-content/10 hover:text-base-content',
    className,
  )}
>
  {@render children()}
</button>
