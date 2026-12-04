<script lang="ts">
  import { t } from '@context/i18n';
  import { Button, Icon, Input } from '@context/ui';
  import {
    libraryBooksLabel,
    libraryLabel,
    type LibraryHistoryEntry,
  } from './library-history';
  import { LIBRARY_COLOR_SWATCHES } from './library-appearance';

  /**
   * Список библиотек внутри каталога книг.
   *
   * Один список на все библиотеки: переключение между папками не уводит в
   * раздел библиотек. Список показывает имя, число книг и состояние, а выбор
   * строки открывает библиотеку тем же действием, что и раздел.
   */
  interface Props {
    /** Записи истории открытых библиотек. */
    entries: LibraryHistoryEntry[];
    /** Путь активной (загруженной) библиотеки; `null` — библиотеки нет. */
    activePath: string | null;
    /** Путь библиотеки, которая сейчас загружается. */
    openingPath?: string | null;
    /** Идёт ли загрузка истории. */
    loading?: boolean;
    /** Открытие библиотеки по пути. */
    onOpen: (path: string) => void;
    /** Добавление новой библиотеки. */
    onAdd: () => void;
    /**
     * Постоянная колонка каталога, а не накладная панель: на десктопе список
     * стоит рядом с книгами и не закрывается крестиком.
     */
    docked?: boolean;
  }

  let {
    entries,
    activePath,
    openingPath = null,
    loading = false,
    onOpen,
    onAdd,
    docked = false,
  }: Props = $props();

  /** Строка поиска по библиотекам. */
  let query = $state('');

  /** Записи с учётом поиска по названию и пути. */
  const visible = $derived.by(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) {
      return entries;
    }
    return entries.filter(
      (entry) =>
        libraryLabel(entry).toLowerCase().includes(needle) ||
        entry.path.toLowerCase().includes(needle),
    );
  });
</script>

<aside
  class="flex w-[var(--notes-panel-width)] flex-none flex-col bg-[var(--panel)] {docked
    ? 'max-large-tablet:hidden'
    : 'max-large-tablet:absolute max-large-tablet:inset-y-0 max-large-tablet:left-0 max-large-tablet:z-[var(--layer-panel)] max-large-tablet:w-full'}"
  data-testid="library-switcher"
  data-docked={docked ? 'true' : undefined}
>
  <div class="flex flex-none items-center gap-2 px-3 pt-3 pb-2">
    <span class="role-title">{t('app.library.switcher.title')}</span>
    <span class="role-caption text-[var(--muted-foreground)]">{entries.length}</span>
    <div class="grow"></div>
    <Button
      variant="ghost"
      size="icon"
      title={t('app.library.libraries.add')}
      ariaLabel={t('app.library.libraries.add')}
      testId="library-switcher-add"
      onclick={onAdd}
    >
      <Icon name="plus" />
    </Button>
  </div>

  <div class="flex-none px-3 pb-2">
    <Input
      bind:value={query}
      placeholder={t('app.library.switcher.search')}
      ariaLabel={t('app.library.switcher.search')}
      icon="search"
      clearable
    />
  </div>

  <ul class="m-0 flex min-h-0 flex-1 list-none flex-col gap-0.5 overflow-y-auto px-2 pb-2" data-testid="library-switcher-list">
    {#each visible as entry (entry.path)}
      {@const active = entry.path === activePath}
      {@const opening = entry.path === openingPath}
      <li>
        <button
          type="button"
          class="flex w-full cursor-pointer items-center gap-2 rounded-[var(--radius)] px-2 py-1.5 text-left transition-colors [font-family:inherit] {active
            ? 'bg-[var(--surface-selected)]'
            : 'hover:bg-[var(--surface-hover)]'} {entry.available
            ? ''
            : 'opacity-60'}"
          aria-pressed={active}
          title={entry.path}
          data-testid="library-switcher-item"
          data-active={active ? 'true' : undefined}
          onclick={() => onOpen(entry.path)}
        >
          <!-- Точка цвета — оформление записи, то же, что в списке библиотек. -->
          <span
            class="size-2.5 shrink-0 rounded-[3px]"
            style="background: {entry.color
              ? LIBRARY_COLOR_SWATCHES[entry.color]
              : 'var(--muted-foreground)'}"
            aria-hidden="true"
          ></span>
          <span class="flex min-w-0 flex-1 flex-col">
            <span class="min-w-0 truncate role-body">{libraryLabel(entry)}</span>
            <span class="min-w-0 truncate role-caption text-[var(--muted-foreground)]">
              {#if opening}
                {t('app.library.libraries.indexing')}
              {:else if entry.bookCount !== undefined}
                {libraryBooksLabel(entry.bookCount)}
              {:else if !entry.available}
                {t('app.library.libraries.missingFolder')}
              {/if}
            </span>
          </span>
          {#if active}
            <Icon name="check" class="h-3.5 w-3.5 shrink-0 text-[var(--primary)]" />
          {/if}
        </button>
      </li>
    {:else}
      <li class="px-2 py-3 text-center role-caption text-[var(--muted-foreground)]">
        {loading ? t('app.loading') : t('app.library.switcher.notFound')}
      </li>
    {/each}
  </ul>

  <div class="flex-none p-2">
    <Button variant="secondary" class="w-full justify-start" testId="library-switcher-open-list" onclick={onAdd}>
      <Icon name="folder" />
      {t('app.library.switcher.add')}
    </Button>
  </div>
</aside>
