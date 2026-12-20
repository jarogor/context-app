<script lang="ts">
  import { Badge, RowActions } from '@context/ui';
  import type { Snippet } from 'svelte';
  import { formatDateTime } from '../../shared/format';
  import { noteColorMark, noteTypeLabel, type NoteListItem } from './notes';

  /** Общая карточка заметки в списке: тип, место, дата и содержимое.
   *
   * Один компонент на все списки заметок — панель проекта и реестр
   * заметок, — чтобы вид и поведение записи не расходились. Основная область
   * кликабельна, а действия и дополнительное содержимое передаются снаружи
   * снипетами.
   *
   * Строка заметки — отдельная карточка в любом списке: в панели она стоит на
   * полосе (`--panel`), в раскрытом наборе — на поверхности набора (`--panel`),
   * и собственный фон (`--card`) отделяет её от окружения. Выбранная заметка
   * получает поверхность выбора, наведение — ступень наведения. Без своего
   * фона заметки сливались с подложкой и друг с другом, особенно короткие
   * цитаты в одну букву.
   *
   * Цвет заметки живёт на лейбле её типа, а не полосой сбоку: полоса добавляла
   * строке второй край и спорила с фоном.
   */
  interface Props {
    /** Элемент списка заметок. */
    item: NoteListItem;
    /** Отмечена ли заметка как выбранная. */
    selected?: boolean;
    /** Переход к заметке в книге. */
    onclick?: (note: NoteListItem['note']) => void;
    /**
     * Заметка — только содержимое, без действия.
     *
     * В раскрытом наборе реестра заметки читают, а не открывают: нажатие по
     * строке набора ведёт к книге, и отдельное действие у самой заметки было бы
     * ложным — курсор и подсветка обещали переход, которого нет.
     */
    static?: boolean;
    /** Правый блок действий над заметкой. */
    actions?: Snippet;
    /** Дополнительное содержимое под карточкой (например, форма правки). */
    children?: Snippet;
  }

  let {
    item,
    selected = false,
    onclick,
    static: isStatic = false,
    actions,
    children,
  }: Props = $props();

  /** Метка цвета заметки: заливка и подпись на ней. */
  const mark = $derived(noteColorMark(item.note.color));
</script>

{#snippet content()}
  <span class="mb-1 flex items-center gap-2">
    <span data-testid="notes-item-type">
      <Badge style="background: {mark.fill}; color: {mark.ink};"
        >{noteTypeLabel(item.note.type)}</Badge
      >
    </span>
    {#if item.place}
      <span class="role-caption" data-testid="notes-item-place">{item.place}</span>
    {/if}
    <span class="ml-auto role-caption" data-testid="notes-item-date"
      >{formatDateTime(item.createdAtMillis)}</span
    >
  </span>
  <span class="block role-body">{item.name}</span>
  {#if item.note.title.trim() && item.preview}
    <span class="mt-0.5 block whitespace-pre-wrap role-caption italic" data-testid="notes-item-preview"
      >«{item.preview}»</span
    >
  {/if}
  {#if item.note.comment}
    <span class="mt-0.5 block whitespace-pre-wrap role-caption" data-testid="notes-item-comment"
      >{item.note.comment}</span
    >
  {/if}
{/snippet}

<li
  class="group relative flex shrink-0 flex-col rounded-[var(--radius)] px-3 py-2.5 {isStatic
    ? 'bg-root-bg-light dark:bg-surface-800 text-surface-950-50'
    : selected
      ? 'bg-root-bg-light dark:bg-surface-600 text-surface-950-50 transition-[background-color,color]'
      : 'bg-surface-50 dark:bg-surface-800 text-surface-950-50 transition-[background-color,color] hover:bg-surface-200 dark:hover:bg-surface-700'}"
  data-testid="notes-item"
  data-color={item.note.color}
  data-selected={selected ? 'true' : 'false'}
>
  <div class="flex items-start gap-2">
    <div class="min-w-0 flex-1 text-left">
      {#if isStatic}
        <!-- Статичная заметка — не кнопка: в раскрытом наборе реестра её читают,
             а не открывают. Кнопка обещала бы действие курсором и подсветкой,
             а нажатие ведёт в книгу всей строкой набора. -->
        <span class="block">
          {@render content()}
        </span>
      {:else}
        <button
          type="button"
          class="w-full min-w-0 cursor-pointer text-left [font-family:inherit]"
          data-testid="notes-item-link"
          onclick={() => onclick?.(item.note)}
        >
          {@render content()}
        </button>
      {/if}
    </div>
    {#if actions}
      <RowActions>
        {@render actions?.()}
      </RowActions>
    {/if}
  </div>
  {@render children?.()}
</li>
