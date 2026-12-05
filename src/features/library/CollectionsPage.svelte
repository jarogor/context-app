<script lang="ts">
  import { t } from '@context/i18n';
  import { BookCover, Button, Icon, Input, PageShell } from '@context/ui';
  import { cachedCovers, loadCovers, type CoverMap } from './covers';
  import {
    createCollection,
    listCollections,
    removeCollection,
    renameCollection,
    type Collection,
  } from './collections';
  import { libraryName } from './library-history';

  /**
   * Подборки книг: список наборов и переход к книгам подборки.
   *
   * Подборка — пользовательский набор книг поверх библиотек. Здесь её
   * создают, переименовывают и удаляют, а книги добавляются со страницы книги:
   * это место, где книга уже открыта и видна.
   */
  interface Props {
    /** Показывается ли страница: скрытая не перечитывает список. */
    visible?: boolean;
    /** Переход к книгам подборки в каталоге. */
    onOpenCollection: (collection: Collection) => void;
  }

  let { visible = true, onOpenCollection }: Props = $props();

  /** Все подборки. */
  let collections: Collection[] = $state([]);

  /** Идёт ли загрузка. */
  let loading = $state(false);

  /** Текст ошибки; пустая строка — ошибки нет. */
  let error = $state('');

  /** Черновик имени новой подборки. */
  let newName = $state('');

  /** Подборка, у которой открыта правка имени. */
  let renamingId: string | null = $state(null);

  /** Черновик имени при переименовании. */
  let renameValue = $state('');

  /** Загрузка подборок. */
  async function load() {
    loading = true;
    try {
      collections = await listCollections();
      error = '';
    } catch (cause) {
      error = String(cause);
    } finally {
      loading = false;
    }
  }

  /** Создание подборки. */
  async function create() {
    const name = newName.trim();
    if (!name) {
      return;
    }
    try {
      await createCollection(name);
      newName = '';
      await load();
    } catch (cause) {
      error = String(cause);
    }
  }

  /** Начало переименования. */
  function startRename(collection: Collection) {
    renamingId = collection.id;
    renameValue = collection.name;
  }

  /** Сохранение имени. */
  async function commitRename() {
    const id = renamingId;
    const name = renameValue.trim();
    if (!id || !name) {
      return;
    }
    try {
      await renameCollection(id, name);
      renamingId = null;
      await load();
    } catch (cause) {
      error = String(cause);
    }
  }

  /** Удаление подборки. */
  async function remove(collection: Collection) {
    try {
      await removeCollection(collection.id);
      await load();
    } catch (cause) {
      error = String(cause);
    }
  }

  // Страница смонтирована постоянно (раздел лишь скрывает её), поэтому список
  // читается при каждом показе: подборки меняются со страницы книги.
  $effect(() => {
    if (visible) {
      void load();
    }
  });

  /** Имя книги по пути для подписи. */
  function bookName(path: string): string {
    return libraryName(path);
  }

  /** Обложки книг подборок — по пути файла. */
  let coverUris: CoverMap = $state({});

  /** Обложки, которых ещё нет в кэше. */
  const covers = $derived<CoverMap>({
    ...cachedCovers(collections.flatMap((collection) => collection.books)),
    ...coverUris,
  });

  /** Первые обложки подборки: по ним она узнаётся быстрее, чем по имени. */
  function previewCovers(collection: Collection): string[] {
    return collection.books.slice(0, 4);
  }

  /** Число книг подборки словами. */
  function booksLabel(count: number): string {
    return t('app.library.collections.books', { count });
  }

  // Обложки догружаются по видимым книгам: картинки на весь каталог — лишние
  // мегабайты, а подборок видно немного.
  $effect(() => {
    const missing = collections
      .flatMap((collection) => previewCovers(collection))
      .filter((path) => !(path in covers));
    if (missing.length === 0) {
      return;
    }
    void loadCovers(missing).then(() => {
      coverCovers(missing);
    });
  });

  /** Запоминание загруженных обложек. */
  function coverCovers(paths: string[]) {
    coverUris = { ...coverUris, ...cachedCovers(paths) };
  }
</script>

<PageShell
  testId="collections-page"
  width="full"
  title={t('app.library.collections.title')}
  subtitle={t('app.library.collections.subtitle')}
  {loading}
  error={error}
  empty={!loading && !error && collections.length === 0}
  emptyIcon="layers"
  emptyTitle={t('app.library.collections.empty.title')}
  emptyText={t('app.library.collections.empty.description')}
  emptyTestId="collections-empty"
