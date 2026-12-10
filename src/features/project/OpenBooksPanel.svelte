<script lang="ts">
  import { t } from '@context/i18n';
  import { untrack } from 'svelte';
  import {
    ActionMenu,
    Badge,
    Button,
    Icon,
    MetaList,
    NameDescriptionEditor,
    RowActions,
    SidePanel,
    Input,
    TAB_ICON_NAMES,
    type IconName,
    type MenuAction,
    type MenuColor,
    type MenuIcon,
    type MetaItem,
  } from '@context/ui';
  import {
    DEFAULT_PANE_LIMIT,
    openAvailability,
    TAB_COLORS,
    type PaneDirection,
    type ProjectLayout,
    type TabColor,
    type TabAppearancePatch,
    type ProjectTab,
  } from './project';
  import { noteColorLabel, NOTE_COLOR_SWATCHES } from '../notes/notes';
  import { pushDismissLayer } from '../hotkeys/dismiss-layer';
  import { openBookFile } from '../reader/reader';
  import {
    tabBookTitle,
    tabColorMark,
    tabCustomName,
    tabFormatLabel,
    tabLabel,
    tabTooltip,
  } from './tab-appearance';
  import { trackPointerDrag } from './pointer-drag';
  import { hotkeyHint } from '../hotkeys/registry';

  interface Props {
    /** Вкладки проекта. */
    tabs: ProjectTab[];
    /** Активная вкладка. */
    activeTabId: string | null;
    /** Лимит числа открытых вкладок проекта. */
    openTabsLimit: number;
    /** Выбор книги. */
    onSelect: (id: string) => void;
    /** Закрытие вкладки. */
    onClose: (id: string) => void;
    /** Дублирование вкладки. */
    onDuplicate: (id: string) => void;
    /** Перемещение вкладки на новую позицию в составе проекта. */
    onReorder: (id: string, toIndex: number) => void;
    /** Добавление вкладки областью рядом с опорной (активной) вкладкой. */
    onAddPane?: (id: string, direction: PaneDirection) => void;
    /** Раскладка областей: направление кнопок добавления и сама их уместность. */
    layout?: ProjectLayout;
    /** Вкладки, уже показанные областями: их добавлять незачем. */
    paneTabIds?: readonly string[];
    /** Предел числа областей: по нему гаснут кнопки добавления. */
    paneLimit?: number;
    /**
     * Будущий порядок вкладок во время переноса; `null` — переноса нет.
     *
     * Номер на панели активной вкладки показывает то же, что уже видно в
     * списке: результат, который получится после отпускания.
     */
    onPreviewOrder?: (order: readonly string[] | null) => void;
    /** Правка оформления вкладки. */
    onEditAppearance: (id: string, patch: TabAppearancePatch) => void;
    /** Добавление книги (переход в библиотеку). */
    onAddBook: () => void;
    /** Открытие книги с диска. */
    onAddFile: () => void;
    /** Закрытие панели (на узком окне панель перекрывает содержимое). */
    onClosePanel?: () => void;
    /** Панель накрывает книгу, а не стоит рядом с ней. */
  }

  let {
    tabs,
    activeTabId,
    openTabsLimit,
    onSelect,
    onClose,
    onDuplicate,
    onReorder,
    onAddPane,
    layout = 'single',
    paneTabIds = [],
    paneLimit = DEFAULT_PANE_LIMIT,
    onPreviewOrder,
    onEditAppearance,
    onAddBook,
    onAddFile,
    onClosePanel,
  }: Props = $props();

  /** Доступность создания новых вкладок при текущем лимите. */
  const availability = $derived(openAvailability(tabs.length, openTabsLimit));

  /** Создание новых вкладок заблокировано: лимит достигнут или превышен. */
  const openBlocked = $derived(availability !== 'available');

  /** Лимит превышен: вкладок больше, чем разрешено. */
  const overLimit = $derived(availability === 'over-limit');

  /** Краткая подсказка заблокированным кнопкам открытия. */
  const openBlockedTitle = $derived(
    overLimit ? t('app.project.area.limitExceeded') : t('app.project.area.limitReached'),
  );

  /** Подсказка кнопке открытия: краткая при блокировке, обычная иначе. */
  function openButtonTitle(base: string): string {
    return openBlocked ? openBlockedTitle : base;
  }

  /** Предел областей достигнут: новые области не добавляются. */
  const paneLimitReached = $derived(paneTabIds.length >= paneLimit);

  /** Раскладка разделена: вкладку можно добавить областью. */
  const paneSplit = $derived(layout !== 'single');

  /**
   * Направления, которыми вкладку добавляют областью.
   *
   * Раскладка одна на проект: рядом — «слева/справа», друг под другом —
   * «сверху/снизу». Кнопка стоит на строке самой вкладки: добавляют ту книгу,
   * которую выбрали, а не следующую по порядку.
   */
  const paneDirections: {
    direction: PaneDirection;
    icon: 'chevron-left' | 'chevron-right' | 'chevron-up' | 'chevron-down';
    label: string;
  }[] = $derived(
    layout === 'rows'
      ? [
          { direction: 'before', icon: 'chevron-up', label: t('app.project.pane.addAbove') },
          { direction: 'after', icon: 'chevron-down', label: t('app.project.pane.addBelow') },
        ]
      : [
          { direction: 'before', icon: 'chevron-left', label: t('app.project.pane.addLeft') },
          { direction: 'after', icon: 'chevron-right', label: t('app.project.pane.addRight') },
        ],
  );

  /** Показывать ли у вкладки кнопки добавления областью. */
  function canAddPane(tab: ProjectTab): boolean {
    return paneSplit && Boolean(onAddPane) && !paneTabIds.includes(tab.id);
  }

  /** Строка поиска по вкладкам. */
  let query = $state('');

  /** Идентификатор вкладки, у которой открыта правка имени или описания. */
  let editingTabId: string | null = $state(null);

  /** Какое текстовое свойство правится: имя или описание. */
  let editingField: 'name' | 'description' | null = $state(null);

  /** Значение поля правки у открытой формы. */
  const editingValue = $derived.by(() => {
    const tab = tabs.find((item) => item.id === editingTabId);
    if (!tab || !editingField) {
      return '';
    }
    return editingField === 'name' ? (tab.name ?? '') : (tab.description ?? '');
  });

  /** Подпись поля правки: имя или описание вкладки. */
  const editingLabel = $derived(
    editingField === 'description'
      ? t('app.project.area.tab.descriptionLabel')
      : t('app.project.area.tab.nameLabel'),
  );

  /** Escape снимает правку, не закрывая панель.
   *
   * Клавиша приходит от общего диспетчера: собственного обработчика `Escape`
   * у формы нет, иначе одно нажатие закрывало бы два слоя сразу.
   */
  $effect(() => {
    if (editingTabId === null) {
      return;
    }
    return pushDismissLayer(() => {
      cancelEditing();
    });
  });

  /** Список вкладок: по нему прокручивается активная. */
  let listEl = $state<HTMLUListElement | undefined>();

  /** Совпадает ли вкладка с поиском по имени, названию книги и описанию. */
  function matchesQuery(tab: ProjectTab, needle: string): boolean {
    if (!needle) {
      return true;
    }
    return (
      tabLabel(tab).toLowerCase().includes(needle) ||
      tab.title.toLowerCase().includes(needle) ||
      (tab.description ?? '').toLowerCase().includes(needle)
    );
  }

  /** Идентификатор перетаскиваемой вкладки; `null` — перетаскивания нет. */
  let draggingId = $state<string | null>(null);

  /** Идентификатор строки под указателем: место, куда встанет вкладка. */
  let dropRowId = $state<string | null>(null);

  /** Границы строк на момент начала переноса.
   *
   * Снимок нужен потому, что превью уже переставляет строки: если считать цель
   * по живому расположению, она «уезжала» бы за курсором вместе с самой
   * перетаскиваемой вкладкой.
   */
  let dragRows = $state<Array<{ id: string; top: number; bottom: number }>>([]);

  /**
   * Состав вкладок с учётом превью переноса.
   *
   * Пока вкладку держат, она уже стоит на месте, куда её опустят: порядок и
   * нумерация показывают будущий результат, а не только текущее состояние.
   */
  const previewTabs = $derived.by(() => {
    if (draggingId === null || dropRowId === null) {
      return tabs;
    }
    const from = tabs.findIndex((tab) => tab.id === draggingId);
    const to = tabs.findIndex((tab) => tab.id === dropRowId);
    if (from < 0 || to < 0 || from === to) {
      return tabs;
    }
    const next = [...tabs];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    return next;
  });

  /** Вкладки, отфильтрованные поиском: в порядке превью. */
  const visible = $derived.by(() => {
    const needle = query.trim().toLowerCase();
    return previewTabs.filter((tab) => matchesQuery(tab, needle));
  });

  /** Сообщение наружу о будущем порядке: номер на панели сверху совпадает. */
  $effect(() => {
    const order = draggingId === null ? null : previewTabs.map((tab) => tab.id);
    untrack(() => onPreviewOrder?.(order));
  });

  /**
   * Показ активной вкладки в списке.
   *
   * Вкладку переключают и в полосе сверху, а не только в самой панели. Если
   * выбранная вкладка оказалась за пределами видимой части списка, прокрутка
   * подводится к ней. Список при этом сдвигается ровно настолько, насколько
   * нужно: полностью видимая строка остаётся на месте, и при каждом
   * переключении список не «дёргается». Фильтр поиска может скрыть активную
   * вкладку: тогда строки нет, и прокручивать нечего.
   */
  $effect(() => {
    // Активная вкладка, состав видимых строк и сам список — зависимости
    // эффекта: список привязывается после первого кадра, и без него эффект
    // выполнился бы вхолостую, оставив активную вкладку за пределами видимой
    // части.
    const id = activeTabId;
    const shown = visible;
    const el = listEl;
    if (id === null || !el || shown.length === 0) {
      return;
    }
    // Эффект выполняется после отрисовки, когда строки уже в списке.
    untrack(() => {
      const active = Array.from(
        el.querySelectorAll<HTMLElement>('[data-testid="open-books-item"]'),
      ).find((item) => item.dataset.tabId === id);
      if (!active) {
        return;
      }
      // Сдвиг считается по границам видимой части списка и самой строки:
      // прокручивается только список, а не страница целиком.
      const list = el.getBoundingClientRect();
      const row = active.getBoundingClientRect();
      if (row.top < list.top) {
        el.scrollTop += row.top - list.top;
      } else if (row.bottom > list.bottom) {
        el.scrollTop += row.bottom - list.bottom;
      }
    });
  });

  /** Номер вкладки в составе проекта (с единицы).
   *
   * Нумерация берётся из состава с учётом превью переноса: при поиске номера
   * остаются позициями в составе, а при переносе показывают будущий порядок.
   */
  function tabNumber(id: string): number {
    return previewTabs.findIndex((tab) => tab.id === id) + 1;
  }

  /** Пункты меню вкладки.
   *
   * Название и описание называются по состоянию: пока значения нет, пункт
   * предлагает добавить его, а после — редактировать. Пользователь видит, что
   * произойдёт, не открывая пункт. Иконка есть у каждого пункта: меню длинное, и
   * значок помогает найти действие, не читая подписи.
   */
  function appearanceActions(tab: ProjectTab): MenuAction[] {
    const hasName = Boolean(tab.name?.trim());
    const hasDescription = Boolean(tab.description?.trim());
    return [
      {
        id: 'rename',
        label: hasName ? t('app.project.area.tab.editName') : t('app.project.area.tab.addName'),
        icon: 'tag',
      },
      {
        id: 'describe',
        label: hasDescription
          ? t('app.project.area.tab.editDescription')
          : t('app.project.area.tab.addDescription'),
        icon: 'text',
      },
      { id: 'duplicate', label: t('app.project.area.tab.duplicate'), icon: 'duplicate', disabled: openBlocked },
      { id: 'external', label: t('app.project.area.tab.openExternal'), icon: 'external-link' },
      { id: 'copyPath', label: t('app.project.area.tab.copyPath'), icon: 'copy' },
      { id: 'reset', label: t('app.project.area.tab.reset'), icon: 'refresh', destructive: true },
      { id: 'close', label: t('app.project.area.tab.close'), icon: 'close', destructive: true },
    ];
  }

  /** Образцы выбора цвета вкладки: общая палитра заметок, текущий цвет отмечен. */
  function colorOptions(current?: TabColor): MenuColor[] {
    return TAB_COLORS.map((color) => ({
      id: color,
      label: noteColorLabel(color),
      color: NOTE_COLOR_SWATCHES[color],
      selected: color === current,
    }));
  }

  /** Образцы выбора иконки вкладки: текущая иконка отмечена. */
  function iconOptions(current?: IconName): MenuIcon[] {
    return TAB_ICON_NAMES.map((icon) => ({ id: icon, label: icon, selected: icon === current }));
  }

  /** Метаинформация пункта: книга и путь к её файлу.
   *
   * Название книги показывается, только если вкладка переименована: иначе оно
   * уже стоит подписью пункта. Путь показывается всегда — по нему видно, что это
   * за файл, даже когда вкладки одной книги открыты несколько раз. Вместо иконки
   * каталога перед путём стоит метка формата книги: она и различает одинаково
   * названные вкладки разных форматов.
   *
   * Путь — ориентир, а не главное в строке: он набран мельче и моноширинным
   * шрифтом (`hint`), чтобы не спорить с названием вкладки.
   */
  function metaItems(tab: ProjectTab): MetaItem[] {
    const items: MetaItem[] = [];
    // Книга названа первой строкой вкладки — в метаинформации её не повторяем.
    if (tab.path) {
      items.push({
        badge: tabFormatLabel(tab),
        value: tab.path,
        title: tab.path,
        hint: true,
        testId: 'open-books-item-path',
      });
    }
    return items;
  }

  /** Классы пункта с учётом активности.
   *
   * Каждая строка на своей поверхности, поэтому список читается списком, а не
   * пустым фоном: неактивная — тихая ступень на полосе, наведение — светлее,
   * выбор — поверхность содержимого. Так же выглядят строки заметок: это одна
   * и та же роль, и разойтись они не должны.
   */
  function itemFillClass(tab: ProjectTab): string {
    // Три ступени по порядку смысла: неактивная сливается с полосой,
    // наведение отзывается шагом от неё, выбор — сплошной акцент палитры.
    // Порядок задан токенами, поэтому одинаков в светлых и тёмных наборах.
    return tab.id === activeTabId
      ? 'bg-[var(--tab-active-surface)] text-[var(--tab-active-foreground)] [--meta-ink:var(--surface-selected-foreground-muted)] [--meta-strong-ink:var(--surface-selected-foreground)]'
      : 'bg-[var(--tab-inactive-surface)] text-[var(--tab-inactive-foreground)] hover:bg-[var(--tab-hover-surface)] hover:text-[var(--tab-active-foreground)]';
  }

  /** Начало переноса вкладки в списке: запоминается нажатие до сдвига.
   *
   * Перенос строится на событиях указателя: нативное перетаскивание в окне
   * приложения оставляло строку серой и заедало курсор.
   */
  function startDrag(event: PointerEvent, tab: ProjectTab) {
    if (event.button !== 0) {
      return;
    }
    // Нажатие на кнопку меню и на поле формы не начинает перенос: это их
    // действия. Кнопка выбора строки, наоборот, покрывает весь пункт — иначе
    // перенос не начался бы нигде.
    const target = event.target as HTMLElement | null;
    if (target?.closest('input, textarea, [aria-haspopup="menu"]')) {
      return;
    }
    trackPointerDrag({
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      hitTest: (x, y) => rowAtPoint(x, y),
      onStart: () => {
        dragRows = snapshotRows();
        draggingId = tab.id;
        dropRowId = null;
      },
      onMove: (rowId) => {
        dropRowId = rowId;
      },
      onEnd: (rowId, moved) => {
        const from = tabs.findIndex((item) => item.id === tab.id);
        const to = rowId === null ? -1 : tabs.findIndex((item) => item.id === rowId);
        draggingId = null;
        dropRowId = null;
        dragRows = [];
        if (!moved || to < 0 || to === from) {
          return;
        }
        onReorder(tab.id, to);
      },
    });
  }

  /** Границы строк списка на момент начала переноса. */
  function snapshotRows(): Array<{ id: string; top: number; bottom: number }> {
    const el = listEl;
    if (!el) {
      return [];
    }
    return Array.from(el.querySelectorAll<HTMLElement>('[data-tab-id]')).map((item) => {
      const box = item.getBoundingClientRect();
      return { id: item.dataset.tabId ?? '', top: box.top, bottom: box.bottom };
    });
  }

  /** Строка, на место которой встанет перетаскиваемая вкладка; `null` — вне списка.
   *
   * Цель определяется по снимку границ и середине строки: вкладка встаёт туда,
   * куда её видно опустят, — на строку под указателем, а не между строками.
   */
  function rowAtPoint(x: number, y: number): string | null {
    const el = listEl;
    if (!el) {
      return null;
    }
    const list = el.getBoundingClientRect();
    if (x < list.left || x > list.right || y < list.top || y > list.bottom) {
      return null;
    }
    for (const row of dragRows) {
      if (y >= row.top && y <= row.bottom) {
        return row.id;
      }
    }
    return null;
  }

  /** Начало правки текстового свойства вкладки. */
  function startEditing(tab: ProjectTab, field: 'name' | 'description') {
    editingTabId = tab.id;
    editingField = field;
  }

  /** Завершение правки текстового свойства без сохранения. */
  function cancelEditing() {
    editingTabId = null;
    editingField = null;
  }

  /** Сохранение изменённого текстового свойства вкладки. */
  function commitEditing(value: string) {
    if (editingTabId === null || editingField === null) {
      return;
    }
    onEditAppearance(editingTabId, { [editingField]: value || undefined });
    cancelEditing();
  }

  /** Копирование полного пути книги в буфер обмена.
   *
   * Путь к файлу — то, что не помещается в строку целиком и нужно целиком:
   * его вставляют в проводник или другую программу. Буфер может быть
   * недоступен (нет разрешения или небезопасный контекст) — это не ошибка
   * области: копирование просто пропускается.
   */
  async function copyPath(path: string) {
    const value = path.trim();
    if (!value || typeof navigator === 'undefined' || !navigator.clipboard) {
      return;
    }
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      /* Буфер обмена недоступен — копирование пропускается. */
    }
  }

  /** Обработка пункта меню оформления вкладки. */
  function runAppearanceAction(tab: ProjectTab, action: string) {
    if (action === 'rename') {
      startEditing(tab, 'name');
    }
    if (action === 'describe') {
      startEditing(tab, 'description');
    }
    if (action === 'duplicate') {
      cancelEditing();
      onDuplicate(tab.id);
    }
    if (action === 'external') {
      cancelEditing();
      // Книга открывается системным приложением, привязанным к её формату:
      // проект остаётся как есть, вкладка не меняется.
      void openBookFile(tab.path);
    }
    if (action === 'copyPath') {
      cancelEditing();
      void copyPath(tab.path);
    }
    if (action === 'reset') {
      cancelEditing();
      onEditAppearance(tab.id, {
        name: undefined,
        description: undefined,
        icon: undefined,
        color: undefined,
      });
    }
    if (action === 'close') {
      cancelEditing();
      onClose(tab.id);
    }
  }
