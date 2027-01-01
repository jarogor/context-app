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
  import PaneAddButtons from './PaneAddButtons.svelte';
  import { hotkeyHint } from '../hotkeys/registry';

  interface Props {
    tabs: ProjectTab[];
    activeTabId: string | null;
    openTabsLimit: number;
    onSelect: (id: string) => void;
    onClose: (id: string) => void;
    onDuplicate: (id: string) => void;
    onReorder: (id: string, toIndex: number) => void;
    onAddPane?: (id: string, direction: PaneDirection) => void;
    layout?: ProjectLayout;
    paneTabIds?: readonly string[];
    paneLimit?: number;
    onPreviewOrder?: (order: readonly string[] | null) => void;
    onEditAppearance: (id: string, patch: TabAppearancePatch) => void;
    onAddBook: () => void;
    onAddFile: () => void;
    onClosePanel?: () => void;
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

  const availability = $derived(openAvailability(tabs.length, openTabsLimit));

  const openBlocked = $derived(availability !== 'available');

  const overLimit = $derived(availability === 'over-limit');

  const openBlockedTitle = $derived(
    overLimit ? t('app.project.area.limitExceeded') : t('app.project.area.limitReached'),
  );

  function openButtonTitle(base: string): string {
    return openBlocked ? openBlockedTitle : base;
  }

  const paneLimitReached = $derived(paneTabIds.length >= paneLimit);

  const paneSplit = $derived(layout !== 'single');

  function canAddPane(tab: ProjectTab): boolean {
    return paneSplit && Boolean(onAddPane) && !paneTabIds.includes(tab.id);
  }

  let query = $state('');

  let editingTabId: string | null = $state(null);

  let editingField: 'name' | 'description' | null = $state(null);

  const editingValue = $derived.by(() => {
    const tab = tabs.find((item) => item.id === editingTabId);
    if (!tab || !editingField) {
      return '';
    }
    return editingField === 'name' ? (tab.name ?? '') : (tab.description ?? '');
  });

  const editingLabel = $derived(
    editingField === 'description'
      ? t('app.project.area.tab.descriptionLabel')
      : t('app.project.area.tab.nameLabel'),
  );

  $effect(() => {
    if (editingTabId === null) {
      return;
    }
    return pushDismissLayer(() => {
      cancelEditing();
    });
  });

  let listEl = $state<HTMLUListElement | undefined>();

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

  let draggingId = $state<string | null>(null);

  let dropRowId = $state<string | null>(null);

  let dragRows = $state<Array<{ id: string; top: number; bottom: number }>>([]);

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

  const visible = $derived.by(() => {
    const needle = query.trim().toLowerCase();
    return previewTabs.filter((tab) => matchesQuery(tab, needle));
  });

  $effect(() => {
    const order = draggingId === null ? null : previewTabs.map((tab) => tab.id);
    untrack(() => onPreviewOrder?.(order));
  });

  $effect(() => {
    const id = activeTabId;
    const shown = visible;
    const el = listEl;
    if (id === null || !el || shown.length === 0) {
      return;
    }
    untrack(() => {
      const active = Array.from(
        el.querySelectorAll<HTMLElement>('[data-testid="open-books-item"]'),
      ).find((item) => item.dataset.tabId === id);
      if (!active) {
        return;
      }
      const list = el.getBoundingClientRect();
      const row = active.getBoundingClientRect();
      if (row.top < list.top) {
        el.scrollTop += row.top - list.top;
      } else if (row.bottom > list.bottom) {
        el.scrollTop += row.bottom - list.bottom;
      }
    });
  });

  function tabNumber(id: string): number {
    return previewTabs.findIndex((tab) => tab.id === id) + 1;
  }

  function appearanceActions(tab: ProjectTab): MenuAction[] {
    const hasName = Boolean(tab.name?.trim());
    const hasDescription = Boolean(tab.description?.trim());
    return [
      {
        id: 'rename',
        label: hasName ? t('app.project.area.tab.editName') : t('app.project.area.tab.addName'),
      },
      {
        id: 'describe',
        label: hasDescription
          ? t('app.project.area.tab.editDescription')
          : t('app.project.area.tab.addDescription'),
      },
      { id: 'duplicate', label: t('app.project.area.tab.duplicate'), disabled: openBlocked },
      { id: 'external', label: t('app.project.area.tab.openExternal') },
      { id: 'copyPath', label: t('app.project.area.tab.copyPath') },
      { id: 'reset', label: t('app.project.area.tab.reset'), destructive: true },
      { id: 'close', label: t('app.project.area.tab.close'), destructive: true },
    ];
  }

  function colorOptions(current?: TabColor): MenuColor[] {
    return TAB_COLORS.map((color) => ({
      id: color,
      label: noteColorLabel(color),
      color: NOTE_COLOR_SWATCHES[color],
      selected: color === current,
    }));
  }

  function iconOptions(current?: IconName): MenuIcon[] {
    return TAB_ICON_NAMES.map((icon) => ({ id: icon, label: icon, selected: icon === current }));
  }

  function metaItems(tab: ProjectTab): MetaItem[] {
    const items: MetaItem[] = [];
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

  function itemFillClass(tab: ProjectTab): string {
    return tab.id === activeTabId
      ? 'bg-primary/15 text-base-content'
      : 'bg-transparent text-base-content/70 hover:bg-base-content/10';
  }

  function startDrag(event: PointerEvent, tab: ProjectTab) {
    if (event.button !== 0) {
      return;
    }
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

  function startEditing(tab: ProjectTab, field: 'name' | 'description') {
    editingTabId = tab.id;
    editingField = field;
  }

  function cancelEditing() {
    editingTabId = null;
    editingField = null;
  }

  function commitEditing(value: string) {
    if (editingTabId === null || editingField === null) {
      return;
    }
    onEditAppearance(editingTabId, { [editingField]: value || undefined });
    cancelEditing();
  }

  async function copyPath(path: string) {
    const value = path.trim();
    if (!value || typeof navigator === 'undefined' || !navigator.clipboard) {
      return;
    }
    try {
      await navigator.clipboard.writeText(value);
    } catch {
    }
  }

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
    <Badge variant={overLimit ? 'warning' : 'muted'}>{tabs.length} / {openTabsLimit}</Badge>
    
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
      
      <li
        class="relative flex shrink-0 cursor-grab flex-col overflow-hidden rounded-field px-3 py-2.5 transition-[background-color,color,box-shadow] {draggingId ===
        tab.id
          ? 'drag-draft'
          : itemFillClass(tab)}"
        data-testid="open-books-item"
        data-tab-id={tab.id}
        data-active={tab.id === activeTabId ? 'true' : 'false'}
        data-dragging={draggingId === tab.id ? 'true' : 'false'}
        onpointerdown={(event) => startDrag(event, tab)}
      >
        
        <button
          type="button"
          class="absolute inset-0 cursor-pointer [font-family:inherit] focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none focus-visible:ring-inset"
          aria-pressed={tab.id === activeTabId}
          aria-label={tabLabel(tab)}
          title={tabTooltip(tab)}
          onclick={(event) => {
            const byPointer = event.detail > 0;
            onSelect(tab.id);
            if (byPointer) {
              event.currentTarget.blur();
            }
          }}
        ></button>
        <div class="pointer-events-none relative z-[1] flex items-start gap-2">
          
          <span
            class="shrink-0 tabular-nums opacity-60 role-caption"
            data-testid="open-books-item-number"
            >{tabNumber(tab.id)}</span
          >
          
          <span class="flex min-w-0 flex-1 items-center gap-1.5 role-body">
            {#if tab.icon}
              <Icon name={tab.icon} class="h-3.5 w-3.5 flex-none" />
            {/if}
            <span class="min-w-0 flex-1 truncate" data-testid="open-books-item-book"
              >{tabBookTitle(tab)}</span
            >
          </span>
          <RowActions class="pointer-events-auto gap-1">
            
            {#if canAddPane(tab)}
              <PaneAddButtons
                {layout}
                limitReached={paneLimitReached}
                limit={paneLimit}
                onAdd={(direction) => onAddPane?.(tab.id, direction)}
              />
            {/if}
            <ActionMenu
              ariaLabel={t('app.project.area.tab.appearance')}
              title={overLimit ? t('app.project.area.limitExceeded') : t('app.project.area.tab.appearance')}
              class="h-7 w-7 {overLimit ? 'text-error' : ''}"
              mark={tabColorMark(tab.color, { active: tab.id === activeTabId })}
              items={appearanceActions(tab)}
              icons={iconOptions(tab.icon)}
              iconsLabel={t('app.project.area.tab.iconLabel')}
              oniconselect={(icon) => onEditAppearance(tab.id, { icon })}
              colors={colorOptions(tab.color)}
              colorsLabel={t('app.project.area.tab.colorLabel')}
              oncolorselect={(color) => onEditAppearance(tab.id, { color: color as TabColor })}
              colorResetLabel={t('app.project.area.tab.resetColor')}
              oncolorreset={() => onEditAppearance(tab.id, { color: undefined })}
              iconResetLabel={t('app.project.area.tab.resetIcon')}
              oniconreset={() => onEditAppearance(tab.id, { icon: undefined })}
              onselect={(action) => runAppearanceAction(tab, action)}
            />
          </RowActions>
        </div>

        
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
            class="pointer-events-none whitespace-pre-wrap break-words pb-1.5 role-caption text-base-content/70"
            data-testid="open-books-item-description"
          >
            {tab.description}
          </p>
        {/if}
        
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
          
          <div class="pointer-events-none pt-1 pb-0.5" data-testid="open-books-item-meta">
            <MetaList items={metaItems(tab)} />
          </div>
        {/if}
      </li>
    {:else}
      <li
        class="px-2 py-4 text-center role-body text-base-content/70"
        data-testid={tabs.length > 0 ? 'open-books-search-empty' : 'open-books-empty'}
      >
        {tabs.length > 0 ? t('app.project.area.tabsNotFound') : t('app.project.area.noOpenBooks')}
      </li>
    {/each}
  </ul>
</SidePanel>
