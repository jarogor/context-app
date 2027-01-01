<script lang="ts">
  import { t } from '@context/i18n';
  import { onMount } from 'svelte';
  import { Button, Icon, SearchField } from '@context/ui';
  import type { SearchOptions, SearchScope, SearchState } from './search-state';
  import { DEFAULT_SEARCH_OPTIONS } from './search-state';


  interface Props {
    query?: string;
    state: SearchState;
    options?: SearchOptions;
    scope?: SearchScope;
    busy?: boolean;
    error?: string | null;
    onQuery?: (value: string) => void;
    onStep?: (delta: 1 | -1) => void;
    onOptions?: (options: SearchOptions) => void;
    onScope?: (scope: SearchScope) => void;
  }

  let {
    query = '',
    state: search,
    options = DEFAULT_SEARCH_OPTIONS,
    scope = 'book',
    busy = false,
    error = null,
    onQuery,
    onStep,
    onOptions,
    onScope,
  }: Props = $props();

  const canStep = $derived(search.total > 0);

  const counter = $derived(
    search.total === 0
      ? ''
      : search.index !== null
        ? t('app.reader.search.counter', { index: search.index + 1, total: search.total })
        : t('app.reader.search.found', { total: search.total }),
  );

  const hint = $derived(
    error
      ? error
      : busy
        ? t('app.reader.search.searching')
        : search.total === 0 && query.trim()
          ? t('app.reader.search.notFound')
          : search.truncated
            ? t('app.reader.search.truncated', { total: search.total })
            : '',
  );

  let searchField = $state<HTMLInputElement | undefined>();

  onMount(() => {
    searchField?.focus();
  });

  function toggleOption(name: keyof SearchOptions): void {
    onOptions?.({ ...options, [name]: !options[name] });
  }
</script>

<div
  class="flex flex-col gap-2 p-2"
  data-testid="reader-search"
  role="search"
  aria-label={t('app.search.title')}
>
  <div class="flex items-center gap-0">
    <div class="min-w-0 flex-1">
      <SearchField
        value={query}
        placeholder={t('app.reader.search.placeholder')}
        ariaLabel={t('app.reader.search.placeholder')}
        clearable
        bind:element={searchField}
        oninput={(event) => onQuery?.(event.currentTarget.value)}
        onkeydown={(event) => {
          if (event.key === 'Enter') {
            onStep?.(event.shiftKey ? -1 : 1);
          }
        }}
      />
    </div>
    <Button
      variant="ghost"
      size="icon"
      title={t('app.reader.search.prev')}
      ariaLabel={t('app.reader.search.prev')}
      class="size-8"
      disabled={!canStep}
      testId="reader-search-prev"
      onclick={() => onStep?.(-1)}
    >
      <Icon name="chevron-up" />
    </Button>
    <Button
      variant="ghost"
      size="icon"
      title={t('app.reader.search.next')}
      ariaLabel={t('app.reader.search.next')}
      class="size-8"
      disabled={!canStep}
      testId="reader-search-next"
      onclick={() => onStep?.(1)}
    >
      <Icon name="chevron-down" />
    </Button>
  </div>

  
  <div class="flex flex-wrap items-center gap-0">
    <Button
      variant={scope === 'book' ? 'selected' : 'ghost'}
      size="sm"
      ariaPressed={scope === 'book'}
      testId="reader-search-scope-book"
      onclick={() => onScope?.('book')}
    >
      {t('app.search.scope.book')}
    </Button>
    <Button
      variant={scope === 'all' ? 'selected' : 'ghost'}
      size="sm"
      ariaPressed={scope === 'all'}
      testId="reader-search-scope-all"
      onclick={() => onScope?.('all')}
    >
      {t('app.search.scope.all')}
    </Button>
    <span class="ml-auto flex items-center gap-0">
      <Button
        variant={options.caseSensitive ? 'selected' : 'ghost'}
        size="icon"
        class="size-8"
        title={t('app.search.caseSensitive')}
        ariaLabel={t('app.search.caseSensitive')}
        ariaPressed={options.caseSensitive}
        testId="reader-search-case"
        onclick={() => toggleOption('caseSensitive')}
      >
        <Icon name="case-sensitive" />
      </Button>
      <Button
        variant={options.wholeWord ? 'selected' : 'ghost'}
        size="icon"
        class="size-8"
        title={t('app.search.wholeWord')}
        ariaLabel={t('app.search.wholeWord')}
        ariaPressed={options.wholeWord}
        testId="reader-search-whole-word"
        onclick={() => toggleOption('wholeWord')}
      >
        <Icon name="whole-word" />
      </Button>
    </span>
  </div>

  {#if counter || hint}
    <div class="flex items-center gap-2 px-1 text-xs text-base-content/70">
      {#if counter}
        <span
          class="shrink-0 whitespace-nowrap [font-variant-numeric:tabular-nums]"
          data-testid="reader-search-counter"
          >{counter}</span
        >
      {/if}
      {#if hint}
        <span class="min-w-0" data-testid="reader-search-hint">{hint}</span>
      {/if}
    </div>
  {/if}
</div>
