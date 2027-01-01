<script lang="ts">
  import { untrack } from 'svelte';
  import { t } from '@context/i18n';
  import { Button, Icon, Input, SidePanel, Skeleton } from '@context/ui';
  import type { BookChoice } from '../library/library';
  import { searchBookChoices } from '../library/library';
  import { pushDismissLayer } from '../hotkeys/dismiss-layer';

  interface Props {
    open: boolean;
    openPaths: Record<string, number>;
    tabCount: number;
    openTabsLimit: number;
    onAdd: (book: { path: string; title: string; format: string }) => void;
    onOpenLibrary: () => void;
    onAddFile: () => void;
    onClose: () => void;
  }

  let {
    open,
    openPaths,
    tabCount,
    openTabsLimit,
    onAdd,
    onOpenLibrary,
    onAddFile,
    onClose,
  }: Props = $props();

  const SEARCH_DELAY_MS = 250;

  const RESULT_LIMIT = 8;

  let query = $state('');

  let choices: BookChoice[] = $state([]);

  let total = $state(0);

  let loading = $state(false);

  let error = $state('');

  let token = 0;

  let timer: ReturnType<typeof setTimeout> | null = null;

  const blocked = $derived(tabCount >= openTabsLimit);

  const blockedTitle = $derived(
    tabCount > openTabsLimit
      ? t('app.project.area.limitExceeded')
      : t('app.project.area.limitReached'),
  );

  async function load(): Promise<void> {
    const current = ++token;
    loading = true;
    error = '';
    try {
      const result = await searchBookChoices({ query, limit: RESULT_LIMIT });
      if (current !== token) {
        return;
      }
      choices = result.choices;
      total = result.total;
    } catch (cause) {
      if (current !== token) {
        return;
      }
      error = String(cause);
    } finally {
      if (current === token) {
        loading = false;
      }
    }
  }

  function schedule(): void {
    if (timer) {
      clearTimeout(timer);
    }
    timer = setTimeout(() => {
      timer = null;
      void load();
    }, SEARCH_DELAY_MS);
  }

  function close(): void {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    query = '';
    onClose();
  }

  $effect(() => {
    if (!open) {
      return;
    }
    untrack(() => {
      token += 1;
      void load();
    });
  });

  $effect(() => {
    if (!open) {
      return;
    }
    return pushDismissLayer(() => {
      close();
    });
  });

  function add(choice: BookChoice): void {
    if (blocked) {
      return;
    }
    onAdd({
      path: choice.key,
      title: choice.title || choice.name,
      format: choice.format ?? '',
    });
  }

  const recentQueries = $derived.by(() => {
    const counts = new Map<string, number>();
    for (const choice of choices) {
      const word = choice.authors?.trim() || choice.title.trim().split(/\s+/)[0] || '';
      if (word && word.length > 2) {
        counts.set(word, (counts.get(word) ?? 0) + 1);
      }
    }
    return [...counts.entries()]
      .sort((left, right) => right[1] - left[1])
      .slice(0, 3)
      .map(([word]) => word);
  });

  function subtitle(choice: BookChoice): string {
    return choice.authors?.trim() || choice.name;
  }
</script>

<SidePanel
  title={t('app.project.area.addBook')}
  testId="add-book-panel"
  side="left"
  overlay
  showSearch={false}
  class="w-[var(--notes-panel-width)]"
  onClose={close}
>
  
  <div class="flex flex-col gap-2 p-2">
    <Input
      bind:value={query}
      placeholder={t('app.project.area.addPanel.search')}
      ariaLabel={t('app.project.area.addPanel.search')}
      icon="search"
      clearable
      oninput={schedule}
    />
    {#if blocked}
      <p class="m-0 px-1 role-caption text-warning" data-testid="add-book-limit">
        {blockedTitle}
      </p>
    {/if}
    
    {#if query.trim() === '' && recentQueries.length > 0}
      <div class="flex flex-wrap items-center gap-1 px-1" data-testid="add-book-suggestions">
        {#each recentQueries as suggestion (suggestion)}
          <button
            type="button"
            class="btn btn-ghost btn-xs rounded-full px-2 role-caption hover:bg-base-content/10"
            data-testid="add-book-suggestion"
            onclick={() => {
              query = suggestion;
              schedule();
            }}>{suggestion}</button
          >
        {/each}
      </div>
    {/if}
  </div>

  <div class="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2">
    {#if error}
      <p class="m-0 px-1 role-body text-error" data-testid="add-book-error">
        {t('app.project.area.addPanel.loadError')}
      </p>
    {:else if loading && choices.length === 0}
      <div class="px-1" data-testid="add-book-loading">
        <Skeleton rows={4} rowClass="h-10" />
      </div>
    {:else if choices.length === 0}
      <p class="m-0 px-1 role-body text-base-content/70" data-testid="add-book-empty">
        {total === 0 && !query.trim()
          ? t('app.project.area.addPanel.noLibrary')
          : t('app.project.area.addPanel.empty')}
      </p>
    {:else}
      <ul class="m-0 flex list-none flex-col gap-1 p-0" data-testid="add-book-list">
        {#each choices as choice (choice.key)}
          {@const openNumber = openPaths[choice.key]}
          <li
            class="flex items-center gap-2 rounded-field bg-base-100 px-2.5 py-2"
            data-testid="add-book-item"
            data-open={openNumber ? 'true' : undefined}
          >
            <span class="flex min-w-0 flex-1 flex-col">
              <span class="min-w-0 truncate role-body" data-testid="add-book-title">
                {choice.title}
              </span>
              <span class="flex min-w-0 items-center gap-1.5 role-caption text-base-content/70">
                <span class="min-w-0 truncate">{subtitle(choice)}</span>
                {#if choice.format}
                  <span class="shrink-0 uppercase tracking-wide">{choice.format}</span>
                {/if}
                {#if openNumber}
                  <span
                    class="shrink-0 rounded-full bg-base-300 px-1.5 tabular-nums"
                    title={t('app.project.area.addPanel.alreadyOpen', { number: openNumber })}
                    data-testid="add-book-open-number"
                  >
                    №{openNumber}
                  </span>
                {/if}
              </span>
            </span>
            {#if !blocked}
              <Button
                variant="primary"
                size="sm"
                title={t('app.project.area.addPanel.addAsTab')}
                ariaLabel={t('app.project.area.addPanel.addAsTab')}
                testId="add-book-add"
                onclick={() => add(choice)}
              >
                {t('app.project.area.addPanel.addAsTab')}
              </Button>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  </div>

  
  <div
    class="flex flex-none flex-col gap-1.5 p-2"
    data-testid="add-book-deep"
  >
    <Button variant="secondary" class="w-full justify-start" onclick={onOpenLibrary}>
      <Icon name="library" />
      {t('app.project.area.addPanel.openLibrary')}
    </Button>
    <p class="m-0 px-1 role-caption text-base-content/70">
      {t('app.project.area.addPanel.openLibraryHint')}
    </p>
    <Button variant="ghost" size="sm" class="justify-start" onclick={onAddFile}>
      <Icon name="folder" />
      {t('app.project.area.addFile')}
    </Button>
  </div>
</SidePanel>
