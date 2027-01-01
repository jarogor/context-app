<script lang="ts">
  import { t } from '@context/i18n';
  import { ListRow, SidePanel } from '@context/ui';
  import type {
    SearchMatch,
    SearchOptions,
    SearchPlace,
    SearchPreview,
    SearchScope,
    SearchState,
  } from '../reader/search-state';
  import ReaderSearchBar from '../reader/ReaderSearchBar.svelte';


  interface Props {
    query?: string;
    state: SearchState;
    options?: SearchOptions;
    scope?: SearchScope;
    matches?: readonly SearchMatch[];
    matchIndex?: number | null;
    busy?: boolean;
    error?: string | null;
    onQuery?: (value: string) => void;
    onStep?: (delta: 1 | -1) => void;
    onOptions?: (options: SearchOptions) => void;
    onScope?: (scope: SearchScope) => void;
    onSelectMatch?: (match: SearchMatch, index: number) => void;
    onClose?: () => void;
  }

  let {
    query = '',
    state,
    options = { caseSensitive: false, wholeWord: false },
    scope = 'book',
    matches = [],
    matchIndex = null,
    busy = false,
    error = null,
    onQuery,
    onStep,
    onOptions,
    onScope,
    onSelectMatch,
    onClose,
  }: Props = $props();

  function selectMatchAt(match: SearchMatch, index: number): void {
    onSelectMatch?.(match, index);
  }

  function previewText(preview: SearchPreview): string {
    return preview.map((piece) => piece.text).join('').replace(/\s+/g, ' ').trim();
  }

  function placeLabel(place: SearchPlace): string {
    if (place.page !== null) {
      return t('app.search.match.page', { page: place.page });
    }
    if (place.percent !== null) {
      return t('app.search.match.percent', { percent: Math.round(place.percent) });
    }
    return '';
  }
</script>

<SidePanel
  title={t('app.search.title')}
  testId="search-panel"
  side="right"
  showSearch={false}
  responsive={false}
  class="w-[var(--properties-panel-width)]"
  {onClose}
>
  
  <ReaderSearchBar
    {query}
    {state}
    {options}
    {scope}
    {busy}
    {error}
    {onQuery}
    {onStep}
    {onOptions}
    {onScope}
  />

  {#if matches.length > 0}
    
    <ul
      class="m-0 flex min-h-0 flex-1 list-none flex-col gap-2 overflow-y-auto p-2"
      data-testid="search-matches"
    >
      {#each matches as match, index (match.tabId + ':' + match.index)}
        
        <li
          class="relative flex shrink-0 flex-col overflow-hidden rounded-field {index ===
          matchIndex
            ? 'bg-primary/15 text-base-content'
            : 'bg-transparent text-base-content/70 hover:bg-base-content/10'}"
          data-testid="search-match"
          data-active={index === matchIndex ? 'true' : 'false'}
        >
          
          <ListRow
            selected={index === matchIndex}
            buttonTestId="search-match-open"
            title={previewText(match.preview)}
            style="--row-fill: transparent; --row-fill-selected: transparent;"
            onclick={() => selectMatchAt(match, index)}
          >
            {#snippet titleContent()}
              <span class="min-w-0 truncate role-body" data-testid="search-match-book"
                >{match.title}</span
              >
            {/snippet}
            {#snippet trailing()}
              
              <span
                class="shrink-0 whitespace-nowrap tabular-nums role-caption opacity-70"
                data-testid="search-match-place"
                >{placeLabel(match.place)}</span
              >
            {/snippet}
            {#snippet meta()}
              
              <span
                class="line-clamp-2 min-w-0 break-words role-caption opacity-70"
                data-testid="search-match-preview"
                >{#each match.preview as piece, pieceIndex (pieceIndex)}{#if piece.match}<mark
                      class="rounded-field bg-base-100 px-0.5 text-base-content"
                      data-testid="search-match-hit">{piece.text}</mark
                    >{:else}{piece.text}{/if}{/each}</span
              >
            {/snippet}
          </ListRow>
        </li>
      {/each}
    </ul>
  {/if}
</SidePanel>
