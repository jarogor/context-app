<script lang="ts">
  import { onMount } from 'svelte';
  import {
    ActionMenu,
    Badge,
    Button,
    Dialog,
    Icon,
    NameDescriptionEditor,
    PathField,
    Progress,
    SearchField,
    Spinner,
    type MenuAction,
    type MenuColor,
    type MenuIcon,
  } from '@context/ui';
  import { t } from '@context/i18n';
  import { formatDateTime } from '../../shared/format';
  import { invokeCommand, listenEvent } from '../../shared/app-bridge';
  import { entityPanelStyle } from '../../shared/entity-appearance';
  import { noteColorLabel } from '../notes/model';
  import {
    LIBRARY_COLORS,
    LIBRARY_COLOR_SWATCHES,
    LIBRARY_ICONS,
    libraryColorMark,
    normalizeLibraryColor,
    normalizeLibraryIcon,
    optionalLibraryText,
  } from './library-appearance';
  import {
    libraryBooksLabel,
    libraryLabel,
    providerLabel,
    type LibraryHistoryEntry,
  } from './library-history';

  /**
   * Панель библиотек внутри раздела.
   *
   * Постоянная колонка слева на всю высоту раздела: список библиотек, поиск и
   * добавление. Свойства выбранной библиотеки открываются в этой же панели
   * вместо списка, а возврат к списку — кнопкой вверху панели.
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
    /** Путь библиотеки, свойства которой открыты; `null` — показан список. */
    detailsPath?: string | null;
    /** Открытие библиотеки по пути. */
    onOpen: (path: string) => void;
    /** Добавление новой библиотеки. */
    onAdd: () => void;
    /** История изменилась (оформление, удаление записи). */
    onChanged: () => void;
    /** Активная библиотека выгружена вместе с записью. */
    onReleased: () => void;
    /** Панель накладная (узкое окно): её можно закрыть. */
    overlay?: boolean;
    /** Закрытие накладной панели. */
    onClose?: () => void;
  }

  let {
    entries,
    activePath,
    openingPath = null,
    loading = false,
    detailsPath = $bindable(null),
    onOpen,
    onAdd,
    onChanged,
    onReleased,
    overlay = false,
    onClose,
  }: Props = $props();

  /** Строка поиска по библиотекам. */
  let query = $state('');

  /** Прогресс построения индекса открываемой библиотеки (в процентах). */
  let progress: { done: number; total: number; percent: number } | null = $state(null);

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

  /** Запись, свойства которой открыты панелью. */
  const selected = $derived(
    detailsPath === null ? null : (entries.find((entry) => entry.path === detailsPath) ?? null),
  );

  /** Идёт ли открытие библиотеки. */
  const opening = $derived(openingPath !== null);

  /** Пункты меню свойств библиотеки. */
  function entryActions(entry: LibraryHistoryEntry): MenuAction[] {
    const hasName = Boolean(entry.name?.trim());
    const hasDescription = Boolean(entry.description?.trim());
    const appearance: MenuAction[] = [
      {
        id: 'rename',
        label: hasName ? t('app.library.libraries.editName') : t('app.library.libraries.addName'),
      },
      {
        id: 'describe',
        label: hasDescription
          ? t('app.library.libraries.editDescription')
          : t('app.library.libraries.addDescription'),
      },
      {
        id: 'reset',
        label: t('app.library.libraries.reset'),
        destructive: true,
      },
    ];
    if (!entry.available) {
      return [
        ...appearance,
        {
          id: 'forget',
          label: t('app.library.libraries.forget'),
          separatorBefore: true,
          destructive: true,
        },
      ];
    }
    return [
      { id: 'open-folder', label: t('app.library.libraries.openFolder') },
      ...appearance,
      {
        id: 'forget',
        label: t('app.library.libraries.forget'),
        separatorBefore: true,
        destructive: true,
      },
    ];
  }

  /** Образцы выбора цвета библиотеки. */
  function colorOptions(entry: LibraryHistoryEntry): MenuColor[] {
    return LIBRARY_COLORS.map((color) => ({
      id: color,
      label: noteColorLabel(color),
      color: LIBRARY_COLOR_SWATCHES[color],
      selected: color === entry.color,
    }));
  }

  /** Образцы выбора иконки библиотеки. */
  function iconOptions(entry: LibraryHistoryEntry): MenuIcon[] {
    return LIBRARY_ICONS.map((icon) => ({
      id: icon,
      label: icon,
      selected: icon === entry.icon,
    }));
  }

  /** Стиль шапки свойств: заливка цветом записи и пара чернил на ней. */
  function cardStyle(entry: LibraryHistoryEntry | null): string {
    return entityPanelStyle(entry?.color);
  }

  /** Библиотека, оформление которой правится диалогом; `null` — диалог закрыт. */
  let editingEntry = $state<LibraryHistoryEntry | null>(null);

  /** Поле оформления, которое правится диалогом. */
  let editingField = $state<'name' | 'description' | null>(null);

  /** Заголовок, подпись и вид открытой формы оформления. */
  const editingDialog = $derived.by(() => {
    if (editingField === 'description') {
      return {
        title: t('app.library.libraries.descriptionLabel'),
        label: t('app.library.libraries.descriptionLabel'),
        multiline: true,
      };
    }
    return {
      title: t('app.library.libraries.nameLabel'),
      label: t('app.library.libraries.nameLabel'),
      multiline: false,
    };
  });

  /** Значение поля открытой формы оформления. */
  const editingValue = $derived(
    editingField === 'description'
      ? (editingEntry?.description ?? '')
      : (editingEntry?.name ?? ''),
  );

  /** Запись пользовательского оформления библиотеки. */
  async function saveAppearance(path: string, patch: Partial<LibraryHistoryEntry>) {
    const entry = entries.find((item) => item.path === path);
    if (!entry) {
      return;
    }
    try {
      await invokeCommand('library_history_appearance', {
        path,
        name: ('name' in patch ? patch.name : entry.name) ?? null,
        description: ('description' in patch ? patch.description : entry.description) ?? null,
        icon: ('icon' in patch ? patch.icon : entry.icon) ?? null,
        color: ('color' in patch ? patch.color : entry.color) ?? null,
      });
      onChanged();
    } catch {
      // Оформление не сохранилось — список остаётся тем, что дало ядро.
      onChanged();
    }
  }

  /** Сброс оформления: пустое значение в каждом поле снимает его. */
  function resetAppearance(path: string) {
    void saveAppearance(path, {
      name: undefined,
      description: undefined,
      icon: undefined,
      color: undefined,
    });
  }

  /** Начало правки текстового оформления библиотеки. */
  function startEditing(entry: LibraryHistoryEntry, field: 'name' | 'description') {
    editingEntry = entry;
    editingField = field;
  }

  /** Закрытие формы оформления без сохранения. */
  function cancelEditing() {
    editingEntry = null;
    editingField = null;
  }

  /** Сохранение введённого текста оформления; пустая строка снимает значение. */
  function commitEditing(value: string) {
    const entry = editingEntry;
    const field = editingField;
    if (!entry || !field) {
      return;
    }
    const text = optionalLibraryText(value);
    void saveAppearance(entry.path, { [field]: text });
    cancelEditing();
  }

  /** Удаление записи из истории. */
  async function forget(path: string) {
    try {
      const response = (await invokeCommand('library_history_forget', { path })) as {
        released?: boolean;
      } | null;
      if (detailsPath === path) {
        detailsPath = null;
      }
      if (response?.released) {
        onReleased();
      }
      onChanged();
    } catch {
      onChanged();
    }
  }

  /** Открытие директории библиотеки системным файловым менеджером. */
  async function openFolder(path: string) {
    try {
      await invokeCommand('open_folder', { path });
    } catch {
      // Директория не открылась — панель продолжает работать.
    }
  }

  /** Выбор действия записи истории из меню свойств. */
  function runEntryAction(entry: LibraryHistoryEntry, action: string) {
    if (action === 'open-folder') {
      void openFolder(entry.path);
    }
    if (action === 'rename') {
      startEditing(entry, 'name');
    }
    if (action === 'describe') {
      startEditing(entry, 'description');
    }
    if (action === 'reset') {
      resetAppearance(entry.path);
    }
    if (action === 'forget') {
      void forget(entry.path);
    }
  }

  /** Открытие свойств библиотеки из строки списка. */
  function showDetails(entry: LibraryHistoryEntry) {
    detailsPath = entry.path;
  }

  /** Возврат к списку библиотек. */
  function backToList() {
    detailsPath = null;
  }

  onMount(() => {
    let unlisten: (() => void) | undefined;
    void (async () => {
      unlisten = await listenEvent('library-index-progress', (value) => {
        const payload = value as { done?: number; total?: number; percent?: number };
        if (openingPath !== null && typeof payload?.percent === 'number') {
          progress = {
            done: payload.done ?? 0,
            total: payload.total ?? 0,
            percent: payload.percent,
          };
        }
      });
    })();
    return () => {
      unlisten?.();
    };
  });
