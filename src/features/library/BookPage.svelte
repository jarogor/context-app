<script lang="ts">
  import { untrack } from 'svelte';
  import { BookCover, Button, ErrorState, Icon, Input, PathField, Textarea } from '@context/ui';
  import { t } from '@context/i18n';
  import { formatBytes, formatDateTime } from '../../shared/format';
  import { pushDismissLayer } from '../hotkeys/dismiss-layer';
  import type { BookPropertyEntry } from './book-properties';
  import { formatPublishedDate, type BookFormatInfo, type BookWithCover } from './library';

  export type BookPropertyKind = 'author' | 'format' | 'language' | 'tag';

  interface Props {
    book: BookWithCover;
    path: string;
    userEntry: BookPropertyEntry;
    formats: BookFormatInfo[];
    canRead: boolean;
    formatsLoading?: boolean;
    openingFormat: string | null;
    openError: string | null;
    targetProjectName?: string | null;
    addingToProject?: boolean;
    addBlocked?: boolean;
    onOpenFolder: () => void;
    onSaveProperties: (entry: BookPropertyEntry) => void;
    onResetProperties: () => void;
    onAdd: (format: string) => void;
    noteCount?: number;
    noteSetCount?: number;
    onOpen: (format: string) => void;
    onFilterBy: (kind: BookPropertyKind, value: string) => void;
  }

  let {
    book,
    path,
    userEntry,
    formats,
    canRead,
    formatsLoading = false,
    openingFormat,
    openError,
    targetProjectName = null,
    addingToProject = false,
    addBlocked = false,
    onOpenFolder,
    onSaveProperties,
    onResetProperties,
    onAdd,
    onOpen,
    onFilterBy,
    noteCount = 0,
    noteSetCount = 0,
  }: Props = $props();

  const authors = $derived(book.authors.map((author) => author.name));

  const tags = $derived(book.tags.map((tag) => tag.name));

  const published = $derived(formatPublishedDate(book.published));

  const readHint = $derived(
    targetProjectName
      ? t('app.library.book.readIn', { name: targetProjectName })
      : t('app.library.book.readHint'),
  );

  const added = $derived(book.addedAtMillis ? formatDateTime(book.addedAtMillis) : '');

  const description = $derived(book.description?.trim() ?? '');

  const hasOverrides = $derived(
    userEntry.title !== undefined ||
      (userEntry.authors?.length ?? 0) > 0 ||
      userEntry.language !== undefined ||
      userEntry.published !== undefined ||
      userEntry.publisher !== undefined ||
      userEntry.identifier !== undefined ||
      userEntry.description !== undefined ||
      (userEntry.tags?.length ?? 0) > 0,
  );

  let editing = $state(false);

  let activeField = $state<string | null>(null);

  let draft = $state('');

  let activeCommit: (() => void) | null = null;

  let fieldInput = $state<HTMLInputElement | undefined>();

  let fieldArea = $state<HTMLTextAreaElement | undefined>();

  let newAuthor = $state('');

  let newTag = $state('');

  const linkClass =
    'cursor-pointer bg-transparent text-left underline decoration-dotted decoration-base-content/70 decoration-[1px] underline-offset-[0.3em] transition-colors [font-family:inherit] hover:text-primary hover:decoration-primary focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none';

  const fieldButtonClass = 'h-7 shrink-0 px-1.5';

  const tagClass = linkClass;

  function editLabel(field: string): string {
    return t('app.library.book.editField', { field });
  }

  function startField(id: string, value: string, commit: () => void) {
    activeField = id;
    draft = value;
    activeCommit = commit;
  }

  function commitActive() {
    const commit = activeCommit;
    activeCommit = null;
    activeField = null;
    commit?.();
  }

  function cancelActive() {
    activeCommit = null;
    activeField = null;
    draft = '';
  }

  function cancelEditing() {
    cancelActive();
    editing = false;
  }

  function onFieldKeydown(event: KeyboardEvent) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      commitActive();
    }
  }

  function fieldText(value: string): string | undefined {
    const trimmed = value.trim();
    return trimmed ? trimmed : undefined;
  }

  function applyPatch(patch: Partial<BookPropertyEntry>) {
    onSaveProperties({
      title: userEntry.title,
      authors: userEntry.authors,
      language: userEntry.language,
      published: userEntry.published,
      publisher: userEntry.publisher,
      identifier: userEntry.identifier,
      description: userEntry.description,
      tags: userEntry.tags,
      ...patch,
    });
  }

  function editTitle() {
    startField('title', book.title, () => applyPatch({ title: fieldText(draft) }));
  }

  function editDescription() {
    startField('description', description, () =>
      applyPatch({ description: fieldText(draft) }),
    );
  }

  function editLanguage() {
    startField('language', book.language ?? '', () =>
      applyPatch({ language: fieldText(draft) }),
    );
  }

  function editPublished() {
    startField('published', book.published ?? '', () =>
      applyPatch({ published: fieldText(draft) }),
    );
  }

  function editPublisher() {
    startField('publisher', book.publisher ?? '', () =>
      applyPatch({ publisher: fieldText(draft) }),
    );
  }

  function editIdentifier() {
    startField('identifier', book.identifier ?? '', () =>
      applyPatch({ identifier: fieldText(draft) }),
    );
  }

  function editAuthor(index: number) {
    startField(`author-${index}`, authors[index] ?? '', () => {
      const next = [...authors];
      const value = draft.trim();
      if (value) {
        next[index] = value;
      } else {
        next.splice(index, 1);
      }
      applyPatch({ authors: next.length > 0 ? next : undefined });
    });
  }

  function removeAuthor(index: number) {
    const next = authors.filter((_, position) => position !== index);
    applyPatch({ authors: next.length > 0 ? next : undefined });
  }

  function addAuthor() {
    const value = newAuthor.trim();
    if (!value) {
      return;
    }
    applyPatch({ authors: [...authors, value] });
    newAuthor = '';
  }

  function editTag(index: number) {
    startField(`tag-${index}`, tags[index] ?? '', () => {
      const next = [...tags];
      const value = draft.trim();
      if (value) {
        next[index] = value;
      } else {
        next.splice(index, 1);
      }
      applyPatch({ tags: next.length > 0 ? next : undefined });
    });
  }

  function removeTag(index: number) {
    const next = tags.filter((_, position) => position !== index);
    applyPatch({ tags: next.length > 0 ? next : undefined });
  }

  function addTag() {
    const value = newTag.trim();
    if (!value) {
      return;
    }
    applyPatch({ tags: [...tags, value] });
    newTag = '';
  }

  function resetToFile() {
    onResetProperties();
  }

  $effect(() => {
    void book.id;
    untrack(() => {
      editing = false;
      cancelActive();
    });
  });

  $effect(() => {
    if (activeField === null) {
      return;
    }
    const element = fieldInput ?? fieldArea;
    if (!element) {
      return;
    }
    element.focus();
    if (element instanceof HTMLInputElement) {
      element.select();
    }
  });

  $effect(() => {
    if (activeField !== null) {
      return pushDismissLayer(cancelActive);
    }
    if (editing) {
      return pushDismissLayer(() => (editing = false));
    }
  });
