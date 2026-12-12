<script lang="ts">
  import { onMount } from 'svelte';
  import {
    Badge,
    Button,
    Dialog,
    Icon,
    ManageDialog,
    NameDescriptionEditor,
    PathField,
    ErrorState,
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
   * Окно библиотек внутри раздела.
   *
   * Выбор библиотеки — редкое действие, поэтому постоянной колонки нет: список
   * живёт в окне, которое открывается названием библиотеки в шапке. Свойства
   * выбранной библиотеки открываются в этом же окне вместо списка, а возврат к
   * списку — кнопкой вверху окна.
   */
  interface Props {
    /** Открыто ли окно (двусторонняя привязка). */
    open?: boolean;
    /** Окно обязательное: пока библиотека не выбрана, закрыть его нельзя. */
    required?: boolean;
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
    /** Ошибка открытия библиотеки: показывается в окне под поиском. */
    error?: string | null;
    /** Закрытие окна пользователем. */
    onClose?: () => void;
  }

  let {
    open = $bindable(false),
    required = false,
    entries,
    activePath,
    openingPath = null,
    loading = false,
    detailsPath = $bindable(null),
    onOpen,
    onAdd,
    onChanged,
    onReleased,
    error = null,
    onClose,
  }: Props = $props();

  /** Прогресс построения индекса открываемой библиотеки (в процентах). */
  let progressPercent = $state<number | null>(null);

  /** Идёт ли открытие библиотеки. */
  const opening = $derived(openingPath !== null);

  /**
   * Открытие библиотеки из списка.
   *
   * Окно закрывается, когда библиотека действительно открылась: загрузка
   * асинхронна и может закончиться ошибкой. Тогда окно остаётся открытым с
   * сообщением рядом со списком — человек видит, что выбранная библиотека не
   * открылась, и может выбрать другую. Уже открытую библиотеку выбор просто
   * закрывает: открывать заново нечего.
   */
  function selectLibrary(entry: LibraryHistoryEntry) {
    if (entry.path === activePath) {
      open = false;
      return;
    }
    onOpen(entry.path);
  }

  /** Открытие окна сразу на свойствах текущей библиотеки. */
  export function showDetails() {
    if (activePath) {
      detailsPath = activePath;
      open = true;
    }
  }

  /**
   * Пункты меню свойств библиотеки.
   *
   * Открытия папки в меню нет: эта кнопка стоит в свойствах под сведениями.
   * Оформление сбрасывается по частям — название и описание снимаются каждый
   * своим пунктом, а цвет и иконка — кнопками рядом со своим выбором.
   */
  function entryActions(entry: LibraryHistoryEntry): MenuAction[] {
    const hasName = Boolean(entry.name?.trim());
    const hasDescription = Boolean(entry.description?.trim());
    return [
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
        id: 'reset-name',
        label: t('app.library.libraries.resetName'),
        disabled: !hasName,
      },
      {
        id: 'reset-description',
        label: t('app.library.libraries.resetDescription'),
        disabled: !hasDescription,
      },
      { id: 'reset', label: t('app.library.libraries.reset'), destructive: true },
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

  /** Сброс цвета библиотеки: цвет снимается, остальное оформление остаётся. */
  function resetColor(path: string) {
    void saveAppearance(path, { color: undefined });
  }

  /** Сброс иконки библиотеки: иконка снимается, остальное остаётся. */
  function resetIcon(path: string) {
    void saveAppearance(path, { icon: undefined });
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
    if (action === 'rename') {
      startEditing(entry, 'name');
    }
    if (action === 'describe') {
      startEditing(entry, 'description');
    }
    if (action === 'reset-name') {
      void saveAppearance(entry.path, { name: undefined });
    }
    if (action === 'reset-description') {
      void saveAppearance(entry.path, { description: undefined });
    }
    if (action === 'reset') {
      resetAppearance(entry.path);
    }
    if (action === 'forget') {
      void forget(entry.path);
    }
  }

  onMount(() => {
    let unlisten: (() => void) | undefined;
    void (async () => {
      unlisten = await listenEvent('library-index-progress', (value) => {
        const payload = value as { percent?: number };
        if (openingPath !== null && typeof payload?.percent === 'number') {
          progressPercent = payload.percent;
        }
      });
    })();
    return () => {
      unlisten?.();
    };
  });
</script>

<ManageDialog
  bind:open
  {required}
  testId="library-switcher"
  title={t('app.library.switcher.title')}
  dialogLabel={t('app.library.switcher.dialog')}
  items={entries}
  key={(entry) => entry.path}
  label={libraryLabel}
  matches={(entry, needle) =>
    libraryLabel(entry).toLowerCase().includes(needle) ||
    entry.path.toLowerCase().includes(needle)}
  meta={(entry) => {
    if (openingPath === entry.path) {
      return t('app.library.libraries.indexing');
    }
    if (entry.bookCount !== undefined) {
      return libraryBooksLabel(entry.bookCount);
    }
    if (!entry.available) {
      return t('app.library.libraries.missingFolder');
    }
    return '';
  }}
  disabled={(entry) => !entry.available}
  active={(entry) => entry.path === activePath}
  status={(entry) =>
    !entry.available ? 'unavailable' : entry.path === activePath ? 'active' : 'available'}
  color={(entry) => entry.color}
  progress={(entry) => (entry.path === openingPath ? (progressPercent ?? 0) : null)}
  icon={(entry) => entry.icon}
  cardStyle={cardStyle}
  description={(entry) => entry.description}
  actions={entryActions}
  actionsLabel={t('app.library.libraries.actionsLabel')}
  colors={colorOptions}
  colorsLabel={t('app.library.libraries.colorLabel')}
  onColorSelect={(entry, color) =>
    void saveAppearance(entry.path, { color: normalizeLibraryColor(color) })}
  onColorReset={(entry) => resetColor(entry.path)}
  colorResetLabel={t('app.library.libraries.resetColor')}
  icons={iconOptions}
  iconsLabel={t('app.library.libraries.iconLabel')}
  onIconSelect={(entry, icon) =>
    void saveAppearance(entry.path, { icon: normalizeLibraryIcon(icon) })}
  onIconReset={(entry) => resetIcon(entry.path)}
  iconResetLabel={t('app.library.libraries.resetIcon')}
  onAction={runEntryAction}
  onSelect={selectLibrary}
  onDetails={(entry) => (detailsPath = entry.path)}
  propertiesTitle={t('app.library.libraries.properties')}
  bind:detailsId={detailsPath}
  backLabel={t('app.library.libraries.backToList')}
  {onClose}
  onAdd={onAdd}
  addTitle={t('app.library.libraries.add')}
  addBusy={opening}
  searchPlaceholder={t('app.library.switcher.search')}
  notFoundText={t('app.library.switcher.notFound')}
  loadingText={loading ? t('app.loading') : ''}
  listTestId="library-switcher-list"
  itemTestId="library-switcher-item"
  openTestId="library-open"
  nameTestId="library-name"
  propertiesTestId="library-properties-open"
  progressTestId="library-progress-fill"
  backTestId="library-details-back"
  cardTestId="library-card"
  cardNameTestId="library-card-name"
  cardDescriptionTestId="library-card-description"
  statusTestId="library-card-status"
  detailsTestId="library-card-details"
  addTestId="library-switcher-add"
  closeTestId="library-switcher-close"
  searchCounterTestId="libraries-filter-counter"
>
  {#snippet statusAside(entry)}
    <Badge variant="outline">{providerLabel(entry.providerName)}</Badge>
  {/snippet}

  {#snippet details(entry)}
    <div class="flex min-w-0 flex-none flex-col gap-3 px-3 py-3">
      <dl class="m-0 flex flex-col gap-2">
        {#if entry.bookCount !== undefined}
          <div class="flex flex-col gap-0.5">
            <dt class="role-caption text-[var(--muted-foreground)]">
              {t('app.library.libraries.booksTitle')}
            </dt>
            <dd class="m-0 role-body" data-testid="library-card-books">
              {entry.bookCount}
            </dd>
          </div>
        {/if}
        {#if entry.addedAtMillis}
          <div class="flex flex-col gap-0.5">
            <dt class="role-caption text-[var(--muted-foreground)]">
              {t('app.library.libraries.openedLabel')}
            </dt>
            <dd class="m-0 role-body">
              {formatDateTime(entry.addedAtMillis)}
            </dd>
          </div>
        {/if}
        <div class="flex flex-col gap-0.5">
          <dd class="m-0">
            <PathField
              value={entry.path}
              label={t('app.library.libraries.locationShort')}
              tone={entry.available ? undefined : 'danger'}
              note={entry.available ? '' : t('app.library.libraries.missing')}
              testId="library-card-path"
            />
          </dd>
        </div>
      </dl>

      <Button
        variant="secondary"
        size="sm"
        class="self-start"
        disabled={!entry.available}
        testId="library-card-folder"
        onclick={() => void openFolder(entry.path)}
      >
        <Icon name="folder" />
        {t('app.library.libraries.openFolder')}
      </Button>
    </div>
  {/snippet}

  {#snippet afterSearch()}
    {#if error}
      <div class="flex flex-none flex-col">
        <ErrorState message={error} testId="library-rail-error" />
      </div>
    {/if}
  {/snippet}
</ManageDialog>

<Dialog
  open={editingEntry !== null && editingField !== null}
  title={editingDialog.title}
  nested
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
