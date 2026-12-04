<script lang="ts">
  import { untrack } from 'svelte';
  import { BookCover, Button, ErrorState, Icon, Input, PathField, Textarea } from '@context/ui';
  import { t } from '@context/i18n';
  import { formatBytes, formatDateTime } from '../../shared/format';
  import { pushDismissLayer } from '../hotkeys/dismiss-layer';
  import type { BookPropertyEntry } from './book-properties';
  import { formatPublishedDate, type BookFormatInfo, type BookWithCover } from './library';

  /** Свойство книги, по которому можно перейти к списку с фильтром. */
  export type BookPropertyKind = 'author' | 'format' | 'language' | 'tag';

  interface Props {
    /** Открытая книга. */
    book: BookWithCover;
    /** Абсолютный путь файла книги. */
    path: string;
    /** Текущая правка свойств книги (пустая, если книги не правили). */
    userEntry: BookPropertyEntry;
    /** Файлы-содержимое книги: формат и поддерживается ли он чтением. */
    formats: BookFormatInfo[];
    /** Читается ли книга здесь хотя бы в одном формате. */
    canRead: boolean;
    /** Идёт ли загрузка списка форматов чтения. */
    formatsLoading?: boolean;
    /** Формат, файл которого сейчас открывается (или null). */
    openingFormat: string | null;
    /** Ошибка открытия файла книги. */
    openError: string | null;
    /** Имя текущего проекта; null — проект ещё не выбран. */
    targetProjectName?: string | null;
    /** Идёт добавление в проект из каталога: главное действие — «вкладкой». */
    addingToProject?: boolean;
    /** Открытие папки с файлом книги. */
    onOpenFolder: () => void;
    /** Сохранение правок свойств книги. */
    onSaveProperties: (entry: BookPropertyEntry) => void;
    /** Возврат к значениям файла: правка книги удаляется. */
    onResetProperties: () => void;
    /** Открытие файла заданного формата вкладкой проекта. */
    onAdd: (format: string) => void;
    /** Сколько заметок у книги во всех наборах. */
    noteCount?: number;
    /** Сколько наборов заметок у книги. */
    noteSetCount?: number;
    /** Подборки, в которые входит книга. */
    collections?: { id: string; name: string }[];
    /** Подборки, в которые книгу можно добавить. */
    availableCollections?: { id: string; name: string }[];
    /** Добавление книги в подборку. */
    onAddToCollection?: (collectionId: string) => void;
    /** Удаление книги из подборки. */
    onRemoveFromCollection?: (collectionId: string) => void;
    /** Открытие файла заданного формата. */
    onOpen: (format: string) => void;
    /** Переход к списку книг с фильтром по свойству. */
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
    onOpenFolder,
    onSaveProperties,
    onResetProperties,
    onAdd,
    onOpen,
    onFilterBy,
    noteCount = 0,
    noteSetCount = 0,
    collections = [],
    availableCollections = [],
    onAddToCollection,
    onRemoveFromCollection,
  }: Props = $props();

  /** Авторы книги списком. */
  const authors = $derived(book.authors.map((author) => author.name));

  /** Теги книги. */
  const tags = $derived(book.tags.map((tag) => tag.name));

  /** Дата выхода книги. */
  const published = $derived(formatPublishedDate(book.published));

  /** Подсказка кнопки чтения: называет проект, куда пойдёт книга. */
  const readHint = $derived(
    targetProjectName
      ? t('app.library.book.readIn', { name: targetProjectName })
      : t('app.library.book.readHint'),
  );

  /** Формат, который откроется чтением: по нему идёт «Открыть в проекте». */
  const readableFormat = $derived(
    formats.find((entry) => entry.readable)?.format ?? null,
  );

  /** Дата добавления файла в библиотеку. */
  const added = $derived(book.addedAtMillis ? formatDateTime(book.addedAtMillis) : '');

  /** Описание книги. */
  const description = $derived(book.description?.trim() ?? '');

  /** Есть ли у книги правка, которую можно снять. */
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

  /** Режим правки сведений: включён переключателем в шапке. */
  let editing = $state(false);

  /** Поле, открытое для правки по месту (или null). */
  let activeField = $state<string | null>(null);

  /** Значение поля в правке. */
  let draft = $state('');

  /** Сохранение открытого поля: у каждого поля своё. */
  let activeCommit: (() => void) | null = null;

  /** Поле ввода однострочного значения. */
  let fieldInput = $state<HTMLInputElement | undefined>();

  /** Поле ввода описания. */
  let fieldArea = $state<HTMLTextAreaElement | undefined>();

  /** Черновик нового автора. */
  let newAuthor = $state('');

  /** Черновик нового тега. */
  let newTag = $state('');

  /**
   * Ссылка-кнопка: выглядит текстом, но остаётся настоящей кнопкой.
   *
   * Все кликабельные значения страницы — автор, теги, форматы, язык — выглядят
   * одинаково: линия точками показывает, что это переход. Толщина линии задана
   * числом, а не наследуется от кегля, поэтому у крупного автора точки того же
   * размера, что у мелких тегов.
   */
  const linkClass =
    'cursor-pointer bg-transparent text-left underline decoration-dotted decoration-[var(--muted-foreground)] decoration-[1px] underline-offset-[0.3em] transition-colors [font-family:inherit] hover:text-[var(--primary)] hover:decoration-[var(--primary)] focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:outline-none';

  /** Компактная кнопка правки поля: одна и та же на всей странице. */
  const fieldButtonClass = 'h-7 shrink-0 px-1.5';

  /** Тег книги: та же ссылка-переход, что автор и формат, — один стиль на странице. */
  const tagClass = linkClass;

  /** Подпись поля правки: «Изменить: <поле>». */
  function editLabel(field: string): string {
    return t('app.library.book.editField', { field });
  }

  /** Открытие правки поля по месту. */
  function startField(id: string, value: string, commit: () => void) {
    activeField = id;
    draft = value;
    activeCommit = commit;
  }

  /** Сохранение открытого поля. */
  function commitActive() {
    const commit = activeCommit;
    activeCommit = null;
    activeField = null;
    commit?.();
  }

  /** Отказ от правки поля без сохранения. */
  function cancelActive() {
    activeCommit = null;
    activeField = null;
    draft = '';
  }

  /** Отмена режима правки: открытое поле закрывается без сохранения. */
  function cancelEditing() {
    cancelActive();
    editing = false;
  }

  /** Enter сохраняет однострочное поле; Shift+Enter остаётся переносом строки. */
  function onFieldKeydown(event: KeyboardEvent) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      commitActive();
    }
  }

  /** Непустое значение поля; пустое означает «как в файле». */
  function fieldText(value: string): string | undefined {
    const trimmed = value.trim();
    return trimmed ? trimmed : undefined;
  }

  /** Правка книги с изменением одного или нескольких полей. */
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

  /** Правка названия. */
  function editTitle() {
    startField('title', book.title, () => applyPatch({ title: fieldText(draft) }));
  }

  /** Правка описания. */
  function editDescription() {
    startField('description', description, () =>
      applyPatch({ description: fieldText(draft) }),
    );
  }

  /** Правка языка. */
  function editLanguage() {
    startField('language', book.language ?? '', () =>
      applyPatch({ language: fieldText(draft) }),
    );
  }

  /** Правка даты выхода. */
  function editPublished() {
    startField('published', book.published ?? '', () =>
      applyPatch({ published: fieldText(draft) }),
    );
  }

  /** Правка издателя. */
  function editPublisher() {
    startField('publisher', book.publisher ?? '', () =>
      applyPatch({ publisher: fieldText(draft) }),
    );
  }

  /** Правка идентификатора издания. */
  function editIdentifier() {
    startField('identifier', book.identifier ?? '', () =>
      applyPatch({ identifier: fieldText(draft) }),
    );
  }

  /** Правка одного автора; пустое значение убирает его из списка. */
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

  /** Удаление автора из списка. */
  function removeAuthor(index: number) {
    const next = authors.filter((_, position) => position !== index);
    applyPatch({ authors: next.length > 0 ? next : undefined });
  }

  /** Добавление автора в конец списка. */
  function addAuthor() {
    const value = newAuthor.trim();
    if (!value) {
      return;
    }
    applyPatch({ authors: [...authors, value] });
    newAuthor = '';
  }

  /** Правка одного тега; пустое значение убирает его из списка. */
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

  /** Удаление тега из списка. */
  function removeTag(index: number) {
    const next = tags.filter((_, position) => position !== index);
    applyPatch({ tags: next.length > 0 ? next : undefined });
  }

  /** Добавление тега в конец списка. */
  function addTag() {
    const value = newTag.trim();
    if (!value) {
      return;
    }
    applyPatch({ tags: [...tags, value] });
    newTag = '';
  }

  /** Возврат к значениям файла. */
  function resetToFile() {
    onResetProperties();
  }

  /** Смена книги закрывает правку: поля прежней книги к новой не относятся. */
  $effect(() => {
    void book.id;
    untrack(() => {
      editing = false;
      cancelActive();
    });
  });

  /** Фокус в поле правки сразу после его открытия. */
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

  // Escape закрывает поле правки, а если оно не открыто — режим правки.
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

