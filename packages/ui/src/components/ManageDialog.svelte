<script lang="ts" generics="T">
  import type { Snippet } from 'svelte';
  import { t } from '@context/i18n';
  import Icon, { type IconName } from './Icon.svelte';
  import Button from './Button.svelte';
  import Dialog from './Dialog.svelte';
  import SearchField from './SearchField.svelte';
  import Spinner from './Spinner.svelte';
  import ActionMenu, { type MenuAction, type MenuColor, type MenuIcon } from './ActionMenu.svelte';
  import Badge from './Badge.svelte';
  import { entityStatusVariant, type EntityStatus } from '../entity-status';
  import { accentFill, ACCENT_COLOR_SWATCHES, type AccentColor } from '../accent';

  interface Props {
    open?: boolean;
    required?: boolean;
    onClose?: () => void;
    testId: string;
    title: string;
    dialogLabel: string;
    matches?: (item: T, query: string) => boolean;
    searchPlaceholder: string;
    notFoundText: string;
    loadingText?: string;
    onAdd?: () => void;
    addTitle?: string;
    addBusy?: boolean;
    addDisabled?: boolean;
    items: T[];
    key: (item: T) => string;
    label: (item: T) => string;
    meta?: (item: T) => string;
    description?: (item: T) => string | undefined;
    status?: (item: T) => EntityStatus;
    statusLabel?: (item: T, status: EntityStatus) => string;
    statusAside?: Snippet<[T]>;
    disabled?: (item: T) => boolean;
    active?: (item: T) => boolean;
    color?: (item: T) => AccentColor | undefined;
    progress?: (item: T) => number | null;
    icon?: (item: T) => IconName | undefined;
    cardStyle?: (item: T) => string;
    actions?: (item: T) => MenuAction[];
    actionsLabel?: string;
    colors?: (item: T) => MenuColor[];
    colorsLabel?: string;
    onColorSelect?: (item: T, color: string) => void;
    onColorReset?: (item: T) => void;
    colorResetLabel?: string;
    icons?: (item: T) => MenuIcon[];
    iconsLabel?: string;
    onIconSelect?: (item: T, icon: string) => void;
    onIconReset?: (item: T) => void;
    iconResetLabel?: string;
    onAction?: (item: T, action: string) => void;
    onSelect: (item: T) => void;
    onDetails: (item: T) => void;
    propertiesTitle: string;
    detailsId?: string | null;
    backLabel: string;
    details?: Snippet<[T]>;
    beforeSearch?: Snippet;
    afterSearch?: Snippet;
    footer?: Snippet;
    listTestId?: string;
    itemTestId?: string;
    openTestId?: string;
    nameTestId?: string;
    propertiesTestId?: string;
    backTestId?: string;
    cardTestId?: string;
    cardNameTestId?: string;
    cardDescriptionTestId?: string;
    statusTestId?: string;
    detailsTestId?: string;
    progressTestId?: string;
    addTestId?: string;
    closeTestId?: string;
    searchCounterTestId?: string;
  }

  let {
    open = $bindable(false),
    required = false,
    onClose,
    testId,
    title,
    dialogLabel,
    matches,
    searchPlaceholder,
    notFoundText,
    loadingText = '',
    onAdd,
    addTitle,
    addBusy = false,
    addDisabled = false,
    items,
    key,
    label,
    meta,
    description,
    status,
    statusLabel,
    statusAside,
    disabled,
    active,
    color,
    progress,
    icon,
    cardStyle,
    actions,
    actionsLabel,
    colors,
    colorsLabel,
    onColorSelect,
    onColorReset,
    colorResetLabel,
    icons,
    iconsLabel,
    onIconSelect,
    onIconReset,
    iconResetLabel,
    onAction,
    onSelect,
    onDetails,
    propertiesTitle,
    detailsId = $bindable(null),
    backLabel,
    details: detailsContent,
    beforeSearch,
    afterSearch,
    footer,
    listTestId,
    itemTestId,
    openTestId,
    nameTestId,
    propertiesTestId,
    backTestId,
    cardTestId,
    cardNameTestId,
    cardDescriptionTestId,
    statusTestId,
    detailsTestId,
    progressTestId,
    addTestId,
    closeTestId,
    searchCounterTestId,
  }: Props = $props();

  let query = $state('');

  const visible = $derived.by(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) {
      return items;
    }
    return items.filter((item) =>
      matches ? matches(item, needle) : label(item).toLowerCase().includes(needle),
    );
  });

  const selected = $derived(
    detailsId === null ? null : (items.find((item) => key(item) === detailsId) ?? null),
  );

  $effect(() => {
    if (open) {
      return;
    }
    query = '';
    detailsId = null;
  });

  function defaultStatusLabel(_item: T, status: EntityStatus): string {
    return t(`app.entity.status.${status}`);
  }

  let searchField = $state<HTMLInputElement | undefined>(undefined);

  function onSearchKeydown(event: KeyboardEvent) {
    if (event.key !== 'Escape') {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    searchField?.blur();
  }

  function backToList() {
    detailsId = null;
  }

  function closeDialog() {
    open = false;
    onClose?.();
  }
</script>


<Dialog
  bind:open
  testId={testId}
  title={dialogLabel}
  modal={!required}
  contained={required}
  showClose={false}
  class="max-h-[85dvh] w-[min(34rem,calc(100%_-_1.5rem))] gap-3 overflow-hidden p-0 tablet:p-0"
  onOpenChange={(next) => !next && onClose?.()}
>
  {#snippet header()}
    {#if selected}
      
      <div class="flex flex-none items-center gap-2 border-b border-base-content/10 px-4 pt-4 pb-3">
        <Button
          variant="secondary"
          size="sm"
          class="min-h-8"
          title={backLabel}
          ariaLabel={backLabel}
          testId={backTestId}
          onclick={backToList}
        >
          <Icon name="chevron-left" />
          {backLabel}
        </Button>
        <div class="grow"></div>
        {#if !required}
          <Button
            variant="ghost"
            size="icon"
            title={t('app.sidePanel.close')}
            ariaLabel={t('app.sidePanel.close')}
            testId={closeTestId}
            onclick={closeDialog}
          >
            <Icon name="close" />
          </Button>
        {/if}
      </div>
    {:else}
      <div class="flex flex-none items-center gap-2 border-b border-base-content/10 px-4 pt-4 pb-3">
        <span class="role-title">{title}</span>
        <span class="role-caption text-base-content/70">{items.length}</span>
        <div class="grow"></div>
        
        {#if onAdd}
          <Button
            variant="ghost"
            size="icon"
            title={addTitle}
            ariaLabel={addTitle}
            testId={addTestId}
            disabled={addBusy || addDisabled}
            onclick={onAdd}
          >
            {#if addBusy}
              <Spinner class="h-4 w-4" />
            {:else}
              <Icon name="plus" />
            {/if}
          </Button>
        {/if}
        {#if !required}
          <Button
            variant="ghost"
            size="icon"
            title={t('app.sidePanel.close')}
            ariaLabel={t('app.sidePanel.close')}
            testId={closeTestId}
            onclick={closeDialog}
          >
            <Icon name="close" />
          </Button>
        {/if}
      </div>
    {/if}
  {/snippet}

  {#if selected}
    
    <div class="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <button
        type="button"
        class="flex min-w-0 flex-none items-start gap-2 bg-[var(--row-fill-selected,var(--color-base-200))] px-4 py-3 text-left text-[var(--row-ink-selected,inherit)] transition-colors [font-family:inherit] {disabled?.(selected)
          ? 'cursor-not-allowed opacity-60'
          : 'cursor-pointer hover:bg-[var(--row-fill-hover,var(--color-base-300))] hover:text-[var(--row-ink-hover,var(--color-base-content))]'}"
        style={cardStyle?.(selected) ?? ''}
        title={label(selected)}
        aria-label={label(selected)}
        data-testid={cardTestId}
        disabled={disabled?.(selected) ?? false}
        onclick={() => onSelect(selected)}
      >
        <span class="flex min-w-0 flex-1 flex-col gap-2">
          <span class="flex min-w-0 items-center gap-2">
            {#if icon?.(selected)}
              {@const selectedIcon = icon(selected)}
              {#if selectedIcon}
                <Icon name={selectedIcon} class="h-5 w-5 shrink-0" />
              {/if}
            {/if}
            <span class="min-w-0 flex-1 truncate role-heading" data-testid={cardNameTestId}>
              {label(selected)}
            </span>
          </span>
          {#if description?.(selected)}
            <span
              class="block whitespace-pre-wrap break-words role-caption opacity-85"
              data-testid={cardDescriptionTestId}
            >
              {description(selected)}
            </span>
          {/if}
        </span>
      </button>

      {#if status || actions}
        
        <div
          class="flex flex-none items-center gap-2 px-4 py-2"
          data-testid={statusTestId}
        >
          {#if status}
            {@const current = status(selected)}
            <span class="flex min-w-0 items-center gap-1.5" data-testid="card-status">
              <Badge variant={entityStatusVariant(current)} testId="card-status-label">
                {(statusLabel ?? defaultStatusLabel)(selected, current)}
              </Badge>
              {#if statusAside}
                {@render statusAside(selected)}
              {/if}
            </span>
          {/if}
          {#if actions}
            <span class="ml-auto flex shrink-0">
              <ActionMenu
                ariaLabel={actionsLabel ?? t('app.list.actions')}
                title={actionsLabel ?? t('app.list.actionsTitle')}
                items={actions(selected)}
                icons={icons?.(selected) ?? []}
                oniconselect={(value) => onIconSelect?.(selected, value)}
                oniconreset={onIconReset ? () => onIconReset(selected) : undefined}
                iconResetLabel={iconResetLabel}
                {iconsLabel}
                colors={colors?.(selected) ?? []}
                oncolorselect={(value) => onColorSelect?.(selected, value)}
                oncolorreset={onColorReset ? () => onColorReset(selected) : undefined}
                colorResetLabel={colorResetLabel}
                {colorsLabel}
                onselect={(action) => onAction?.(selected, action)}
              />
            </span>
          {/if}
        </div>
      {/if}

      {#if detailsContent}
        
        <div class="mt-auto flex min-w-0 flex-none flex-col" data-testid={detailsTestId}>
          {@render detailsContent(selected)}
        </div>
      {/if}
    </div>
  {:else}
    {#if beforeSearch}
      <div class="flex-none px-4">{@render beforeSearch()}</div>
    {/if}

    <div class="flex-none px-4">
      <SearchField
        bind:value={query}
        placeholder={searchPlaceholder}
        ariaLabel={searchPlaceholder}
        shown={visible.length}
        total={items.length}
        counterTestId={searchCounterTestId}
        clearable
        bind:element={searchField}
        onkeydown={onSearchKeydown}
      />
    </div>

    {#if afterSearch}
      <div class="flex-none px-4">{@render afterSearch()}</div>
    {/if}

    <ul
      class="m-0 flex min-h-0 flex-1 list-none flex-col gap-0.5 overflow-y-auto px-4 pb-4"
      data-testid={listTestId}
    >
      {#each visible as item (key(item))}
        {@const isActive = active?.(item) ?? false}
        {@const isDisabled = disabled?.(item) ?? false}
        {@const itemColor = color?.(item)}
        {@const itemIcon = icon?.(item)}
        {@const itemProgress = progress?.(item) ?? null}
        
        <li
          class="relative flex items-stretch gap-1 {isActive
            ? 'text-base-content [--meta-ink:var(--color-base-content)] [--meta-strong-ink:var(--color-base-content)]'
            : ''}"
          data-testid={itemTestId}
          data-active={isActive ? 'true' : undefined}
          data-progress={itemProgress === null ? undefined : 'true'}
        >
          {#if itemProgress !== null}
            
            <span
              class="pointer-events-none absolute inset-y-0 left-0 rounded-field transition-[width] duration-200"
              style="width: {Math.max(0, Math.min(100, itemProgress))}%; background: {itemColor
                ? accentFill(itemColor, { strength: 'soft' })
                : 'var(--color-base-300)'}"
              data-testid={progressTestId}
              aria-hidden="true"
            ></span>
          {/if}
          
          <button
            type="button"
            class="relative flex min-w-0 flex-1 items-center gap-2 rounded-field px-2 py-1.5 text-left transition-colors [font-family:inherit] {isActive
              ? 'bg-primary/15'
              : 'bg-transparent'} {isDisabled
              ? 'cursor-not-allowed opacity-60'
              : isActive
                ? 'cursor-pointer'
                : 'cursor-pointer hover:bg-base-content/10'}"
            aria-pressed={isActive}
            title={label(item)}
            data-testid={openTestId}
            disabled={isDisabled}
            onclick={() => onSelect(item)}
          >
            <span class="flex min-w-0 flex-1 flex-col">
              <span class="flex min-w-0 items-center gap-1.5">
                {#if itemIcon}
                  
                  <Icon
                    name={itemIcon}
                    class="h-3.5 w-3.5 shrink-0"
                    style={itemColor ? `color: ${ACCENT_COLOR_SWATCHES[itemColor]}` : undefined}
                  />
                {/if}
                <span class="min-w-0 truncate role-body" data-testid={nameTestId}>{label(item)}</span>
              </span>
              <span class="min-w-0 truncate role-caption text-[var(--meta-ink,var(--color-base-content))]">
                {meta?.(item) ?? ''}
              </span>
            </span>
          </button>
          
          <Button
            variant="ghost"
            size="icon"
            title={propertiesTitle}
            ariaLabel={propertiesTitle}
            testId={propertiesTestId}
            class="shrink-0 text-[var(--meta-strong-ink,var(--color-base-content))] {isActive
              ? 'bg-primary/15'
              : 'bg-transparent hover:bg-base-content/10'}"
            onclick={() => onDetails(item)}
          >
            <Icon name="info" />
          </Button>
        </li>
      {:else}
        <li class="px-2 py-3 text-center role-caption text-base-content/70">
          {loadingText || notFoundText}
        </li>
      {/each}
    </ul>

    {#if footer}
      <div class="flex-none px-4 pb-4">{@render footer()}</div>
    {/if}
  {/if}
</Dialog>
