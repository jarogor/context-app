<script lang="ts">
  import { Badge, RowActions } from '@context/ui';
  import type { Snippet } from 'svelte';
  import { formatDateTime } from '../../shared/format';
  import { noteColorMark, noteTypeLabel, type NoteListItem } from './notes';

  interface Props {
    item: NoteListItem;
    selected?: boolean;
    onclick?: (note: NoteListItem['note']) => void;
    static?: boolean;
    actions?: Snippet;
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
  class="card group relative flex shrink-0 flex-col rounded-box border border-base-content/10 px-3 py-2.5 text-base-content transition-[background-color,color] {isStatic
    ? 'bg-base-100'
    : selected
      ? 'bg-primary/15 text-base-content'
      : 'bg-base-100 hover:bg-base-200'}"
  data-testid="notes-item"
  data-color={item.note.color}
  data-selected={selected ? 'true' : 'false'}
>
  <div class="flex items-start gap-2">
    <div class="min-w-0 flex-1 text-left">
      {#if isStatic}
        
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
