<script lang="ts">
  import { t } from '@context/i18n';
  import IconButton from './IconButton.svelte';
  import Input from './Input.svelte';
  import { cn } from '../utils';

  interface Props {
    query?: string;
    searchPlaceholder?: string;
    createPlaceholder?: string;
    createTitle?: string;
    createAriaLabel?: string;
    onCreate?: (name: string) => void;
    onSearch?: (value: string) => void;
    class?: string;
  }

  let {
    query = $bindable(''),
    searchPlaceholder = '',
    createPlaceholder = '',
    createTitle,
    createAriaLabel,
    onCreate,
    onSearch,
    class: className = '',
  }: Props = $props();

  let newName = $state('');

  function create() {
    const name = newName.trim();
    if (!name) {
      return;
    }
    onCreate?.(name);
    newName = '';
  }
</script>

<div class={cn('@container flex flex-col gap-3', className)}>
  {#if createPlaceholder}
    <div class="flex flex-col gap-3 @min-field:flex-row @min-field:items-center">
      <Input
        bind:value={newName}
        placeholder={createPlaceholder}
        class="min-w-0 @min-field:flex-1"
        onkeydown={(event) => {
          if (event.key === 'Enter') {
            create();
          }
        }}
      />
      <IconButton
        action="add"
        title={createTitle ?? t('app.searchCreate.add')}
        ariaLabel={createAriaLabel ?? createTitle ?? t('app.searchCreate.add')}
        disabled={!newName.trim()}
        onclick={create}
        class="@min-field:flex-none"
      />
    </div>
  {/if}

  {#if searchPlaceholder}
    <Input
      bind:value={query}
      placeholder={searchPlaceholder}
      ariaLabel={searchPlaceholder}
      icon="search"
      oninput={onSearch ? (event) => onSearch(event.currentTarget.value) : undefined}
    />
  {/if}
</div>
