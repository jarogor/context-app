<script lang="ts">
  import {
    BookCover,
    Button,
    Dialog,
    Icon,
    Input,
    ManageDialog,
    NameDescriptionEditor,
    type MenuAction,
    type MenuColor,
    type MenuIcon,
  } from '@context/ui';
  import { t } from '@context/i18n';
  import { formatDateTime } from '../../shared/format';
  import { cachedCovers, loadCovers, type CoverMap } from '../library/covers';
  import { noteColorLabel } from '../notes/model';
  import { pushDismissLayer } from '../hotkeys/dismiss-layer';
  import {
    PROJECT_COLORS,
    PROJECT_COLOR_SWATCHES,
    PROJECT_ICONS,
    normalizeProjectColor,
    normalizeProjectIcon,
    optionalProjectText,
    projectPanelStyle,
    type ProjectColor,
    type ProjectIcon,
  } from './project-appearance';
  import type { ProjectAppearancePatch } from './project-registry';

  /** Проект в панели. */
  export interface ProjectRailItem {
    /** Идентификатор проекта. */
    id: string;
    /** Имя проекта. */
    name: string;
    /** Время создания (Unix, мс); необязательно. */
    createdAtMillis?: number;
    /** Время последнего открытия (Unix, мс); 0 — не открывали. */
    openedAtMillis?: number;
    /** Пути книг вкладок проекта. */
    bookPaths?: string[];
    /** Пользовательское описание проекта; отсутствует, если не задано. */
    description?: string;
    /** Иконка оформления проекта; отсутствует, если не задана. */
    icon?: ProjectIcon;
    /** Цвет оформления проекта; отсутствует, если не задан. */
    color?: ProjectColor;
  }

  /**
   * Окно проектов внутри раздела.
   *
   * Выбор проекта — редкое действие, поэтому постоянной колонки нет: список
   * живёт в окне, которое открывается названием проекта в шапке. Свойства
   * выбранного проекта открываются в этом же окне вместо списка, а возврат к
   * списку — кнопкой вверху окна.
   */
  interface Props {
    /** Открыто ли окно (двусторонняя привязка). */
    open?: boolean;
    /** Окно обязательное: пока проект не выбран, закрыть его нельзя. */
    required?: boolean;
    /** Проекты в порядке отображения. */
    projects: ProjectRailItem[];
    /** Идентификатор текущего (открытого) проекта. */
    currentId: string | null;
    /** Создание проекта с указанным именем. */
    onCreate: (name: string) => void;
    /** Открытие проекта. */
    onOpen: (id: string) => void;
    /** Переименование проекта. */
    onRename: (id: string, name: string) => void;
    /** Удаление проекта. */
    onRemove: (id: string) => void;
    /** Правка пользовательского оформления проекта. */
    onAppearance: (id: string, patch: ProjectAppearancePatch) => void;
    /** Закрытие окна пользователем. */
    onClose?: () => void;
  }

  let {
    open = $bindable(false),
    required = false,
    projects,
    currentId,
    onCreate,
    onOpen,
    onRename,
    onRemove,
    onAppearance,
    onClose,
  }: Props = $props();

  /** Проект, свойства которого открыты окном; `null` — показан список. */
  let detailsId: string | null = $state(null);

  /** Открыто ли поле создания проекта. */
  let composerOpen = $state(false);

  /** Черновик имени создаваемого проекта. */
  let newName = $state('');

  /** Узел поля создания: к нему ставится фокус при открытии. */
  let composerField = $state<HTMLInputElement | undefined>();

  /** Поле оформления, которое правится диалогом. */
  let editingField = $state<'name' | 'description' | null>(null);

  /** Проект, свойства которого открыты окном. */
  const selected = $derived(
    detailsId === null ? null : (projects.find((item) => item.id === detailsId) ?? null),
  );

  /** Все различные пути книг проекта. */
  function bookPaths(item: ProjectRailItem): string[] {
    const unique: string[] = [];
    for (const path of item.bookPaths ?? []) {
      if (path && !unique.includes(path)) {
        unique.push(path);
      }
    }
    return unique;
  }

  /** Число открытых вкладок проекта. */
  function tabCount(item: ProjectRailItem): number {
    return (item.bookPaths ?? []).filter((path) => path).length;
  }

  /** Обложки книг проектов: кэш бутстрапа плюс догруженные. */
  let loadedCovers = $state<CoverMap>({});

  /** Пути, обложки которых уже запрошены: повторный запрос не запускается. */
  const requested = new Set<string>();

  /** Обложки всех книг проектов по абсолютному пути файла. */
  const covers = $derived<CoverMap>({
    ...cachedCovers(projects.flatMap(bookPaths)),
    ...loadedCovers,
  });

  /** Догрузка обложек книг, которых нет в кэше (добавлены после запуска). */
  $effect(() => {
    const paths = [...new Set(projects.flatMap(bookPaths))].filter(
      (path) => !(path in covers) && !requested.has(path),
    );
    if (paths.length === 0) {
      return;
    }
    for (const path of paths) {
      requested.add(path);
    }
    void loadCovers(paths).then(() => {
      loadedCovers = { ...loadedCovers, ...cachedCovers(paths) };
    });
  });

  /** Создание проекта из поля ввода. */
  function createFromField() {
    const name = newName.trim();
    if (!name) {
      return;
    }
    onCreate(name);
    newName = '';
    composerOpen = false;
    open = false;
  }

  /**
   * Открытие проекта из списка.
   *
   * Окно закрывается, когда проект действительно открылся: открытие идёт
   * через оболочку и может не состояться. Уже открытый проект выбор просто
   * закрывает — открывать заново нечего.
   */
  function selectProject(item: ProjectRailItem) {
    if (item.id === currentId) {
      open = false;
      return;
    }
    onOpen(item.id);
  }

  /** Открытие окна сразу на свойствах текущего проекта. */
  export function showDetails() {
    detailsId = currentId;
    open = true;
  }

  /** Скрытие поля создания без создания проекта. */
  function closeComposer() {
    composerOpen = false;
    newName = '';
  }

  /** Показ поля создания и постановка фокуса после его появления. */
  function openComposer() {
    composerOpen = true;
  }

  $effect(() => {
    if (composerOpen && composerField) {
      composerField.focus();
    }
  });

  /** Пункты меню проекта: оформление и удаление.
   *
   * Открытие проекта в меню не нужно: строка списка открывает его сама.
   * Оформление сбрасывается по частям — название и описание снимаются каждый
   * своим пунктом, а цвет и иконка — кнопками рядом со своим выбором. Общий
   * сброс снимает всё сразу.
   */
  function projectActions(item: ProjectRailItem): MenuAction[] {
    const hasDescription = Boolean(item.description?.trim());
    const customName = item.name.trim() !== t('app.project.defaultName');
    return [
      { id: 'rename', label: t('app.project.editName') },
      {
        id: 'describe',
        label: hasDescription ? t('app.project.editDescription') : t('app.project.addDescription'),
      },
      {
        id: 'reset-name',
        label: t('app.project.resetName'),
        disabled: !customName,
      },
      {
        id: 'reset-description',
        label: t('app.project.resetDescription'),
        disabled: !hasDescription,
      },
      { id: 'reset', label: t('app.project.reset'), destructive: true },
      {
        id: 'delete',
        label: t('app.project.delete'),
        separatorBefore: true,
        destructive: true,
      },
    ];
  }

  /** Образцы выбора цвета проекта. */
  function colorOptions(item: ProjectRailItem): MenuColor[] {
    return PROJECT_COLORS.map((color) => ({
      id: color,
      label: noteColorLabel(color),
      color: PROJECT_COLOR_SWATCHES[color],
      selected: color === item.color,
    }));
  }

  /** Образцы выбора иконки проекта. */
  function iconOptions(item: ProjectRailItem): MenuIcon[] {
    return PROJECT_ICONS.map((icon) => ({
      id: icon,
      label: icon,
      selected: icon === item.icon,
    }));
  }

  /** Стиль шапки свойств: заливка цветом записи и пара чернил на ней. */
  function cardStyle(item: ProjectRailItem | null): string {
    return projectPanelStyle(item?.color);
  }

  /** Заголовок, подпись и вид открытой формы оформления. */
  const editingDialog = $derived.by(() => {
    if (editingField === 'description') {
      return {
        title: t('app.project.descriptionLabel'),
        label: t('app.project.descriptionLabel'),
        multiline: true,
      };
    }
    return {
      title: t('app.project.nameLabel'),
      label: t('app.project.nameLabel'),
      multiline: false,
    };
  });

  /** Значение поля открытой формы оформления. */
  const editingValue = $derived(
    editingField === 'description' ? (selected?.description ?? '') : (selected?.name ?? ''),
  );

  /** Начало правки текстового оформления проекта. */
  function startEditing(field: 'name' | 'description') {
    editingField = field;
  }

  /** Закрытие формы оформления без сохранения. */
  function cancelEditing() {
    editingField = null;
  }

  /** Регистрация правки слоем закрытия: Escape снимает правку, не трогая
   * раздел. */
  $effect(() => {
    if (editingField === null) {
      return;
    }
    return pushDismissLayer(() => {
      cancelEditing();
    });
  });

  /** Сохранение введённого текста; пустая строка снимает значение.
   *
   * Имя проекта — его основной идентификатор, поэтому пустое имя не
   * сохраняется. Описание снимается пустым значением.
   */
  function commitEditing(value: string) {
    const item = selected;
    const field = editingField;
    if (!item || !field) {
      return;
    }
    const text = optionalProjectText(value);
    if (field === 'name') {
      if (text) {
        onRename(item.id, text);
      }
    } else {
      onAppearance(item.id, { description: text });
    }
    cancelEditing();
  }

  /** Обработка действия проекта из меню. */
  function runProjectAction(item: ProjectRailItem, action: string) {
    if (action === 'rename') {
      startEditing('name');
    }
    if (action === 'describe') {
      startEditing('description');
    }
    if (action === 'reset-name') {
      onRename(item.id, t('app.project.defaultName'));
    }
    if (action === 'reset-description') {
      onAppearance(item.id, { description: undefined });
    }
    if (action === 'reset') {
      resetAppearance(item);
    }
    if (action === 'delete') {
      onRemove(item.id);
      detailsId = null;
    }
  }

  /** Сброс оформления: описание, иконка и цвет снимаются разом. */
  function resetAppearance(item: ProjectRailItem) {
    onAppearance(item.id, { description: undefined, icon: undefined, color: undefined });
  }

  /** Сброс цвета проекта: цвет снимается, иконка и подписи остаются. */
  function resetProjectColor(item: ProjectRailItem) {
    onAppearance(item.id, { color: undefined });
  }

  /** Сброс иконки проекта: иконка снимается, цвет и подписи остаются. */
  function resetProjectIcon(item: ProjectRailItem) {
    onAppearance(item.id, { icon: undefined });
  }
