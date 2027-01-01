<script lang="ts">
  import type { Snippet } from 'svelte';
  import { t } from '@context/i18n';
  import { Button, Icon, Input } from '@context/ui';
  import { hotkeyHint } from '../hotkeys/registry';


  interface Props {
    pages?: boolean;
    page?: number | null;
    pageCount?: number | null;
    progress?: number;
    zoom?: number;
    minZoom?: number;
    maxZoom?: number;
    showZoom?: boolean;
    paneCount?: number;
    lead?: Snippet;
    readerTheme?: 'light' | 'dark';
    onToggleTheme?: () => void;
    onStepPage?: (delta: number) => void;
    onGoToPage?: (page: number) => void;
    onStepZoom?: (direction: 1 | -1) => void;
  }

  let {
    pages = false,
    page = null,
    pageCount = null,
    progress = 0,
    zoom = 100,
    minZoom = 60,
    maxZoom = 220,
    showZoom = true,
    paneCount = 1,
    lead,
    readerTheme = 'light',
    onToggleTheme,
    onStepPage,
    onGoToPage,
    onStepZoom,
  }: Props = $props();

  let pageDraft = $state<string | null>(null);

  const pageValue = $derived(pageDraft ?? (page === null ? '' : String(page)));

  let pageInput: HTMLInputElement | undefined = $state();

  $effect(() => {
    const field = pageInput;
    if (!field) {
      return;
    }
    const onFocus = () => field.select();
    const onMouseDown = (event: MouseEvent) => {
      if (event.button !== 0 || document.activeElement === field) {
        return;
      }
      event.preventDefault();
      field.focus();
      field.select();
    };
    field.addEventListener('focus', onFocus);
    field.addEventListener('mousedown', onMouseDown);
    return () => {
      field.removeEventListener('focus', onFocus);
      field.removeEventListener('mousedown', onMouseDown);
    };
  });

  const pageInputWidth = $derived(
    `calc(${Math.max(2, String(pageCount ?? 0).length, String(page ?? 0).length)}ch + 0.75rem)`,
  );

  function commitPage() {
    const draft = pageDraft?.trim();
    if (draft !== undefined && draft !== '') {
      const value = Number(draft);
      if (Number.isInteger(value) && value >= 1) {
        onGoToPage?.(value);
      }
    }
    pageDraft = null;
  }

  const themeTitle = $derived(
    t('app.theme.title', {
      theme: readerTheme === 'dark' ? t('app.theme.dark') : t('app.theme.light'),
    }),
  );

  const themeLabel = $derived(
    readerTheme === 'dark' ? t('app.theme.reader.light') : t('app.theme.reader.dark'),
  );
</script>

<div
  class="flex h-[var(--book-bar-height)] flex-none flex-nowrap items-center gap-1 overflow-hidden border-t border-base-content/10 bg-base-100 px-1.5 text-sm [font-variant-numeric:tabular-nums] large-tablet:gap-1.5 large-tablet:px-2"
  data-testid="book-bar"
  role="toolbar"
  aria-label={t('app.bookBar.label')}
>
  
  {#if lead}
    <span class="flex shrink-0 items-center gap-0.5" data-testid="book-bar-lead">
      {@render lead()}
    </span>
  {/if}
  {#if paneCount > 1}
    
    <span
      class="ml-1.5 shrink-0 role-caption text-base-content/70"
      data-testid="book-bar-panes"
    >
      {t('app.bookBar.panes', { count: paneCount })}
    </span>
  {/if}
  <span class="mr-auto"></span>

  
  {#if pages && page !== null}
    <div
      class="flex shrink-0 items-center gap-0.5 rounded-field bg-base-100 p-0.5"
      data-testid="reader-pages"
    >
      <Button
        size="icon"
        variant="ghost"
        title={t('app.reader.prevPage')}
        ariaLabel={t('app.reader.prevPage')}
        class="size-8"
        disabled={page <= 1}
        onclick={() => onStepPage?.(-1)}
      >
        <Icon name="chevron-up" />
      </Button>
      
      <Input
        bind:element={pageInput}
        class="h-8 cursor-pointer bg-transparent px-1.5 py-0 text-right text-sm text-base-content transition-colors hover:bg-base-content/10 focus:cursor-text focus-visible:bg-base-300"
        ariaLabel={t('app.reader.currentPage')}
        value={pageValue}
        style="width: {pageInputWidth}"
        oninput={(event) => (pageDraft = event.currentTarget.value)}
        onkeydown={(event) => {
          if (event.key === 'Enter') {
            commitPage();
          }
          if (event.key === 'Escape') {
            event.preventDefault();
            pageDraft = null;
            pageInput?.blur();
          }
        }}
        onblur={commitPage}
      />
      <span
        class="inline-block shrink-0 whitespace-nowrap text-left text-sm text-base-content/70"
        data-testid="reader-page-count"
        >/ {pageCount ?? '?'}</span
      >
      <Button
        size="icon"
        variant="ghost"
        title={t('app.reader.nextPage')}
        ariaLabel={t('app.reader.nextPage')}
        class="size-8"
        disabled={pageCount !== null && page >= pageCount}
        onclick={() => onStepPage?.(1)}
      >
        <Icon name="chevron-down" />
      </Button>
    </div>
  {:else}
    
    <span
      class="inline-block shrink-0 text-right whitespace-nowrap text-sm text-base-content/70"
      data-testid="reader-progress"
      >{Math.round(progress)}%</span
    >
  {/if}

  {#if showZoom}
    <div
      class="flex shrink-0 items-center gap-0.5 rounded-field bg-base-100 p-0.5"
      data-testid="reader-zoom-group"
    >
      
      <Button
        size="icon"
        variant="ghost"
        title={hotkeyHint('reader.zoom.out', t('app.reader.zoomOut'))}
        ariaLabel={t('app.reader.zoomOut')}
        class="size-8"
        disabled={zoom <= minZoom}
        onclick={() => onStepZoom?.(-1)}>−</Button
      >
      <span class="min-w-9 px-1 text-center text-sm" data-testid="reader-zoom">{zoom}%</span>
      <Button
        size="icon"
        variant="ghost"
        title={hotkeyHint('reader.zoom.in', t('app.reader.zoomIn'))}
        ariaLabel={t('app.reader.zoomIn')}
        class="size-8"
        disabled={zoom >= maxZoom}
        onclick={() => onStepZoom?.(1)}>+</Button
      >
    </div>
  {/if}

  {#if onToggleTheme}
    <Button
      size="icon"
      variant="ghost"
      title={themeTitle}
      ariaLabel={themeLabel}
      testId="reader-theme-toggle"
      onclick={onToggleTheme}
    >
      <Icon name={readerTheme === 'dark' ? 'moon' : 'sun'} />
    </Button>
  {/if}</div>