</script>

<SidePanel
  title={t('app.project.area.tabs')}
  testId="open-books-panel"
  side="left"
  class="w-[var(--notes-panel-width)]"
  onClose={onClosePanel}
>
  {#snippet headerActions()}
    <Badge variant={overLimit ? 'warning' : 'outline'}>{tabs.length} / {openTabsLimit}</Badge>
    <!--
      Открытие книги — действие над составом вкладок, поэтому живёт здесь, рядом
      со списком: новую вкладку создаёт новая книга.
    -->
    <span class="flex" title={openButtonTitle(t('app.project.area.addBook'))}>
      <Button
        size="icon"
        variant={overLimit ? 'ghost-danger' : 'ghost'}
        ariaLabel={t('app.project.area.addBook')}
        disabled={openBlocked}
        onclick={onAddBook}
      >
        <Icon name="plus" />
      </Button>
    </span>
    <span
      class="flex"
      title={openButtonTitle(hotkeyHint('project.add.book', t('app.project.area.addFile')))}
    >
      <Button
        size="icon"
        variant={overLimit ? 'ghost-danger' : 'ghost'}
        ariaLabel={t('app.project.area.addFile')}
        disabled={openBlocked}
        onclick={onAddFile}
      >
        <Icon name="folder" />
      </Button>
    </span>
  {/snippet}

  {#snippet search()}
    <Input
      bind:value={query}
      placeholder={t('app.search.tabs.placeholder')}
      ariaLabel={t('app.search.tabs.placeholder')}
      icon="search"
      clearable
    />
  {/snippet}

  <ul
    bind:this={listEl}
    class="m-0 flex min-h-0 flex-1 list-none flex-col gap-2 overflow-y-auto p-2"
    data-testid="open-books-list"
  >
    {#each visible as tab (tab.id)}
      <!--
        Набросок переносимой строки — свой вид, а не заливка активной или
        неактивной вкладки: иначе у выбранной строки он был бы контрастнее, и
        один и тот же перенос выглядел бы по-разному в зависимости от места.
      -->
      <li
        class="relative flex shrink-0 cursor-grab flex-col overflow-hidden rounded-[var(--radius)] px-3 py-2.5 transition-[background-color,color,box-shadow] {draggingId ===
        tab.id
          ? 'drag-draft'
          : itemFillClass(tab)}"
        data-testid="open-books-item"
        data-tab-id={tab.id}
        data-active={tab.id === activeTabId ? 'true' : 'false'}
        data-dragging={draggingId === tab.id ? 'true' : 'false'}
        onpointerdown={(event) => startDrag(event, tab)}
      >
        <!--
          Вся строка — одна кнопка выбора: нажатие в любом месте пункта, включая
          путь и дату, открывает вкладку. Раньше кликабельно было только
          название, и над путём файла курсор терял отзыв. Меню и форма правки
          стоят поверх кнопки и нажатие перехватывают сами.
        -->
        <button
          type="button"
          class="absolute inset-0 cursor-pointer [font-family:inherit] focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:outline-none focus-visible:ring-inset"
          aria-pressed={tab.id === activeTabId}
          aria-label={tabLabel(tab)}
          title={tabTooltip(tab)}
          onclick={(event) => {
            // Выбор мышью не оставляет фокус на строке: иначе следующее нажатие
            // клавиши рисовало бы на ней обводку, а `Home`/`End` прокручивали бы
            // список вместо книги. Выбор с клавиатуры фокус сохраняет — иначе
            // строка теряла бы место, с которого продолжают обход списка.
            const byPointer = event.detail > 0;
            onSelect(tab.id);
            if (byPointer) {
              event.currentTarget.blur();
            }
          }}
        ></button>
        <div class="pointer-events-none relative z-[1] flex items-start gap-2">
          <!--
            Номер — место вкладки в составе проекта, тот же, что в полосе
            вкладок: по нему вкладку находят в обоих местах. При поиске нумерация
            не меняется. В списке номер нейтрален: цвет вкладки живёт только на
            полосе, чтобы полосы и строки читались одинаково.
          -->
          <span
            class="shrink-0 tabular-nums opacity-60 role-caption"
            data-testid="open-books-item-number"
            >{tabNumber(tab.id)}</span
          >
          <!--
            Иконка стоит в одной строке с названием книги: это подпись самой
            книги, как у вкладки без оформления.
          -->
          <span class="flex min-w-0 flex-1 items-center gap-1.5 role-body">
            {#if tab.icon}
              <Icon name={tab.icon} class="h-3.5 w-3.5 flex-none" />
            {/if}
            <span class="min-w-0 flex-1 truncate" data-testid="open-books-item-book"
              >{tabBookTitle(tab)}</span
            >
          </span>
          <RowActions class="pointer-events-auto">
            <!--
              Добавление области стоит у самой вкладки: пользователь выбирает
              книгу и место рядом с опорной (активной) вкладкой, а не ищет
              действие в общем меню. Направление задаёт раскладка проекта.
            -->
            {#if canAddPane(tab)}
              {#each paneDirections as item (item.direction)}
                <Button
                  variant="ghost"
                  size="icon"
                  class="size-7"
                  title={paneLimitReached
                    ? t('app.project.pane.limitReached', { count: paneLimit })
                    : item.label}
                  ariaLabel={item.label}
                  testId="open-books-pane-{item.direction}"
                  disabled={paneLimitReached}
                  onclick={() => onAddPane?.(tab.id, item.direction)}
                >
                  <Icon name={item.icon} />
                </Button>
              {/each}
            {/if}
            <ActionMenu
              ariaLabel={t('app.project.area.tab.appearance')}
              title={overLimit ? t('app.project.area.limitExceeded') : t('app.project.area.tab.appearance')}
              class="h-7 w-7 {overLimit ? 'text-destructive' : ''}"
              mark={tabColorMark(tab.color, { active: tab.id === activeTabId })}
              items={appearanceActions(tab)}
              icons={iconOptions(tab.icon)}
              iconsLabel={t('app.project.area.tab.iconLabel')}
              oniconselect={(icon) => onEditAppearance(tab.id, { icon })}
              colors={colorOptions(tab.color)}
              colorsLabel={t('app.project.area.tab.colorLabel')}
              oncolorselect={(color) => onEditAppearance(tab.id, { color: color as TabColor })}
              onselect={(action) => runAppearanceAction(tab, action)}
            />
          </RowActions>
        </div>

        <!--
          Своё имя и описание — строки под шапкой во всю ширину: они начинаются
          там же, где номер, без отступа, который давала бы колонка с иконкой.
        -->
        {#if tabCustomName(tab)}
          <p
            class="pointer-events-none m-0 min-w-0 truncate pb-0.5 role-caption"
            data-testid="open-books-item-name"
          >
            {tabCustomName(tab)}
          </p>
        {/if}
        {#if tab.description}
          <p
            class="pointer-events-none whitespace-pre-wrap break-words pb-1.5 role-caption text-[var(--meta-ink,var(--muted-foreground))]"
            data-testid="open-books-item-description"
          >
            {tab.description}
          </p>
        {/if}
        <!--
          Форма правки стоит сразу под описанием и выше сведений о книге: она
          меняет то, что пользователь видит первым, и не должна оказаться ниже
          названия книги и пути, которые от неё не зависят.
        -->
        {#if editingTabId === tab.id && editingField}
          {@const field = editingField}
          <div class="relative z-[1] pb-1.5" data-testid="open-books-item-editor">
            {#key `${tab.id}:${field}`}
              <NameDescriptionEditor
                label={editingLabel}
                value={editingValue}
                multiline={field === 'description'}
                onSave={commitEditing}
                onCancel={cancelEditing}
              />
            {/key}
          </div>
        {/if}
        {#if metaItems(tab).length > 0}
          <!-- Путь и служебные сведения читаются приглушённой подписью: это
               ориентир, а не главное в строке, поэтому они не должны бросаться
               в глаза рядом с названием вкладки. Исключение — выделенная
               книга: её начертание сильнее, потому что по нему вкладку и
               узнают. -->
          <div class="pointer-events-none pb-1.5" data-testid="open-books-item-meta">
            <MetaList items={metaItems(tab)} />
          </div>
        {/if}
      </li>
    {:else}
      <li
        class="px-2 py-4 text-center role-body text-[var(--muted-foreground)]"
        data-testid={tabs.length > 0 ? 'open-books-search-empty' : 'open-books-empty'}
      >
        {tabs.length > 0 ? t('app.project.area.tabsNotFound') : t('app.project.area.noOpenBooks')}
      </li>
    {/each}
  </ul>
</SidePanel>