</script>


{#snippet fieldActions(label: string, onclick: () => void)}
  <Button
    variant="ghost"
    size="sm"
    class={fieldButtonClass}
    title={editLabel(label)}
    ariaLabel={editLabel(label)}
    {onclick}
  >
    <Icon name="pencil" class="h-3.5 w-3.5" />
  </Button>
{/snippet}

{#snippet editor(label: string, save: () => void, multiline = false)}
  <div class="flex w-full min-w-0 flex-col gap-2">
    {#if multiline}
      <Textarea
        bind:value={draft}
        bind:element={fieldArea}
        ariaLabel={label}
        rows={6}
        onkeydown={onFieldKeydown}
      />
    {:else}
      <Input
        bind:value={draft}
        bind:element={fieldInput}
        ariaLabel={label}
        onkeydown={onFieldKeydown}
      />
    {/if}
    <div class="flex flex-wrap items-center gap-2">
      <Button
        variant="primary"
        size="icon"
        title={t('app.library.book.save')}
        ariaLabel={t('app.library.book.save')}
        testId="book-edit-save"
        onclick={save}
      >
        <Icon name="check" />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        title={t('app.action.undo')}
        ariaLabel={t('app.action.undo')}
        onclick={cancelActive}
      >
        <Icon name="close" />
      </Button>
    </div>
  </div>
{/snippet}

<div
  class="@container relative flex min-h-0 min-w-0 flex-1 flex-col pt-3 tablet:pt-4"
  data-testid="book-page"
>
  
  <div class="absolute top-3 right-4 z-[1] flex flex-wrap items-center justify-end gap-2 tablet:right-6">
    {#if editing && hasOverrides}
      <Button variant="ghost" size="sm" testId="book-edit-reset" onclick={resetToFile}>
        <Icon name="refresh" />
        {t('app.library.book.reset')}
      </Button>
    {/if}
    {#if editing}
      <Button
        variant="ghost"
        size="icon"
        title={t('app.action.undo')}
        ariaLabel={t('app.action.undo')}
        testId="book-edit-cancel"
        onclick={cancelEditing}
      >
        <Icon name="close" />
      </Button>
    {/if}
    <Button
      variant={editing ? 'primary' : 'secondary'}
      size="icon"
      ariaPressed={editing}
      title={editing ? t('app.library.book.editDone') : t('app.library.book.edit')}
      ariaLabel={editing ? t('app.library.book.editDone') : t('app.library.book.edit')}
      testId="book-edit-toggle"
      onclick={() => (editing ? cancelEditing() : (editing = true))}
    >
      <Icon name={editing ? 'check' : 'pencil'} />
    </Button>
  </div>

  <div class="min-h-0 flex-1 overflow-y-auto">
    
    <div
      class="mx-auto grid w-full max-w-[var(--book-page-max-width)] grid-cols-[6.5rem_minmax(0,1fr)] items-start gap-x-4 gap-y-6 px-4 pb-6 [grid-template-areas:'cover_head'_'actions_actions'_'body_body'_'meta_meta'] tablet:px-8 tablet:pb-8 @min-columns:grid-cols-[9rem_minmax(0,1fr)] @min-columns:gap-x-6 @min-columns:[grid-template-areas:'cover_head'_'cover_actions'_'body_body'_'meta_meta'] @min-spread:flex @min-spread:items-start @min-spread:gap-10 desktop:gap-12 large-desktop:gap-14"
    >
      <div
        class="contents @min-spread:flex @min-spread:w-[14rem] @min-spread:shrink-0 @min-spread:flex-col @min-spread:gap-8 desktop:w-[16rem] large-desktop:w-[18rem]"
      >
        <div class="w-full [grid-area:cover] @min-spread:w-[14rem] desktop:w-[16rem] large-desktop:w-[18rem]">
          <BookCover src={book.coverUri ?? null} class="rounded-field" />
        </div>

        
        <div class="flex min-w-0 flex-col gap-6 [grid-area:meta]">
          {#if published || book.language || book.publisher || book.identifier || editing}
            <section class="flex min-w-0 flex-col gap-3" aria-label={t('app.library.book.details')}>
              <dl class="m-0 flex min-w-0 flex-col gap-3" data-testid="book-properties">
                {#if published || editing}
                  <div class="flex min-w-0 flex-col gap-0.5">
                    <dt
                      class="flex min-w-0 items-center gap-2 role-caption text-base-content/70"
                    >
                      <span class="shrink-0">{t('app.library.book.published')}</span>
                      <span
                        class="min-w-6 flex-1"
                        aria-hidden="true"
                      ></span>
                    </dt>
                    {#if activeField === 'published'}
                      <dd class="m-0">
                        {@render editor(
                          t('app.library.book.field.published'),
                          () => commitActive(),
                        )}
                      </dd>
                    {:else}
                      <dd class="m-0 flex min-w-0 items-center gap-1">
                        {#if editing}
                          {@render fieldActions(
                            t('app.library.book.field.published'),
                            editPublished,
                          )}
                        {/if}
                        <span
                          class="min-w-0 break-words role-body"
                          data-testid="book-property-published">{published || '—'}</span
                        >
                      </dd>
                    {/if}
                  </div>
                {/if}

                {#if book.language || editing}
                  <div class="flex min-w-0 flex-col gap-0.5">
                    <dt
                      class="flex min-w-0 items-center gap-2 role-caption text-base-content/70"
                    >
                      <span class="shrink-0">{t('app.library.book.language')}</span>
                      <span
                        class="min-w-6 flex-1"
                        aria-hidden="true"
                      ></span>
                    </dt>
                    {#if activeField === 'language'}
                      <dd class="m-0">
                        {@render editor(
                          t('app.library.book.field.language'),
                          () => commitActive(),
                        )}
                      </dd>
                    {:else}
                      <dd class="m-0 flex min-w-0 items-center gap-1">
                        {#if editing}
                          {@render fieldActions(
                            t('app.library.book.field.language'),
                            editLanguage,
                          )}
                        {/if}
                        {#if book.language}
                          <button
                            type="button"
                            class="{linkClass} min-w-0 break-words role-body"
                            title={t('app.library.book.filterBy', { value: book.language })}
                            data-testid="book-property-language"
                            onclick={() => onFilterBy('language', book.language as string)}
                          >
                            {book.language}
                          </button>
                        {:else}
                          <span class="min-w-0 role-body text-base-content/70">—</span>
                        {/if}
                      </dd>
                    {/if}
                  </div>
                {/if}

                {#if book.publisher || editing}
                  <div class="flex min-w-0 flex-col gap-0.5">
                    <dt
                      class="flex min-w-0 items-center gap-2 role-caption text-base-content/70"
                    >
                      <span class="shrink-0">{t('app.library.book.publisher')}</span>
                      <span
                        class="min-w-6 flex-1"
                        aria-hidden="true"
                      ></span>
                    </dt>
                    {#if activeField === 'publisher'}
                      <dd class="m-0">
                        {@render editor(
                          t('app.library.book.field.publisher'),
                          () => commitActive(),
                        )}
                      </dd>
                    {:else}
                      <dd class="m-0 flex min-w-0 items-center gap-1">
                        {#if editing}
                          {@render fieldActions(
                            t('app.library.book.field.publisher'),
                            editPublisher,
                          )}
                        {/if}
                        <span
                          class="min-w-0 break-words role-body"
                          data-testid="book-property-publisher">{book.publisher || '—'}</span
                        >
                      </dd>
                    {/if}
                  </div>
                {/if}

                {#if book.identifier || editing}
                  <div class="flex min-w-0 flex-col gap-0.5">
                    <dt
                      class="flex min-w-0 items-center gap-2 role-caption text-base-content/70"
                    >
                      <span class="shrink-0">{t('app.library.book.identifier')}</span>
                      <span
                        class="min-w-6 flex-1"
                        aria-hidden="true"
                      ></span>
                    </dt>
                    {#if activeField === 'identifier'}
                      <dd class="m-0">
                        {@render editor(
                          t('app.library.book.field.identifier'),
                          () => commitActive(),
                        )}
                      </dd>
                    {:else}
                      <dd class="m-0 flex min-w-0 items-center gap-1">
                        {#if editing}
                          {@render fieldActions(
                            t('app.library.book.field.identifier'),
                            editIdentifier,
                          )}
                        {/if}
                        <span
                          class="min-w-0 break-words role-body"
                          data-testid="book-property-identifier">{book.identifier || '—'}</span
                        >
                      </dd>
                    {/if}
                  </div>
                {/if}
              </dl>
            </section>
          {/if}

        </div>
      </div>

      <div
        class="contents @min-spread:flex @min-spread:min-w-0 @min-spread:flex-1 @min-spread:flex-col @min-spread:gap-8"
      >
        
        <div class="flex min-w-0 flex-col gap-2 [grid-area:head]">
          {#if editing}
            <div class="flex flex-col gap-2" data-testid="book-authors-edit">
              {#each authors as author, index (index)}
                {#if activeField === `author-${index}`}
                  {@render editor(t('app.library.book.field.author'), () => commitActive())}
                {:else}
                  <div class="flex min-w-0 items-center gap-1" data-testid="book-author-{index}">
                    <span class="flex shrink-0 items-center gap-0.5">
                      {@render fieldActions(
                        t('app.library.book.field.author'),
                        () => editAuthor(index),
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        class={fieldButtonClass}
                        title={t('app.library.book.removeAuthor')}
                        ariaLabel={t('app.library.book.removeAuthor')}
                        testId="book-author-remove-{index}"
                        onclick={() => removeAuthor(index)}
                      >
                        <Icon name="close" class="h-3.5 w-3.5" />
                      </Button>
                    </span>
                    <span class="min-w-0 break-words role-heading">{author}</span>
                  </div>
                {/if}
              {/each}
              <div class="flex min-w-0 items-center gap-2">
                <Input
                  bind:value={newAuthor}
                  ariaLabel={t('app.library.book.addAuthor')}
                  placeholder={t('app.library.book.addAuthor')}
                  onkeydown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      addAuthor();
                    }
                  }}
                />
                <Button
                  variant="secondary"
                  size="icon"
                  title={t('app.library.book.addAuthor')}
                  ariaLabel={t('app.library.book.addAuthor')}
                  testId="book-author-add"
                  disabled={!newAuthor.trim()}
                  onclick={addAuthor}
                >
                  <Icon name="plus" />
                </Button>
              </div>
            </div>
          {:else if authors.length > 0}
            <p class="m-0 role-heading">
              <button
                type="button"
                class="{linkClass} text-base-content/70"
                title={t('app.library.book.filterBy', { value: authors.join(', ') })}
                data-testid="book-author-link"
                onclick={() => onFilterBy('author', authors[0])}
              >
                {authors.join(', ')}
              </button>
            </p>
          {/if}

          {#if activeField === 'title'}
            {@render editor(t('app.library.book.field.title'), () => commitActive())}
          {:else}
            <div class="mt-2 flex min-w-0 items-start gap-1">
              {#if editing}
                {@render fieldActions(t('app.library.book.field.title'), editTitle)}
              {/if}
              <h1 class="min-w-0 role-display text-base-content" data-testid="book-title">
                {book.title}
              </h1>
            </div>
          {/if}

          
          {#if editing}
            <div
              class="mt-2 flex flex-col gap-2 pt-3"
              data-testid="book-tags-edit"
            >
              {#each tags as tag, index (index)}
                {#if activeField === `tag-${index}`}
                  {@render editor(t('app.library.book.field.tag'), () => commitActive())}
                {:else}
                  <div class="flex min-w-0 items-center gap-1" data-testid="book-tag-{index}">
                    <span class="flex shrink-0 items-center gap-0.5">
                      {@render fieldActions(
                        t('app.library.book.field.tag'),
                        () => editTag(index),
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        class={fieldButtonClass}
                        title={t('app.library.book.removeTag')}
                        ariaLabel={t('app.library.book.removeTag')}
                        testId="book-tag-remove-{index}"
                        onclick={() => removeTag(index)}
                      >
                        <Icon name="close" class="h-3.5 w-3.5" />
                      </Button>
                    </span>
                    <span class="min-w-0 break-words role-body">{tag}</span>
                  </div>
                {/if}
              {/each}
              <div class="flex min-w-0 items-center gap-2">
                <Input
                  bind:value={newTag}
                  ariaLabel={t('app.library.book.addTag')}
                  placeholder={t('app.library.book.addTag')}
                  onkeydown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      addTag();
                    }
                  }}
                />
                <Button
                  variant="secondary"
                  size="icon"
                  title={t('app.library.book.addTag')}
                  ariaLabel={t('app.library.book.addTag')}
                  testId="book-tag-add"
                  disabled={!newTag.trim()}
                  onclick={addTag}
                >
                  <Icon name="plus" />
                </Button>
              </div>
            </div>
          {:else if tags.length > 0}
            <p
              class="m-0 mt-2 flex flex-wrap items-center pt-3 role-body"
              data-testid="book-tags"
            >
              {#each tags as tag, index (tag)}
                {#if index > 0}
                  <span
                    class="mx-2 text-base-content/70"
                    aria-hidden="true">·</span
                  >
                {/if}
                <button
                  type="button"
                  class={tagClass}
                  title={t('app.library.book.filterBy', { value: tag })}
                  onclick={() => onFilterBy('tag', tag)}
                >
                  {tag}
                </button>
              {/each}
            </p>
          {/if}
        </div>

        
        {#if noteCount > 0}
          <p
            class="m-0 flex flex-wrap items-center gap-2 role-caption text-base-content/70"
            data-testid="book-notes"
          >
            <Icon name="note" class="h-3.5 w-3.5 shrink-0" />
            {t('app.library.book.notes', { count: noteCount })}
            {#if noteSetCount > 1}
              <span>·</span>
              <span>{t('app.library.book.noteSets', { count: noteSetCount })}</span>
            {/if}
          </p>
        {/if}

        
        <div class="flex min-w-0 flex-col gap-3 [grid-area:actions]">
          {#if formatsLoading}
            <div
              class="flex flex-col gap-2"
              role="status"
              aria-label={t('app.loading')}
              data-testid="book-formats-loading"
            >
              <span
                class="skeleton h-9 w-full max-w-[18rem]"
                aria-hidden="true"
              ></span>
              <span
                class="skeleton h-9 w-full max-w-[18rem]"
                aria-hidden="true"
              ></span>
            </div>
          {:else if formats.length > 0}
            
            <div
              class="card flex flex-col divide-y divide-base-content/10 overflow-hidden rounded-box border border-base-content/10 bg-base-100"
              role="list"
              data-testid="book-formats"
            >
              {#each formats as entry (entry.format)}
                <div
                  class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-3 py-3"
                  role="listitem"
                  data-testid="book-format-{entry.format}"
                >
                  <button
                    type="button"
                    class="{linkClass} text-sm font-medium tracking-[0.04em]"
                    title={t('app.library.book.filterBy', { value: entry.format.toUpperCase() })}
                    data-testid="book-format-link-{entry.format}"
                    onclick={() => onFilterBy('format', entry.format)}
                  >
                    {entry.format.toUpperCase()}
                  </button>
                  <span class="flex shrink-0 items-center gap-2">
                    {#if entry.readable && !addBlocked}
                      
                      <Button
                        variant="primary"
                        title={readHint}
                        testId="book-read-{entry.format}"
                        onclick={() => onAdd(entry.format)}
                      >
                        <Icon name="book" />
                        {addingToProject
                          ? t('app.library.addTo.addTab')
                          : t('app.library.book.read')}
                      </Button>
                    {/if}
                    <Button
                      variant="secondary"
                      title={t('app.library.book.openHint')}
                      disabled={openingFormat === entry.format}
                      testId="book-open-{entry.format}"
                      onclick={() => onOpen(entry.format)}
                    >
                      <Icon name="external-link" />
                      {openingFormat === entry.format
                        ? t('app.library.book.opening')
                        : t('app.action.open')}
                    </Button>
                  </span>
                </div>
              {/each}
            </div>
          {/if}

          {#if !formatsLoading && !canRead}
            <p
              class="flex items-start gap-2 role-body text-warning"
              data-testid="book-unsupported"
            >
              <Icon name="flag" class="mt-0.5 h-4 w-4 shrink-0" />
              <span>{t('app.library.book.formatUnsupported')}</span>
            </p>
          {/if}
        </div>

        
        <div class="flex min-w-0 flex-col gap-6 [grid-area:body]">
          {#if description || editing}
            <section class="flex min-w-0 flex-col gap-2" aria-labelledby="book-about-title">
              <div class="flex min-w-0 items-center gap-1">
                {#if editing && activeField !== 'description'}
                  {@render fieldActions(t('app.library.book.field.description'), editDescription)}
                {/if}
                <h2 id="book-about-title" class="role-title text-base-content">
                  {t('app.library.book.description')}
                </h2>
              </div>
              {#if activeField === 'description'}
                {@render editor(t('app.library.book.descriptionField'), () => commitActive(), true)}
              {:else if description}
                <p
                  class="m-0 max-w-[68ch] break-words whitespace-pre-line role-body text-base-content"
                  data-testid="book-description"
                >
                  {description}
                </p>
              {:else if editing}
                <button type="button" class={linkClass} onclick={editDescription}>
                  {t('app.library.book.addDescription')}
                </button>
              {/if}
            </section>
          {/if}

          {#if openError}
            <ErrorState message={openError} />
          {/if}

          {#if path || book.size !== undefined || added}
            
            <section class="flex min-w-0 flex-col gap-2" data-testid="book-file">
              <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
                {#if path}
                  <Button
                    variant="secondary"
                    size="sm"
                    title={t('app.library.book.openFolder')}
                    testId="book-open-folder"
                    onclick={onOpenFolder}
                  >
                    <Icon name="folder" />
                    {t('app.library.book.openFolderShort')}
                  </Button>
                {/if}
                {#if book.size !== undefined}
                  <span
                    class="inline-flex items-center gap-1.5 role-caption text-base-content/70"
                    title={t('app.library.book.size')}
                    aria-label={`${t('app.library.book.size')}: ${formatBytes(book.size)}`}
                  >
                    <Icon name="layers" class="h-3.5 w-3.5" />
                    <span data-testid="book-property-size">{formatBytes(book.size)}</span>
                  </span>
                {/if}
                {#if added}
                  <span
                    class="inline-flex items-center gap-1.5 role-caption text-base-content/70"
                    title={t('app.library.book.added')}
                    aria-label={`${t('app.library.book.added')}: ${added}`}
                  >
                    <Icon name="calendar" class="h-3.5 w-3.5" />
                    <span data-testid="book-property-added">{added}</span>
                  </span>
                {/if}
              </div>
              {#if path}
                
                <PathField value={path} testId="book-property-path" />
              {/if}
            </section>
          {/if}
        </div>
      </div>
    </div>
  </div>
</div>