</script>

<ManageDialog
  bind:open
  {required}
  testId="project-switcher"
  title={t('app.project.switcher.title')}
  dialogLabel={t('app.project.switcher.dialog')}
  items={projects}
  key={(item) => item.id}
  label={(item) => item.name}
  meta={(item) =>
    `${t('app.project.count', { count: bookPaths(item).length })} · ${t('app.project.tabsCount', {
      count: tabCount(item),
    })}`}
  active={(item) => item.id === currentId}
  status={(item) => (item.id === currentId ? 'active' : 'available')}
  color={(item) => item.color}
  icon={(item) => item.icon}
  cardStyle={cardStyle}
  description={(item) => item.description}
  actions={projectActions}
  actionsLabel={t('app.project.actionsLabel')}
  colors={colorOptions}
  colorsLabel={t('app.project.colorLabel')}
  onColorSelect={(item, color) => onAppearance(item.id, { color: normalizeProjectColor(color) })}
  onColorReset={resetProjectColor}
  colorResetLabel={t('app.project.resetColor')}
  icons={iconOptions}
  iconsLabel={t('app.project.iconLabel')}
  onIconSelect={(item, icon) => onAppearance(item.id, { icon: normalizeProjectIcon(icon) })}
  onIconReset={resetProjectIcon}
  iconResetLabel={t('app.project.resetIcon')}
  onAction={runProjectAction}
  onSelect={selectProject}
  onDetails={(item) => (detailsId = item.id)}
  propertiesTitle={t('app.project.properties')}
  bind:detailsId
  backLabel={t('app.project.switcher.backToList')}
  {onClose}
  onAdd={openComposer}
  addTitle={t('app.project.switcher.add')}
  searchPlaceholder={t('app.project.switcher.search')}
  notFoundText={t('app.project.switcher.notFound')}
  listTestId="project-switcher-list"
  itemTestId="project-item"
  openTestId="project-open"
  nameTestId="project-name"
  propertiesTestId="project-properties-open"
  backTestId="project-details-back"
  cardTestId="project-card"
  cardNameTestId="project-card-name"
  cardDescriptionTestId="project-card-description"
  statusTestId="project-card-status"
  detailsTestId="project-card-details"
  addTestId="project-switcher-add"
  closeTestId="project-switcher-close"
  searchCounterTestId="projects-counter"
