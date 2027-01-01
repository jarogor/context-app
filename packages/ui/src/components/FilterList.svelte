<script lang="ts" module>
  export interface FilterListItem {
    value: string;
    label: string;
    count?: number;
  }
</script>

<script lang="ts">
  import Checkbox from './Checkbox.svelte';
  import Input from './Input.svelte';

  interface Props {
    items: FilterListItem[];
    selected: string[];
    onToggle: (value: string) => void;
    searchPlaceholder: string;
    emptyText: string;
    testId?: string;
    visibleRows?: number;
  }

  let {
    items,
    selected,
    onToggle,
    searchPlaceholder,
    emptyText,
    testId,
    visibleRows = 5,
  }: Props = $props();

  let query = $state('');

  const visible = $derived.by(() => {
    const text = query.trim().toLowerCase();
    return text ? items.filter((item) => item.label.toLowerCase().includes(text)) : items;
  });

  const searchable = $derived(items.length > visibleRows);

  const listHeight = $derived(`calc(${visibleRows} * 2.25rem + 0.5rem)`);
</script>

<div class="flex flex-col gap-1" data-testid={testId}>
  {#if searchable}
    <Input
      bind:value={query}
      placeholder={searchPlaceholder}
      ariaLabel={searchPlaceholder}
      icon="search"
      clearable
    />
  {/if}
  <div class="flex flex-col overflow-y-auto rounded-field bg-base-200 p-1" style="max-height: {listHeight}">
    {#each visible as item (item.value)}
      <label
        class="flex cursor-pointer items-center gap-2 rounded-field px-2 py-1.5 hover:bg-hover"
      >
        <Checkbox checked={selected.includes(item.value)} onchange={() => onToggle(item.value)} />
        <span class="min-w-0 flex-1 truncate role-body">{item.label}</span>
        {#if item.count !== undefined}
          <span class="role-caption text-base-content/70">{item.count}</span>
        {/if}
      </label>
    {/each}
    {#if visible.length === 0}
      <p class="m-0 px-2 py-1.5 role-caption text-base-content/70">{emptyText}</p>
    {/if}
  </div>
</div>
