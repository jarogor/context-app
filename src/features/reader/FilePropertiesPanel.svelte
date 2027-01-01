<script lang="ts">
  import { t } from '@context/i18n';
  import { untrack } from 'svelte';
  import { Badge, Button, EmptyState, Icon, Input, SidePanel, Skeleton } from '@context/ui';
  import type { FileAnnotation, FileBookmark, FileChapter, FilePropertiesSnapshot, PropertiesTabId } from '../reader/file-properties';
  import { annotationHint, propertyTabs } from '../reader/file-properties';

  interface Props {
    snapshot: FilePropertiesSnapshot;
    tab: PropertiesTabId | null;
    currentPage: number | null;
    revealAnnotationId?: string | null;
    onGoToChapter?: (chapter: FileChapter) => void;
    onGoToBookmark?: (bookmark: FileBookmark) => void;
    onGoToPage?: (page: number) => void;
    onSelectTab?: (tab: PropertiesTabId) => void;
    onRequestThumbs?: (pages: number[], width: number) => void;
    onAnalyzeAnnotations?: () => void;
    onStopAnnotations?: () => void;
    onToggleAnnotation?: (annotation: FileAnnotation, shown: boolean) => void;
    onRegenerateThumbs?: () => void;
    onClose?: () => void;
  }

  let {
    snapshot,
    tab,
    currentPage,
    revealAnnotationId = null,
    onGoToChapter,
    onGoToBookmark,
    onGoToPage,
    onSelectTab,
    onRequestThumbs,
    onAnalyzeAnnotations,
    onStopAnnotations,
    onToggleAnnotation,
    onRegenerateThumbs,
    onClose,
  }: Props = $props();

  const tabs = $derived(propertyTabs(snapshot));

  const activeTab = $derived(tab && tabs.includes(tab) ? tab : (tabs[0] ?? null));

  const shownAnnotations = $derived(new Set(snapshot.shownAnnotations));

  const TAB_TITLES: Record<PropertiesTabId, string> = $derived({
    contents: t('app.properties.contents'),
    bookmarks: t('app.properties.bookmarks'),
    pages: t('app.properties.pages'),
    annotations: t('app.properties.annotations'),
  });

  let query = $state('');

  let pagesListEl: HTMLDivElement | undefined = $state();

  let windowStart = $state(1);

  const pageNumbers = $derived.by(() =>
    Array.from({ length: snapshot.pageCount ?? 0 }, (_, index) => index + 1),
  );

  const VISIBLE_PAGES = 60;

  let columns = $state(4);
  let rowHeight = $state(176);

  const windowEnd = $derived(
    Math.min(pageNumbers.length, windowStart + VISIBLE_PAGES - 1),
  );

  const visiblePages = $derived.by(() =>
    pageNumbers.slice(windowStart - 1, windowEnd),
  );

  const rowsBefore = $derived(Math.floor((windowStart - 1) / columns));

  const rowsAfter = $derived(
    Math.ceil(Math.max(0, pageNumbers.length - windowEnd) / columns),
  );

  $effect(() => {
    if (activeTab !== 'pages') {
      return;
    }
    const list = pagesListEl;
    const slot = list?.querySelector('[data-testid="properties-page"]') as
      | HTMLElement
      | null;
    if (!list || !slot) {
      return;
    }
    const width = slot.offsetWidth > 0 ? slot.offsetWidth : 96;
    const gap = 8;
    const measured = Math.max(1, Math.floor((list.clientWidth + gap) / (width + gap)));
    if (measured !== columns) {
      columns = measured;
    }
    if (slot.offsetHeight > 0 && slot.offsetHeight !== rowHeight) {
      rowHeight = slot.offsetHeight;
    }
  });

  const THUMB_WINDOW = 24;

  const THUMB_WIDTH = 96;

  const contents = $derived.by(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) {
      return snapshot.chapters;
    }
    return snapshot.chapters.filter((chapter) => chapter.title.toLowerCase().includes(needle));
  });

  const bookmarkRows = $derived.by(() => {
    const needle = query.trim().toLowerCase();
    const rows: Array<{ bookmark: FileBookmark; level: number; key: string }> = [];

    function walk(items: FileBookmark[], level: number, prefix: string) {
      for (let index = 0; index < items.length; index += 1) {
        const bookmark = items[index];
        const key = `${prefix}.${index}`;
        if (!needle || bookmark.title.toLowerCase().includes(needle)) {
          rows.push({ bookmark, level, key });
        }
        walk(bookmark.children, level + 1, key);
      }
    }

    walk(snapshot.bookmarks, 0, 'b');
    return rows;
  });

  const annotations = $derived.by(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) {
      return snapshot.annotations;
    }
    return snapshot.annotations.filter(
      (annotation) =>
        annotation.quote.toLowerCase().includes(needle) ||
        annotation.comment.toLowerCase().includes(needle) ||
        annotation.author.toLowerCase().includes(needle),
    );
  });

  function annotationKindLabel(kind: FileAnnotation['kind']): string {
    return t(`app.properties.annotation.${kind}`);
  }

  function annotationPlace(annotation: FileAnnotation): string {
    const page = t('app.note.page', { page: annotation.page });
    return annotation.author ? `${page} · ${annotation.author}` : page;
  }

  function setAnnotationShown(annotation: FileAnnotation, shown: boolean) {
    if (shown) {
      onGoToPage?.(annotation.page);
    }
    onToggleAnnotation?.(annotation, shown);
  }

  function showAllAnnotations() {
    const added: FileAnnotation[] = [];
    for (const annotation of annotations) {
      if (!shownAnnotations.has(annotation.id)) {
        added.push(annotation);
      }
    }
    if (added.length === 0) {
      return;
    }
    for (const annotation of added) {
      onToggleAnnotation?.(annotation, true);
    }
  }

  function hideAllAnnotations() {
    const shown = snapshot.annotations.filter((annotation) =>
      shownAnnotations.has(annotation.id),
    );
    for (const annotation of shown) {
      onToggleAnnotation?.(annotation, false);
    }
  }

  function showOnlyAnnotation(annotation: FileAnnotation) {
    const shown = snapshot.annotations.filter(
      (candidate) => candidate.id !== annotation.id && shownAnnotations.has(candidate.id),
    );
    for (const candidate of shown) {
      onToggleAnnotation?.(candidate, false);
    }
    onGoToPage?.(annotation.page);
    onToggleAnnotation?.(annotation, true);
  }

  const annotating = $derived(
    snapshot.annotationsSupported &&
      !snapshot.annotationsDone &&
      snapshot.annotationsProcessed > 0,
  );

  let requestedThumbs = new Set<number>();

  let requestedEpoch = $state(-1);

  $effect(() => {
    const epoch = snapshot.thumbsEpoch;
    if (epoch !== requestedEpoch) {
      requestedEpoch = epoch;
      requestedThumbs = new Set();
      reachedPage = 1;
    }
  });

  let reachedPage = $state(1);

  $effect(() => {
    if (activeTab !== 'pages' || !snapshot.thumbnails) {
      return;
    }
    const from = Math.max(1, windowStart);
    const end = Math.min(pageNumbers.length, from + THUMB_WINDOW - 1);
    if (end > reachedPage) {
      reachedPage = end;
    }
    const visible = pageNumbers
      .filter(
        (page) =>
          page >= from &&
          page <= end &&
          !snapshot.thumbs[page] &&
          !requestedThumbs.has(page),
      )
      .slice(0, 12);
    const gap = pageNumbers
      .filter(
        (page) =>
          page <= reachedPage &&
          (page < from || page > end) &&
          !snapshot.thumbs[page] &&
          !requestedThumbs.has(page),
      )
      .slice(0, Math.max(0, 12 - visible.length));
    const missing = [...visible, ...gap];
    if (missing.length === 0) {
      return;
    }
    for (const page of missing) {
      requestedThumbs.add(page);
    }
    onRequestThumbs?.(missing, THUMB_WIDTH);
  });

  function handlePagesScroll() {
    const list = pagesListEl;
    if (!list || activeTab !== 'pages' || pageNumbers.length === 0) {
      return;
    }
    const scrollTop = list.scrollTop;
    const firstRow = Math.max(0, Math.floor(scrollTop / Math.max(1, rowHeight + 8)));
    const start = firstRow * columns + 1;
    if (start !== windowStart) {
      windowStart = Math.min(pageNumbers.length, Math.max(1, start));
    }
  }

  let analysisRequested = $state(false);
  $effect(() => {
    if (
      activeTab !== 'annotations' ||
      !snapshot.annotationsSupported ||
      snapshot.annotationsDone ||
      snapshot.annotationsError ||
      snapshot.annotationsCached ||
      analysisRequested
    ) {
      return;
    }
    analysisRequested = true;
    untrack(() => onAnalyzeAnnotations?.());
  });

  $effect(() => {
    const supported = snapshot.annotationsSupported;
    if (!supported) {
      analysisRequested = false;
    }
  });

  let annotationsListEl: HTMLUListElement | undefined = $state();

  $effect(() => {
    const id = revealAnnotationId;
    if (!id || activeTab !== 'annotations') {
      return;
    }
    untrack(() => {
      requestAnimationFrame(() => {
        const row = annotationsListEl?.querySelector(`[data-annotation-id="${id}"]`);
        if (row instanceof HTMLElement) {
          row.scrollIntoView({ block: 'nearest' });
        }
      });
    });
  });
