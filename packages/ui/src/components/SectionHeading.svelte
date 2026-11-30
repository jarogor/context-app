<script lang="ts">
  import type { Snippet } from 'svelte';
  import { cn } from '../utils';

  /**
   * Заголовок блока страницы: название секции и всё, что стоит рядом с ним.
   *
   * Один вид у всех блоков разделов: одинаковый кегль, начертание и отступ до
   * содержимого. Блок настроек, обновлений и сведений — одна и та же роль, и
   * собирать её по месту нельзя: от вида к виду расходились размер и отступы.
   */
  interface Props {
    /** Название блока. */
    title: string;
    /** Содержимое рядом с названием (итог проверки, счётчик). */
    aside?: Snippet;
    /** Действия блока у правого края. */
    actions?: Snippet;
    /** Метка для тестов. */
    testId?: string;
    /** Дополнительные классы (например, перенос на узком окне). */
    class?: string;
  }

  let { title, aside, actions, testId, class: className = '' }: Props = $props();
</script>

<div
  class={cn('mb-3 flex min-w-0 flex-wrap items-center justify-between gap-2', className)}
  data-testid={testId}
  data-block-heading
>
  <div class="flex min-w-0 items-baseline gap-2">
    <h2 class="role-heading shrink-0">{title}</h2>
    {#if aside}
      {@render aside()}
    {/if}
  </div>
  {#if actions}
    <div class="flex flex-none flex-wrap items-center justify-end gap-2">
      {@render actions()}
    </div>
  {/if}
</div>
