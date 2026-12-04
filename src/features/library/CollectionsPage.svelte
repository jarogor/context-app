<script lang="ts">
  import { t } from '@context/i18n';
  import { Button, Icon, Input, PageShell } from '@context/ui';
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
  {#snippet actions()}
    <div class="flex w-full min-w-0 flex-wrap items-center gap-2">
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
    class="m-0 flex list-none flex-col gap-2 p-0"
    data-testid="collections-list"
  >
    {#each collections as collection (collection.id)}
      <li
        class="flex items-center gap-3 rounded-[var(--radius)] bg-[var(--card)] px-3 py-2.5"
        data-testid="collection-item"
      >
        <Icon name="layers" class="h-4 w-4 shrink-0 text-[var(--muted-foreground)]" />
        {#if renamingId === collection.id}
          <Input
            bind:value={renameValue}
            ariaLabel={t('app.library.collections.rename')}
            class="min-w-0 flex-1"
            onkeydown={(event) => {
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
        {:else}
          <button
            type="button"
            class="flex min-w-0 flex-1 cursor-pointer flex-col items-start gap-0.5 text-left [font-family:inherit]"
            title={t('app.library.collections.open', { name: collection.name })}
            data-testid="collection-open"
            onclick={() => onOpenCollection(collection)}
          >
            <span class="min-w-0 truncate role-subtitle">{collection.name}</span>
            <span class="role-caption text-[var(--muted-foreground)]">
              {collection.books.length > 0
                ? collection.books
                    .slice(0, 3)
                    .map(bookName)
                    .join(' · ')
                : t('app.library.collections.noBooks')}
            </span>
          </button>
          <span
            class="shrink-0 role-caption text-[var(--muted-foreground)] tabular-nums"
            data-testid="collection-count"
          >
            {t('app.library.collections.books', { count: collection.books.length })}
          </span>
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
        {/if}
      </li>
    {/each}
  </ul>
</PageShell>