>
  {#snippet controls()}
    <div class="flex w-full min-w-0 flex-wrap items-center gap-2" data-testid="collections-controls">
      <Input
        bind:value={newName}
        placeholder={t('app.library.collections.newName')}
        ariaLabel={t('app.library.collections.newName')}
        class="min-w-0 flex-1 tablet:max-w-[20rem]"
        onkeydown={(event) => {
          if (event.key === 'Enter') {
            void create();
          }
        }}
      />
      <Button
        variant="primary"
        disabled={!newName.trim()}
        testId="collection-create"
        onclick={() => void create()}
      >
        <Icon name="plus" />
        {t('app.library.collections.create')}
      </Button>
    </div>
  {/snippet}

  <ul
    class="m-0 grid list-none gap-3 p-0 [grid-template-columns:repeat(auto-fill,minmax(min(100%,20rem),1fr))]"
    data-testid="collections-list"
  >
    {#each collections as collection (collection.id)}
      <li
        class="flex min-w-0 flex-col gap-3 rounded-[var(--radius)] bg-[var(--card)] p-3"
        data-testid="collection-item"
      >
        <!--
          Обложки первых книг — лицо подборки, как обложка у книги. Пустая
          подборка показывает, что в неё ещё ничего не добавлено.
        -->
        <button
          type="button"
          class="flex w-full cursor-pointer items-center gap-2 text-left [font-family:inherit]"
          title={t('app.library.collections.open', { name: collection.name })}
          data-testid="collection-open"
          onclick={() => onOpenCollection(collection)}
        >
          <span class="flex h-[calc(var(--spacing)*14)] w-[calc(var(--spacing)*22)] shrink-0 items-center overflow-hidden">
            {#if collection.books.length > 0}
              {#each previewCovers(collection) as path, index (path)}
                <span
                  class="h-full {index === 0 ? 'w-1/2' : 'w-1/6'} shrink-0 overflow-hidden rounded-sm bg-[var(--surface-inset)]"
                >
                  <BookCover
                    src={covers[path] ?? null}
                    class="h-full w-full rounded-sm"
                    testId="collection-cover"
                  />
                </span>
              {/each}
            {:else}
              <span
                class="flex h-full w-full items-center justify-center rounded-sm bg-[var(--surface-inset)] text-[var(--muted-foreground)]"
              >
                <Icon name="layers" class="h-5 w-5" />
              </span>
            {/if}
          </span>
          <span class="flex min-w-0 flex-1 flex-col gap-0.5">
            <span class="min-w-0 truncate role-subtitle">{collection.name}</span>
            <span class="role-caption text-[var(--muted-foreground)]" data-testid="collection-count">
              {booksLabel(collection.books.length)}
            </span>
            {#if collection.books.length > 0}
              <span class="min-w-0 truncate role-caption text-[var(--muted-foreground)]">
                {collection.books
                  .slice(0, 2)
                  .map(bookName)
                  .join(' · ')}
              </span>
            {:else}
              <span class="role-caption text-[var(--muted-foreground)]">
                {t('app.library.collections.noBooks')}
              </span>
            {/if}
          </span>
        </button>

        {#if renamingId === collection.id}
          <div class="flex items-center gap-1.5">
            <Input
              bind:value={renameValue}
              ariaLabel={t('app.library.collections.rename')}
              class="min-w-0 flex-1"
              onkeydown={(event: KeyboardEvent) => {
                if (event.key === 'Enter') {
                  void commitRename();
                }
              }}
            />
            <Button size="sm" variant="primary" onclick={() => void commitRename()}>
              {t('app.action.save')}
            </Button>
            <Button size="sm" variant="ghost" onclick={() => (renamingId = null)}>
              {t('app.action.undo')}
            </Button>
          </div>
        {:else}
          <div class="flex items-center gap-1">
            <Button
              size="icon"
              variant="ghost"
              title={t('app.library.collections.rename')}
              ariaLabel={t('app.library.collections.rename')}
              testId="collection-rename"
              onclick={() => startRename(collection)}
            >
              <Icon name="pencil" />
            </Button>
            <Button
              size="icon"
              variant="ghost-danger"
              title={t('app.library.collections.remove')}
              ariaLabel={t('app.library.collections.remove')}
              testId="collection-remove"
              onclick={() => void remove(collection)}
            >
              <Icon name="trash" />
            </Button>
          </div>
        {/if}
      </li>
    {/each}
  </ul>
</PageShell>