>
  {#snippet afterSearch()}
    {#if composerOpen}
      <div class="flex flex-none items-center gap-2" data-testid="project-composer">
        <Input
          bind:element={composerField}
          bind:value={newName}
          placeholder={t('app.search.newProject.placeholder')}
          ariaLabel={t('app.search.newProject.placeholder')}
          clearable
          class="min-w-0 flex-1"
          onkeydown={(event) => {
            if (event.key === 'Enter') {
              createFromField();
            }
            if (event.key === 'Escape') {
              closeComposer();
            }
          }}
        />
        <Button
          variant="primary"
          size="icon"
          title={t('app.project.create')}
          ariaLabel={t('app.project.saveCreate')}
          testId="project-composer-create"
          onclick={createFromField}
        >
          <Icon name="plus" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          title={t('app.project.createCancel')}
          ariaLabel={t('app.project.createCancel')}
          testId="project-composer-cancel"
          onclick={closeComposer}
        >
          <Icon name="close" />
        </Button>
      </div>
    {/if}
  {/snippet}

  {#snippet details(item)}
    <div class="flex min-w-0 flex-none flex-col gap-3 px-3 py-3">
      <dl class="m-0 flex flex-col gap-2">
        {#if item.createdAtMillis}
          <div class="flex flex-col gap-0.5">
            <dt class="role-caption text-[var(--muted-foreground)]">
              {t('app.project.panel.created')}
            </dt>
            <dd class="m-0 role-body" data-testid="project-meta">
              {formatDateTime(item.createdAtMillis)}
            </dd>
          </div>
        {/if}
        {#if item.openedAtMillis}
          <div class="flex flex-col gap-0.5">
            <dt class="role-caption text-[var(--muted-foreground)]">
              {t('app.project.panel.opened')}
            </dt>
            <dd class="m-0 role-body">{formatDateTime(item.openedAtMillis)}</dd>
          </div>
        {/if}
        <div
          class="flex flex-wrap items-center gap-x-4 gap-y-1 role-body"
          data-testid="project-panel-counts"
        >
          <span class="inline-flex items-center gap-1.5">
            <Icon name="book" class="h-3.5 w-3.5" />
            {t('app.project.count', { count: bookPaths(item).length })}
          </span>
          <span class="inline-flex items-center gap-1.5">
            <Icon name="tabs" class="h-3.5 w-3.5" />
            {t('app.project.tabsCount', { count: tabCount(item) })}
          </span>
        </div>
      </dl>

      <section class="flex flex-col gap-2">
        <h3 class="role-subtitle text-[var(--muted-foreground)]">
          {t('app.project.panel.books')}
        </h3>
        {#if bookPaths(item).length > 0}
          <ul
            class="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(calc(var(--spacing)*7),1fr))] gap-2 p-0"
            data-testid="project-panel-covers"
          >
            {#each bookPaths(item) as path (path)}
              <li>
                <BookCover
                  src={covers[path]}
                  class="aspect-[2/3] w-full rounded-sm"
                  testId="project-panel-cover"
                />
              </li>
            {/each}
          </ul>
        {:else}
          <p class="m-0 role-body text-[var(--muted-foreground)]">
            {t('app.project.panel.noBooks')}
          </p>
        {/if}
      </section>
    </div>
  {/snippet}
</ManageDialog>

<Dialog
  open={editingField !== null}
  title={editingDialog.title}
  nested
  onOpenChange={(next) => !next && cancelEditing()}
>
  {#if editingField}
    {#key `${selected?.id}:${editingField}`}
      <NameDescriptionEditor
        label={editingDialog.label}
        value={editingValue}
        multiline={editingDialog.multiline}
        testId="project-appearance-editor"
        onSave={commitEditing}
        onCancel={cancelEditing}
      />
    {/key}
  {/if}
</Dialog>
