<script lang="ts" generics="T">
  import type { Snippet } from 'svelte';
  import ListRow from './ListRow.svelte';
  import MetaList, { type MetaItem } from './MetaList.svelte';
  import ActionMenu, {
    type MenuAction,
    type MenuColor,
    type MenuIcon,
    type MenuMark,
  } from './ActionMenu.svelte';
  import { t } from '@context/i18n';
  import { cn } from '../utils';

  interface Props {
    items: T[];
    key: (item: T) => string;
    titleContent: Snippet<[T]>;
    metaItems?: (item: T) => MetaItem[];
    metaDirection?: 'row' | 'column';
    metaTestId?: string;
    trailing?: Snippet<[T]>;
    actions?: (item: T) => MenuAction[];
    actionsLabel?: string;
    onAction?: (item: T, action: string) => void;
    colors?: (item: T) => MenuColor[] | undefined;
    colorsLabel?: string;
    onColorSelect?: (item: T, color: string) => void;
    icons?: (item: T) => MenuIcon[] | undefined;
    iconsLabel?: string;
    onIconSelect?: (item: T, icon: string) => void;
    onSelect?: (item: T) => void;
    selected?: (item: T) => boolean;
    disabled?: (item: T) => boolean;
    expanded?: (item: T) => boolean;
    isEditing?: (item: T) => boolean;
    editContent?: Snippet<[T]>;
    body?: Snippet<[T]>;
    rowStyle?: (item: T) => string | undefined;
    actionMark?: (item: T) => MenuMark | undefined;
    container?: 'ul' | 'div';
    itemTestId?: string;
    buttonTestId?: string;
    notFound?: boolean;
    notFoundText?: string;
    notFoundTestId?: string;
    class?: string;
  }

  let {
    items,
    key,
    titleContent: title,
    metaItems,
    metaDirection = 'row',
    metaTestId,
    trailing: trailingContent,
    actions: actionsFor,
    actionsLabel,
    onAction,
    colors,
    colorsLabel,
    onColorSelect,
    icons,
    iconsLabel,
    onIconSelect,
    onSelect,
    selected,
    disabled,
    expanded,
    isEditing,
    editContent,
    body,
    rowStyle,
    actionMark,
    container = 'ul',
    itemTestId,
    buttonTestId,
    notFound = false,
    notFoundText,
    notFoundTestId,
    class: className = '',
  }: Props = $props();
</script>

{#snippet listRow(item: T)}
  <ListRow
    selected={selected?.(item) ?? false}
    disabled={disabled?.(item) ?? false}
    expanded={expanded?.(item)}
    buttonTestId={buttonTestId}
    style={rowStyle?.(item)}
    onclick={onSelect ? () => onSelect(item) : undefined}
  >    {#snippet titleContent()}
      {@render title(item)}
    {/snippet}

    {#snippet meta()}
      {#if metaItems}
        <span
          class={metaDirection === 'column'
            ? 'flex flex-col items-start'
            : 'flex flex-wrap items-center gap-x-3 gap-y-1'}
          data-testid={metaTestId}
        >
          <MetaList items={metaItems(item)} direction={metaDirection} />
        </span>
      {/if}
    {/snippet}

    {#snippet trailing()}
      {#if trailingContent}
        {@render trailingContent(item)}
      {/if}
    {/snippet}

    {#snippet actions()}
      {#if actionsFor}
        <ActionMenu
          ariaLabel={actionsLabel ?? t('app.list.actions')}
          title={t('app.list.actions')}
          mark={actionMark?.(item)}
          items={actionsFor(item)}
          colors={colors?.(item) ?? []}
          {colorsLabel}
          oncolorselect={(color) => onColorSelect?.(item, color)}
          icons={icons?.(item) ?? []}
          {iconsLabel}
          oniconselect={(icon) => onIconSelect?.(item, icon)}
          onselect={(action) => onAction?.(item, action)}
        />
      {/if}
    {/snippet}
  </ListRow>
{/snippet}

{#if notFound}
  <p class="text-base-content/70" data-testid={notFoundTestId}>
    {notFoundText ?? t('app.list.notFound')}
  </p>
{:else if container === 'div'}
  <div
    class={cn(
      'card flex flex-col overflow-hidden rounded-box border border-base-content/10 bg-base-100',
      className,
    )}
  >
    {#each items as item (key(item))}
      <section class="flex flex-col" data-testid={itemTestId}>
        {@render listRow(item)}
        {#if body}
          {@render body(item)}
        {/if}
      </section>
    {/each}
  </div>
{:else}
  <ul
    class={cn(
      'card flex min-w-0 list-none flex-col divide-y divide-base-content/10 overflow-hidden rounded-box border border-base-content/10 bg-base-100 p-0',
      className,
    )}
  >
    {#each items as item (key(item))}
      <li data-testid={itemTestId}>
        {#if isEditing?.(item) && editContent}
          {@render editContent(item)}
        {:else}
          {@render listRow(item)}
        {/if}
      </li>
    {/each}
  </ul>
{/if}