</script>

  {#snippet tabsSnippet()}
    
    <div
      class="flex flex-wrap gap-0.5"
      role="tablist"
      aria-label={t('app.properties.tabs')}
      data-testid="properties-tabs"
    >
      {#each tabs as item (item)}
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === item}
          class="cursor-pointer rounded-field px-2 py-1 role-caption transition-colors {activeTab ===
 item
 ? 'bg-primary/15 text-base-content'
 : 'text-base-content/70 hover:bg-base-content/10 hover:text-base-content'}"
          data-testid="properties-tab-{item}"
          onclick={() => onSelectTab?.(item)}
        >
          {TAB_TITLES[item]}
        </button>
      {/each}
    </div>
  {/snippet}

  {#snippet searchSnippet()}
    <div data-testid="properties-search">
      <Input
        bind:value={query}
        placeholder={t('app.properties.search')}
        ariaLabel={t('app.properties.search')}
        icon="search"
        clearable
      />
    </div>
  {/snippet}

<SidePanel
  title={t('app.bookDock.title')}
  testId="properties-panel"
  side="right"
  showSearch={activeTab === 'contents' || activeTab === 'bookmarks' || activeTab === 'annotations'}
  class="w-[var(--properties-panel-width)]"
  tabs={tabs.length > 0 ? tabsSnippet : undefined}
  search={searchSnippet}
  {onClose}
>
  {#if tabs.length === 0}
    <div class="p-4" data-testid="properties-empty">
      <EmptyState
        icon="book"
        title={t('app.properties.empty.title')}
        description={t('app.properties.empty.description')}
      />
    </div>
  {:else}
    <div
      class="flex min-h-0 flex-1 flex-col overflow-y-auto"
      data-testid="properties-body"
      bind:this={pagesListEl}
      onscroll={handlePagesScroll}
    >
      {#if activeTab === 'contents'}
        <ul class="m-0 list-none p-1" data-testid="properties-contents">
          {#each contents as chapter (chapter.index)}
            <li>
              
              <button
                type="button"
                class="flex w-full cursor-pointer items-start gap-2 rounded-field px-2 py-1.5 text-left role-body transition-colors hover:bg-base-content/10"
                data-testid="properties-content-row"
                onclick={() => onGoToChapter?.(chapter)}
              >
                <Icon
                  name="list"
                  class="mt-0.5 h-3.5 w-3.5 shrink-0 text-base-content/70"
                />
                <span class="min-w-0 flex-1 break-words">{chapter.title}</span>
              </button>
            </li>
          {:else}
            <li class="px-2 py-4 text-center role-body text-base-content/70">
              {t('app.properties.contents.empty')}
            </li>
          {/each}
        </ul>
      {:else if activeTab === 'bookmarks'}
        <ul class="m-0 list-none p-1" data-testid="properties-bookmarks">
          {#each bookmarkRows as row (row.key)}
            <li style="padding-left: {row.level * 0.75}rem">
              <button
                type="button"
                class="flex w-full cursor-pointer items-center gap-2 rounded-field px-2 py-1.5 text-left role-body transition-colors hover:bg-base-content/10 disabled:cursor-default disabled:opacity-60"
                data-testid="properties-bookmark-row"
                disabled={row.bookmark.page === null}
                title={row.bookmark.title}
                onclick={() => onGoToBookmark?.(row.bookmark)}
              >
                <Icon name="bookmark" class="h-3.5 w-3.5 shrink-0 text-base-content/70" />
                <span class="min-w-0 flex-1 truncate">
                  {row.bookmark.title || t('app.properties.bookmarks.untitled')}
                </span>
                {#if row.bookmark.page !== null}
                  <span class="shrink-0 role-caption text-base-content/70"
                    >{t('app.note.page', { page: row.bookmark.page })}</span
                  >
                {/if}
              </button>
            </li>
          {:else}
            <li class="px-2 py-4 text-center role-body text-base-content/70">
              {t('app.properties.bookmarks.empty')}
            </li>
          {/each}
        </ul>
      {:else if activeTab === 'pages'}
        
        <div class="flex items-center gap-2 px-3 py-2">
          <button
            type="button"
            class="cursor-pointer rounded-field px-2 py-1 role-caption text-base-content/70 hover:bg-base-content/10 hover:text-base-content"
            data-testid="properties-pages-regenerate"
            onclick={() => onRegenerateThumbs?.()}
          >
            {t('app.properties.pages.regenerate')}
          </button>
        </div>
        <div
          class="grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-2 p-2"
          data-testid="properties-pages"
        >
          
          {#if rowsBefore > 0}
            <span
              class="col-span-full"
              style="height: {rowsBefore * (rowHeight + 8)}px"
              aria-hidden="true"
              data-testid="properties-pages-before"
            ></span>
          {/if}
          {#each visiblePages as page (page)}
            
            <button
              type="button"
              class="flex h-[calc(var(--spacing)*40)] cursor-pointer flex-col items-center gap-1 overflow-hidden rounded-field p-1 transition-colors {currentPage ===
 page
 ? 'bg-primary/15'
 : 'hover:bg-base-content/10'}"
              aria-label={t('app.note.page', { page })}
              aria-current={currentPage === page ? 'true' : undefined}
              data-testid="properties-page"
              onclick={() => onGoToPage?.(page)}
            >
              {#if snapshot.thumbs[page]}
                <img
                  src={snapshot.thumbs[page]}
                  alt={t('app.note.page', { page })}
                  class="min-h-0 w-full flex-1 rounded-field object-contain"
                />
              {:else}
                <span
                  class="flex min-h-0 w-full flex-1 items-center justify-center rounded-field bg-base-100 text-base-content/70"
                  data-testid={page >= windowStart && page < windowStart + THUMB_WINDOW
                    ? 'properties-page-pending'
                    : 'properties-page-idle'}
                >
                  <Icon name="book" />
                </span>
              {/if}
              <span class="shrink-0 role-caption text-base-content/70">{page}</span>
            </button>
          {/each}
          {#if rowsAfter > 0}
            <span
              class="col-span-full"
              style="height: {rowsAfter * (rowHeight + 8)}px"
              aria-hidden="true"
              data-testid="properties-pages-after"
            ></span>
          {/if}
        </div>
      {:else if activeTab === 'annotations'}
        
        <div
          class="flex h-10 flex-none items-center gap-1 px-3"
          data-testid="properties-annotations-bar"
        >
          {#if annotating}
            <Button
              variant="ghost"
              size="icon"
              title={t('app.properties.annotations.stop')}
              testId="properties-annotations-stop"
              onclick={() => onStopAnnotations?.()}
            >
              <Icon name="close" />
            </Button>
          {:else if snapshot.annotationsDone}
            <Button
              variant="ghost"
              size="icon"
              title={t('app.properties.annotations.rescan')}
              testId="properties-annotations-rescan"
              onclick={() => onAnalyzeAnnotations?.()}
            >
              <Icon name="refresh" />
            </Button>
          {/if}
          
          <span
            class="min-w-0 flex-1 text-right role-caption tabular-nums text-base-content/70"
            data-testid="properties-annotations-status"
            title={snapshot.annotationsDone
              ? t('app.properties.annotations.counter', {
                  shown: shownAnnotations.size,
                  total: snapshot.annotations.length,
                })
              : undefined}
          >
            {#if snapshot.annotationsDone}
              {shownAnnotations.size}/{snapshot.annotations.length}
            {:else if annotating}
              {t('app.properties.annotations.progress', {
                processed: snapshot.annotationsProcessed,
                total: snapshot.annotationsTotal ?? '?',
              })}
            {:else}
              {t('app.properties.annotations.ready')}
            {/if}
          </span>
          <Button
            variant="ghost"
            size="icon"
            title={shownAnnotations.size > 0
              ? t('app.properties.annotations.hideAll')
              : t('app.properties.annotations.showAll')}
            ariaLabel={shownAnnotations.size > 0
              ? t('app.properties.annotations.hideAll')
              : t('app.properties.annotations.showAll')}
            disabled={annotations.length === 0}
            testId="properties-annotations-visibility"
            onclick={shownAnnotations.size > 0 ? hideAllAnnotations : showAllAnnotations}
          >
            <Icon name={shownAnnotations.size > 0 ? 'hide' : 'show'} />
          </Button>
        </div>
        {#if snapshot.annotationsError}
          <p class="px-3 py-2 role-caption text-error">
            {snapshot.annotationsError}
          </p>
        {/if}
        <ul
          bind:this={annotationsListEl}
          class="m-0 flex min-h-0 flex-col gap-1.5 overflow-y-auto p-2"
          data-testid="properties-annotations"
        >
          {#each annotations as annotation (annotation.id)}
            
            <li
              class="rounded-field px-2.5 py-2 transition-colors {shownAnnotations.has(
                annotation.id,
              )
                ? 'bg-primary/15'
                : 'hover:bg-base-content/10'}"
              data-testid="properties-annotation-item"
              data-annotation-id={annotation.id}
            >
              <div class="flex items-start gap-2">
                <input
                  type="checkbox"
                  class="mt-[0.1875rem] size-4 shrink-0 cursor-pointer accent-primary"
                  checked={shownAnnotations.has(annotation.id)}
                  aria-label={t('app.properties.annotations.toggle', {
                    text: annotationHint(
                      annotation.quote || annotation.comment || annotationKindLabel(annotation.kind),
                    ),
                  })}
                  data-testid="properties-annotation-toggle"
                  onchange={(event) =>
                    setAnnotationShown(annotation, event.currentTarget.checked)}
                />
                <button
                  type="button"
                  class="flex min-w-0 flex-1 cursor-pointer flex-col text-left [font-family:inherit]"
                  title={t('app.properties.annotations.show')}
                  data-testid="properties-annotation-row"
                  onclick={() => showOnlyAnnotation(annotation)}
                >
                  
                  <div class="mb-1 flex min-w-0 items-center gap-1.5">
                    <Badge
                      variant="muted"
                      class="gap-1 py-0 text-[0.6875rem]"
                      title={annotationKindLabel(annotation.kind)}
                      testId="properties-annotation-kind"
                    >
                      <span
                        class="size-1.5 shrink-0 rounded-full"
                        style="background: {annotation.color || 'transparent'}"
                        aria-hidden="true"
                      ></span>
                      {annotationKindLabel(annotation.kind)}
                    </Badge>
                    <span
                      class="min-w-0 truncate role-caption text-base-content/70"
                      data-testid="properties-annotation-place"
                      >{annotationPlace(annotation)}</span
                    >
                  </div>
                  
                  <span
                    class="line-clamp-2 break-words role-body"
                    title={annotationHint(annotation.quote || annotation.comment)}
                  >
                    {annotation.quote ||
                      annotation.comment ||
                      annotationKindLabel(annotation.kind)}
                  </span>
                  {#if annotation.quote && annotation.comment}
                    <span
                      class="line-clamp-2 break-words role-caption text-base-content/70"
                      title={annotationHint(annotation.comment)}>{annotation.comment}</span
                    >
                  {/if}
                </button>
              </div>
            </li>
          {:else}
            <li class="px-2 py-4 text-center role-body text-base-content/70">
              {#if annotating}
                <Skeleton rows={3} rowClass="h-10" />
              {:else if snapshot.annotationsError}
                {t('app.properties.annotations.failed')}
              {:else}
                {t('app.properties.annotations.empty')}
              {/if}
            </li>
          {/each}
        </ul>
      {/if}
    </div>
  {/if}
</SidePanel>
