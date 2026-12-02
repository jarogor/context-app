<script lang="ts">
  /** Ячейка действий в строке списка.
   *
   * Единое место для меню действий пункта: меню стоит в строке одинаково во всех
   * списках — вкладок, заметок, проектов, библиотек. Отступ задан здесь, у
   * общего компонента, и совпадает с полем карточки (`p-3`): меню прижато к
   * правому краю с тем же шагом, что и текст. Собственные отступы потребителя
   * сюда не добавляются, иначе списки расходятся.
   */
  import type { Snippet } from 'svelte';
  import { cn } from '../utils';

  interface Props {
    /** Меню действий пункта. */
    children: Snippet;
    /** Дополнительные классы обёртки. */
    class?: string;
  }

  let { children, class: className = '' }: Props = $props();
</script>

<div class={cn('flex shrink-0 items-start', className)}>
  {@render children()}
</div>