</script>

<aside
  class="flex h-full w-[var(--notes-panel-width)] min-w-0 flex-none flex-col bg-[var(--app-bar-surface)] {overlay
    ? 'absolute inset-y-0 left-0 z-[var(--layer-panel)] w-full shadow-overlay'
    : ''}"
  data-testid="library-switcher"
  data-docked={overlay ? undefined : 'true'}
>
  {#if selected}
    <!--
      Свойства библиотеки открываются на месте списка. Кнопка возврата
      принадлежит панели и стоит отдельной полосой над карточкой, а не внутри
      неё: иначе она сдвигала бы название и описание карточки.
    -->
    <div
      class="flex min-h-[var(--panel-header-height)] flex-none items-center gap-2 px-2"
      data-testid="library-details-header"
    >
      <Button
        variant="panel"
        size="icon"
        title={t('app.library.libraries.backToList')}
        ariaLabel={t('app.library.libraries.backToList')}
        testId="library-details-back"
        onclick={backToList}
      >
        <Icon name="chevron-left" />
      </Button>
      <span class="min-w-0 flex-1 truncate role-heading" data-testid="library-details-title">
        {t('app.library.libraries.properties')}
      </span>
      {#if onClose}
        <Button
          variant="panel"
          size="icon"
          title={t('app.sidePanel.close')}
          ariaLabel={t('app.sidePanel.close')}
          testId="library-details-close"
          onclick={onClose}
        >
          <Icon name="close" />
        </Button>
      {/if}
    </div>

    {#if opening && openingPath === selected.path}
      <!-- Прогресс индексации — над карточкой: полоса не сдвигает её заголовок. -->
      <div class="flex flex-none flex-col gap-2 px-3 pb-2" data-testid="library-card-progress-bar">
        <Progress value={progress?.percent ?? 0} />
        {#if progress}
          <span class="role-caption text-[var(--muted-foreground)]">
            {t('app.library.libraries.indexingCount', {
              done: progress.done,
              total: progress.total,
            })}
          </span>
        {/if}
      </div>
    {/if}

    <div class="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 pb-3">
      <!--
        Карточка библиотеки — отдельный блок панели: шапка с названием и
        описанием заливается цветом оформления, сведения идут ниже.
      -->
      <article
        class="flex flex-col overflow-hidden rounded-[var(--radius)] bg-[var(--card)]"
        style={cardStyle(selected)}
        data-testid="library-card"
      >
        <div
          class="flex min-w-0 items-start gap-2 bg-[var(--row-fill-selected,transparent)] py-3 pr-3 pl-3 text-[var(--row-ink-selected,inherit)]"
        >
          <span class="flex min-w-0 flex-1 flex-col gap-0.5">
            <span class="flex min-w-0 items-center gap-2">
              {#if selected.icon}
                <Icon name={selected.icon} class="h-4 w-4 shrink-0" />
              {/if}
              <span class="min-w-0 flex-1 truncate role-heading" data-testid="library-card-name">
                {libraryLabel(selected)}
              </span>
            </span>
            {#if selected.description}
              <span
                class="block whitespace-pre-wrap break-words role-caption opacity-85"
                data-testid="library-card-description"
              >
                {selected.description}
              </span>
            {/if}
          </span>
          <span class="flex shrink-0">
            <ActionMenu
              ariaLabel={t('app.library.libraries.actionsLabel')}
              title={t('app.library.libraries.actionsLabel')}
              mark={libraryColorMark(selected.color)}
              items={entryActions(selected)}
              icons={iconOptions(selected)}
              iconsLabel={t('app.library.libraries.iconLabel')}
              oniconselect={(icon) =>
                void saveAppearance(selected!.path, { icon: normalizeLibraryIcon(icon) })}
              colors={colorOptions(selected)}
              colorsLabel={t('app.library.libraries.colorLabel')}
              oncolorselect={(color) =>
                void saveAppearance(selected!.path, { color: normalizeLibraryColor(color) })}
              onselect={(action) => runEntryAction(selected!, action)}
            />
          </span>
        </div>

        <div class="flex min-w-0 flex-col gap-3 p-3">
          <span class="flex flex-wrap items-center gap-1.5">
            {#if selected.available}
              <Badge variant="success">{t('app.library.libraries.loaded')}</Badge>
            {:else}
              <Badge variant="warning">{t('app.library.libraries.missing')}</Badge>
            {/if}
            <Badge variant="outline">{providerLabel(selected.providerName)}</Badge>
          </span>
          <dl class="m-0 flex flex-col gap-2">
            {#if selected.bookCount !== undefined}
              <div class="flex flex-col gap-0.5">
                <dt class="role-caption text-[var(--muted-foreground)]">
                  {t('app.library.libraries.booksTitle')}
                </dt>
                <dd class="m-0 role-body" data-testid="library-card-books">
                  {selected.bookCount}
                </dd>
              </div>
            {/if}
            {#if selected.addedAtMillis}
              <div class="flex flex-col gap-0.5">
                <dt class="role-caption text-[var(--muted-foreground)]">
                  {t('app.library.libraries.openedLabel')}
                </dt>
                <dd class="m-0 role-body">
                  {formatDateTime(selected.addedAtMillis)}
                </dd>
              </div>
            {/if}
            <div class="flex flex-col gap-0.5">
              <dd class="m-0">
                <PathField
                  value={selected.path}
                  label={t('app.library.libraries.locationShort')}
                  tone={selected.available ? undefined : 'danger'}
                  note={selected.available ? '' : t('app.library.libraries.missing')}
                  testId="library-card-path"
                />
              </dd>
            </div>
          </dl>

          <Button
            variant="secondary"
            size="sm"
            class="self-start"
            disabled={!selected.available}
            testId="library-card-folder"
            onclick={() => void openFolder(selected.path)}
          >
            <Icon name="folder" />
            {t('app.library.libraries.openShort')}
          </Button>
        </div>
      </article>
    </div>
  {:else}
    <div class="flex flex-none items-center gap-2 px-3 pt-3 pb-2">
      <span class="role-title">{t('app.library.switcher.title')}</span>
      <span class="role-caption text-[var(--muted-foreground)]">{entries.length}</span>
      <div class="grow"></div>
      {#if onClose}
        <Button
          variant="ghost"
          size="icon"
          title={t('app.sidePanel.close')}
          ariaLabel={t('app.sidePanel.close')}
          testId="library-switcher-close"
          onclick={onClose}
        >
          <Icon name="close" />
        </Button>
      {/if}
      <Button
        variant="ghost"
        size="icon"
        title={t('app.library.libraries.add')}
        ariaLabel={t('app.library.libraries.add')}
        testId="library-switcher-add"
        disabled={opening}
        onclick={onAdd}
      >
        {#if opening}
          <Spinner class="h-4 w-4" />
        {:else}
          <Icon name="plus" />
        {/if}
      </Button>
    </div>

    <div class="flex-none px-3 pb-2">
      <SearchField
        bind:value={query}
        placeholder={t('app.library.switcher.search')}
        ariaLabel={t('app.library.switcher.search')}
        shown={visible.length}
        total={entries.length}
        counterTestId="libraries-filter-counter"
        clearable
      />
    </div>

    {#if opening}
      <div class="flex flex-none flex-col gap-1 px-3 pb-2" data-testid="library-index-progress">
        <Progress value={progress?.percent ?? 0} />
        {#if progress}
          <span class="role-caption text-[var(--muted-foreground)]">
            {t('app.library.libraries.indexingCount', {
              done: progress.done,
              total: progress.total,
            })}
          </span>
        {:else}
          <span class="role-caption text-[var(--muted-foreground)]">
            {t('app.library.libraries.indexing')}
          </span>
        {/if}
      </div>
    {/if}

    <ul
      class="m-0 flex min-h-0 flex-1 list-none flex-col gap-0.5 overflow-y-auto px-2 pb-2"
      data-testid="library-switcher-list"
    >
      {#each visible as entry (entry.path)}
        {@const active = entry.path === activePath}
        {@const openingEntry = entry.path === openingPath}
        <li
          class="flex items-center gap-0.5 rounded-[var(--radius)] transition-colors {active
            ? 'bg-[var(--surface-selected)]'
            : 'hover:bg-[var(--surface-hover)]'}"
          data-testid="library-switcher-item"
          data-active={active ? 'true' : undefined}
        >
          <button
            type="button"
            class="flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-[var(--radius)] px-2 py-1.5 text-left transition-colors [font-family:inherit] {entry.available
              ? ''
              : 'opacity-60'}"
            aria-pressed={active}
            title={entry.path}
            data-testid="library-open"
            onclick={() => onOpen(entry.path)}
          >
            <span
              class="size-2.5 shrink-0 rounded-[3px]"
              style="background: {entry.color
                ? LIBRARY_COLOR_SWATCHES[entry.color]
                : 'var(--muted-foreground)'}"
              aria-hidden="true"
            ></span>
            <span class="flex min-w-0 flex-1 flex-col">
              <span class="min-w-0 truncate role-body" data-testid="library-name">{libraryLabel(entry)}</span>
              <span class="min-w-0 truncate role-caption text-[var(--muted-foreground)]">
                {#if openingEntry}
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
          <Button
            variant="ghost"
            size="icon"
            title={t('app.library.libraries.properties')}
            ariaLabel={t('app.library.libraries.properties')}
            testId="library-properties-open"
            onclick={() => showDetails(entry)}
          >
            <Icon name="info" />
          </Button>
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
  {/if}
</aside>

<Dialog
  open={editingEntry !== null && editingField !== null}
  title={editingDialog.title}
  onOpenChange={(next) => !next && cancelEditing()}
>
  {#if editingField}
    {#key `${editingEntry?.path}:${editingField}`}
      <NameDescriptionEditor
        label={editingDialog.label}
        value={editingValue}
        multiline={editingDialog.multiline}
        testId="library-appearance-editor"
        onSave={commitEditing}
        onCancel={cancelEditing}
      />
    {/key}
  {/if}
</Dialog>
