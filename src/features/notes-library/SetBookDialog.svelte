<script lang="ts">
  import { t } from '@context/i18n';
  import { Button, Dialog, Icon, Input, Spinner } from '@context/ui';
  import type { BookChoice } from '../library/library';

  export interface SetBookTarget {
    id: string;
    name: string;
    noteCount: number;
    bookHint: string;
  }

  interface Props {
    open?: boolean;
    target: SetBookTarget | null;
    books: BookChoice[];
    loading?: boolean;
    error?: string;
    onSelect: (book: { key: string; title: string }) => void;
    onPickFile: () => void;
    onClose: () => void;
    onOpenChange?: (open: boolean) => void;
  }

  let {
    open = false,
    target,
    books,
    loading = false,
    error = '',
    onSelect,
    onPickFile,
    onClose,
    onOpenChange,
  }: Props = $props();

  let query = $state('');

  const filtered = $derived.by(() => {
    const needle = query.trim().toLowerCase();
    const matches = books.filter(
      (book) =>
        !needle ||
        book.name.toLowerCase().includes(needle) ||
        book.title.toLowerCase().includes(needle),
    );
    const wanted = (target?.bookHint ?? '').trim().toLowerCase();
    if (!wanted) {
      return matches;
    }
    const rank = (book: BookChoice) =>
      book.name.toLowerCase() === wanted || book.title.toLowerCase() === wanted ? 0 : 1;
    return [...matches].sort((left, right) => rank(left) - rank(right));
  });
</script>

<Dialog
  {open}
  title={t('app.notes.library.bindTitle')}
  onOpenChange={(value) => {
    if (!value) {
      query = '';
      onClose();
    }
    onOpenChange?.(value);
  }}
>
  {#if target}
    <div class="flex flex-col gap-1">
      <p class="role-body text-base-content" data-testid="bind-set-name">
        {t('app.notes.library.bindSetName', { name: target.name })}
      </p>
      <p class="role-caption text-base-content/70" data-testid="bind-set-notes">
        {t('app.note.count', { count: target.noteCount })}
      </p>
      <p class="role-body text-base-content/70" data-testid="bind-set-hint">
        {target.bookHint
          ? t('app.notes.library.bindKnownBook', { name: target.bookHint })
          : t('app.notes.library.bindKnownBookUnknown')}
      </p>
    </div>

    <Input
      bind:value={query}
      placeholder={t('app.notes.library.bindSearch')}
      ariaLabel={t('app.notes.library.bindSearch')}
      icon="search"
      clearable
    />

    {#if error}
      <p class="role-body text-error" data-testid="bind-books-error">{error}</p>
    {:else if loading}
      <p
        class="flex items-center gap-2 role-body text-base-content/70"
        data-testid="bind-books-loading"
      >
        <Spinner class="h-4 w-4" />
        {t('app.loading')}
      </p>
    {:else if books.length === 0}
      <p class="role-body text-base-content/70" data-testid="bind-books-empty">
        {t('app.notes.library.bindNoBooks')}
      </p>
    {:else if filtered.length === 0}
      <p class="role-body text-base-content/70" data-testid="bind-books-not-found">
        {t('app.notes.library.bindNotFound')}
      </p>
    {:else}
      <ul
        class="flex max-h-[20rem] list-none flex-col gap-1.5 overflow-y-auto p-0"
        data-testid="bind-books-list"
      >
        {#each filtered as book (book.key)}
          <li>
            <button
              type="button"
              data-testid="bind-book-item"
              class="flex w-full cursor-pointer items-start gap-2 rounded-field bg-base-200 px-3 py-2 text-left role-body transition-colors [font-family:inherit] hover:bg-base-300"
              title={book.key}
              onclick={() => onSelect({ key: book.key, title: book.title })}
            >
              <Icon name="book" class="mt-0.5 h-4 w-4 shrink-0 text-base-content/70" />
              <span class="flex min-w-0 flex-1 flex-col">
                <span class="truncate">{book.title || book.name}</span>
                <span class="truncate font-mono role-caption text-base-content/70">
                  {book.name}
                </span>
              </span>
            </button>
          </li>
        {/each}
      </ul>
    {/if}

    <div class="flex flex-wrap items-center justify-end gap-2 pt-3">
      <Button variant="ghost" size="sm" onclick={onClose}>
        {t('app.action.undo')}
      </Button>
      <Button variant="secondary" size="sm" onclick={onPickFile}>
        <Icon name="folder" />
        {t('app.notes.library.bindPickFile')}
      </Button>
    </div>
  {/if}
</Dialog>