<div class="@container flex min-h-0 min-w-0 flex-1 flex-col gap-4 pt-3 tablet:gap-5 tablet:pt-4" data-testid="book-page">
  <!--
    Шапка страницы книги: возврат к списку стоит в верхней панели приложения,
    здесь остаются сброс правок и переключатель режима правки. Правка идёт по
    месту и по одному полю, поэтому здесь только режим, а не форма: страница
    остаётся той же, меняются лишь значения.
  -->
  <header
    class="flex flex-none flex-wrap items-center gap-2 px-4 [--control-surface:var(--strip-control-surface)] tablet:px-6"
  >
    <div class="ml-auto flex flex-wrap items-center gap-2">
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
  </header>

  <div class="min-h-0 flex-1 overflow-y-auto">
    <!--
      Две колонки на широком окне: обложка и «Открыть папку» слева, всё
      содержание книги справа. На узком окне колонки складываются в один
      столбец, порядок блоков сохраняется: титул, файлы, подборки, сведения,
      заметки, описание.
    -->
    <div
      class="mx-auto flex w-full max-w-[var(--book-page-max-width)] flex-col gap-6 px-4 pb-8 tablet:px-8 @min-spread:flex-row @min-spread:items-start @min-spread:gap-10 desktop:gap-12"
    >
      <div
        class="flex w-full shrink-0 flex-col gap-3 @min-spread:w-[14rem] desktop:w-[16rem] large-desktop:w-[18rem]"
      >
        <!--
          На телефоне обложка компактная: во всю ширину она оттесняла «Читать»
          за пределы первого экрана, и до действия нужно было листать.
        -->
        <div class="w-[7rem] @min-spread:w-full">
          <BookCover src={book.coverUri ?? null} class="rounded-[var(--radius)]" />
        </div>
        {#if path}
          <Button
            variant="secondary"
            size="sm"
            class="justify-start"
            title={t('app.library.book.openFolder')}
            testId="book-open-folder"
            onclick={onOpenFolder}
          >
            <Icon name="folder" />
            {t('app.library.book.openFolderShort')}
          </Button>
        {/if}
      </div>

      <div class="flex min-w-0 flex-1 flex-col gap-6">
        <!-- Титул: автор · год, название и теги плашками. -->
        <div class="flex min-w-0 flex-col gap-2">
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
          {:else if authors.length > 0 || published}
            <p class="m-0 flex flex-wrap items-center gap-x-2 gap-y-1 role-body">
              {#if authors.length > 0}
                <button
                  type="button"
                  class="{linkClass} text-[var(--muted-foreground)]"
                  title={t('app.library.book.filterBy', { value: authors.join(', ') })}
                  data-testid="book-author-link"
                  onclick={() => onFilterBy('author', authors[0])}
                >
                  {authors.join(', ')}
                </button>
              {/if}
              {#if published}
                <span class="text-[var(--muted-foreground)]" aria-hidden="true">·</span>
                <span class="role-caption text-[var(--muted-foreground)]" data-testid="book-property-published"
                  >{published}</span
                >
              {/if}
            </p>
          {/if}

          {#if activeField === 'title'}
            {@render editor(t('app.library.book.field.title'), () => commitActive())}
          {:else}
            <div class="flex min-w-0 items-start gap-1">
              {#if editing}
                {@render fieldActions(t('app.library.book.field.title'), editTitle)}
              {/if}
              <h1 class="min-w-0 role-display text-[var(--foreground)]" data-testid="book-title">
                {book.title}
              </h1>
            </div>
          {/if}

          <!-- Теги — плашками: то же, что в подборках, но отдельным рядом. -->
          {#if editing}
            <div class="flex flex-col gap-2 pt-1" data-testid="book-tags-edit">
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
            <p class="m-0 flex flex-wrap items-center gap-1.5" data-testid="book-tags">
              {#each tags as tag (tag)}
                <button
                  type="button"
                  class="cursor-pointer rounded-full bg-[var(--muted)] px-2.5 py-0.5 text-[var(--foreground)] transition-colors role-caption [font-family:inherit] hover:bg-[var(--surface-hover)] focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:outline-none"
                  title={t('app.library.book.filterBy', { value: tag })}
                  onclick={() => onFilterBy('tag', tag)}
                >
                  {tag}
                </button>
              {/each}
            </p>
          {/if}
        </div>

        <!-- Файлы книги: формат, размер файла и действия. -->
        {#if formatsLoading}
          <section class="flex flex-col gap-2" aria-labelledby="book-files-title">
            <h2 id="book-files-title" class="m-0 role-eyebrow text-[var(--muted-foreground)]">
              {t('app.library.book.files')}
            </h2>
            <div
              class="flex flex-col gap-2"
              role="status"
              aria-label={t('app.loading')}
              data-testid="book-formats-loading"
            >
              <span
                class="h-9 w-full animate-pulse rounded-[var(--radius)] bg-[var(--muted)]"
                aria-hidden="true"
              ></span>
            </div>
          </section>
        {:else if formats.length > 0}
          <section class="flex flex-col gap-2" aria-labelledby="book-files-title">
            <h2 id="book-files-title" class="m-0 role-eyebrow text-[var(--muted-foreground)]">
              {t('app.library.book.files')}
            </h2>
            <div class="flex flex-col gap-2" role="list" data-testid="book-formats">
              {#each formats as entry (entry.format)}
                <div
                  class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-[var(--radius)] bg-[var(--card)] px-3 py-2.5"
                  role="listitem"
                  data-testid="book-format-{entry.format}"
                >
                  <span class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                    <button
                      type="button"
                      class="{linkClass} text-sm font-medium tracking-[0.04em]"
                      title={t('app.library.book.filterBy', {
                        value: entry.format.toUpperCase(),
                      })}
                      data-testid="book-format-link-{entry.format}"
                      onclick={() => onFilterBy('format', entry.format)}
                    >
                      {entry.format.toUpperCase()}
                    </button>
                    {#if book.size !== undefined}
                      <span
                        class="role-caption text-[var(--muted-foreground)]"
                        data-testid="book-property-size">{formatBytes(book.size)}</span
                      >
                    {/if}
                  </span>
                  <span class="flex shrink-0 items-center gap-2">
                    {#if entry.readable}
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
            {#if !canRead}
              <p
                class="flex items-start gap-2 role-body text-[var(--warning)]"
                data-testid="book-unsupported"
              >
                <Icon name="flag" class="mt-0.5 h-4 w-4 shrink-0" />
                <span>{t('app.library.book.formatUnsupported')}</span>
              </p>
            {/if}
          </section>
        {/if}

        <!-- Подборки книги плашками. -->
        {#if collections.length > 0 || availableCollections.length > 0}
          <section class="flex flex-col gap-2" aria-labelledby="book-collections-title">
            <h2
              id="book-collections-title"
              class="m-0 role-eyebrow text-[var(--muted-foreground)]"
            >
              {t('app.library.book.collectionsTitle')}
            </h2>
            <div class="flex flex-wrap items-center gap-1.5" data-testid="book-collections">
              {#each collections as collection (collection.id)}
                <button
                  type="button"
                  class="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[var(--muted)] px-2.5 py-0.5 role-caption transition-colors [font-family:inherit] hover:bg-[var(--surface-hover)] focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:outline-none"
                  title={t('app.library.book.removeFromCollection', { name: collection.name })}
                  data-testid="book-collection"
                  onclick={() => onRemoveFromCollection?.(collection.id)}
                >
                  <Icon name="layers" class="h-3.5 w-3.5" />
                  {collection.name}
                </button>
              {/each}
              {#each availableCollections as collection (collection.id)}
                <button
                  type="button"
                  class="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[var(--muted)] px-2.5 py-0.5 role-caption transition-colors [font-family:inherit] hover:bg-[var(--surface-hover)] focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:outline-none"
                  title={t('app.library.book.addToCollectionNamed', { name: collection.name })}
                  data-testid="book-collection-add"
                  onclick={() => onAddToCollection?.(collection.id)}
                >
                  <Icon name="plus" class="h-3.5 w-3.5" />
                  {collection.name}
                </button>
              {/each}
            </div>
          </section>
        {/if}

        <!-- Сведения: издатель, язык, идентификатор, добавлена, путь. -->
        {#if published || book.language || book.publisher || book.identifier || added || path || editing}
          <section class="flex flex-col gap-2" aria-labelledby="book-details-title">
            <h2 id="book-details-title" class="m-0 role-eyebrow text-[var(--muted-foreground)]">
              {t('app.library.book.details')}
            </h2>
            <dl class="m-0 flex flex-col gap-2" data-testid="book-properties">
              {#if book.publisher || editing}
                <div class="flex min-w-0 items-baseline gap-3">
                  <dt class="w-32 shrink-0 role-caption text-[var(--muted-foreground)]">
                    {t('app.library.book.publisher')}
                  </dt>
                  {#if activeField === 'publisher'}
                    <dd class="m-0 min-w-0 flex-1">
                      {@render editor(t('app.library.book.field.publisher'), () => commitActive())}
                    </dd>
                  {:else}
                    <dd class="m-0 flex min-w-0 flex-1 items-center gap-1">
                      {#if editing}
                        {@render fieldActions(t('app.library.book.field.publisher'), editPublisher)}
                      {/if}
                      <span class="min-w-0 break-words role-body" data-testid="book-property-publisher"
                        >{book.publisher || '—'}</span
                      >
                    </dd>
                  {/if}
                </div>
              {/if}

              {#if book.language || editing}
                <div class="flex min-w-0 items-baseline gap-3">
                  <dt class="w-32 shrink-0 role-caption text-[var(--muted-foreground)]">
                    {t('app.library.book.language')}
                  </dt>
                  {#if activeField === 'language'}
                    <dd class="m-0 min-w-0 flex-1">
                      {@render editor(t('app.library.book.field.language'), () => commitActive())}
                    </dd>
                  {:else}
                    <dd class="m-0 flex min-w-0 flex-1 items-center gap-1">
                      {#if editing}
                        {@render fieldActions(t('app.library.book.field.language'), editLanguage)}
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
                        <span class="min-w-0 role-body text-[var(--muted-foreground)]">—</span>
                      {/if}
                    </dd>
                  {/if}
                </div>
              {/if}

              {#if book.identifier || editing}
                <div class="flex min-w-0 items-baseline gap-3">
                  <dt class="w-32 shrink-0 role-caption text-[var(--muted-foreground)]">
                    {t('app.library.book.identifier')}
                  </dt>
                  {#if activeField === 'identifier'}
                    <dd class="m-0 min-w-0 flex-1">
                      {@render editor(t('app.library.book.field.identifier'), () => commitActive())}
                    </dd>
                  {:else}
                    <dd class="m-0 flex min-w-0 flex-1 items-center gap-1">
                      {#if editing}
                        {@render fieldActions(
                          t('app.library.book.field.identifier'),
                          editIdentifier,
                        )}
                      {/if}
                      <span class="min-w-0 break-words role-body" data-testid="book-property-identifier"
                        >{book.identifier || '—'}</span
                      >
                    </dd>
                  {/if}
                </div>
              {/if}

              {#if published || editing}
                <div class="flex min-w-0 items-baseline gap-3">
                  <dt class="w-32 shrink-0 role-caption text-[var(--muted-foreground)]">
                    {t('app.library.book.published')}
                  </dt>
                  {#if activeField === 'published'}
                    <dd class="m-0 min-w-0 flex-1">
                      {@render editor(t('app.library.book.field.published'), () => commitActive())}
                    </dd>
                  {:else}
                    <dd class="m-0 flex min-w-0 flex-1 items-center gap-1">
                      {#if editing}
                        {@render fieldActions(t('app.library.book.field.published'), editPublished)}
                      {/if}
                      <span class="min-w-0 break-words role-body">{published || '—'}</span>
                    </dd>
                  {/if}
                </div>
              {/if}

              {#if added}
                <div class="flex min-w-0 items-baseline gap-3">
                  <dt class="w-32 shrink-0 role-caption text-[var(--muted-foreground)]">
                    {t('app.library.book.addedTitle')}
                  </dt>
                  <dd class="m-0 min-w-0 flex-1 role-body" data-testid="book-property-added">
                    {added}
                  </dd>
                </div>
              {/if}

              {#if path}
                <div class="flex min-w-0 flex-col gap-1">
                  <dt class="role-caption text-[var(--muted-foreground)]">
                    {t('app.library.book.path')}
                  </dt>
                  <dd class="m-0 min-w-0">
                    <PathField value={path} testId="book-property-path" />
                  </dd>
                </div>
              {/if}
            </dl>
          </section>
        {/if}

        <!-- Заметки книги: сколько их и где продолжить. -->
        {#if noteCount > 0}
          <section class="flex flex-col gap-2" aria-labelledby="book-notes-title">
            <h2 id="book-notes-title" class="m-0 role-eyebrow text-[var(--muted-foreground)]">
              {t('app.notes.panel.title')}
            </h2>
            <div
              class="flex flex-wrap items-center gap-3 rounded-[var(--radius)] bg-[var(--card)] px-3 py-2.5"
              data-testid="book-notes"
            >
              <Icon name="note" class="h-4 w-4 shrink-0 text-[var(--muted-foreground)]" />
              <span class="min-w-0 flex-1 role-body">
                {t('app.library.book.notes', { count: noteCount })}
                {#if noteSetCount > 1}
                  <span class="text-[var(--muted-foreground)]">
                    · {t('app.library.book.noteSets', { count: noteSetCount })}
                  </span>
                {/if}
              </span>
              {#if readableFormat}
                <Button
                  variant="secondary"
                  size="sm"
                  testId="book-notes-open"
                  onclick={() => onAdd(readableFormat as string)}
                >
                  <Icon name="note" />
                  {t('app.library.book.openInProject')}
                </Button>
              {/if}
            </div>
          </section>
        {/if}

        {#if openError}
          <ErrorState message={openError} />
        {/if}

        <!-- Описание — последним блоком. -->
        {#if description || editing}
          <section class="flex flex-col gap-2" aria-labelledby="book-about-title">
            <div class="flex min-w-0 items-center gap-1">
              {#if editing && activeField !== 'description'}
                {@render fieldActions(t('app.library.book.field.description'), editDescription)}
              {/if}
              <h2
                id="book-about-title"
                class="m-0 role-eyebrow text-[var(--muted-foreground)]"
              >
                {t('app.library.book.description')}
              </h2>
            </div>
            {#if activeField === 'description'}
              {@render editor(t('app.library.book.descriptionField'), () => commitActive(), true)}
            {:else if description}
              <p
                class="m-0 max-w-[68ch] break-words whitespace-pre-line role-body text-[var(--foreground)]"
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
      </div>
    </div>
  </div>
</div>
