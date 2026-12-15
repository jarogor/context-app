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

  /** Панель поиска.
   *
   * Отдельная панель, а не вкладка панели книги: поиск — самостоятельное
   * действие над книгой, и его кнопка на панели вкладки не должна зажигать
   * заодно кнопку книги. Здесь он ищет и в открытой книге, и во всех вкладках
   * проекта, не задевая разделы файла.
   */

  interface Props {
    /** Текущий запрос. */
    query?: string;
    /** Состояние поиска: сколько найдено и к какому вхождению ведёт переход. */
    state: SearchState;
    /** Строгость поиска: точный регистр и границы слова. */
    options?: SearchOptions;
    /** Где искать: в открытой книге или во всех вкладках проекта. */
    scope?: SearchScope;
    /** Совпадения для списка: у поиска по всем книгам в нём несколько книг. */
    matches?: readonly SearchMatch[];
    /** Номер выбранного совпадения в списке. */
    matchIndex?: number | null;
    /** Идёт ли поиск. */
    busy?: boolean;
    /** Ошибка поиска. */
    error?: string | null;
    /** Изменение запроса. */
    onQuery?: (value: string) => void;
    /** Переход к соседнему вхождению. */
    onStep?: (delta: 1 | -1) => void;
    /** Изменение строгости поиска. */
    onOptions?: (options: SearchOptions) => void;
    /** Смена области поиска. */
    onScope?: (scope: SearchScope) => void;
    /** Переход к выбранному совпадению из списка. */
    onSelectMatch?: (match: SearchMatch, index: number) => void;
    /** Закрытие панели. */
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

  /** Переход к совпадению по его месту в списке. */
  function selectMatchAt(match: SearchMatch, index: number): void {
    onSelectMatch?.(match, index);
  }

  /** Текст фрагмента одной строкой: для подсказки строки. */
  function previewText(preview: SearchPreview): string {
    return preview.map((piece) => piece.text).join('').replace(/\s+/g, ' ').trim();
  }

  /** Подпись места: «стр. 12» у страничной книги, «45 %» у текучей. */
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
  <!--
    Поле поиска — общий компонент: лупа и очистка уже в нём, счётчик и
    переходы — ниже. Панель только держит его и не дублирует логику поиска:
    ищет область чтения или сами вкладки. Своих отступов у него нет: поле
    несёт их само, как и в панелях списков.
  -->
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
    <!--
      Список найденного — главное, что показывает панель: книгу не прокручиваем
      и текст не размечаем, пока читатель не выбрал место. Книгу называет
      строка, фрагмент показывает место; нажатие открывает вкладку и переходит
      к вхождению.
    -->
    <ul
      class="m-0 flex min-h-0 flex-1 list-none flex-col gap-2 overflow-y-auto bg-[var(--background)] p-2"
      data-testid="search-matches"
    >
      {#each matches as match, index (match.tabId + ':' + match.index)}
        <!--
          Строка списка оформлена как строка списка вкладок: скругление и
          заливка по всей строке. Своей обводки у неё нет — списки в приложении
          разделяются фоном и наведением, а не контуром.
        -->
        <li
          class="relative flex shrink-0 flex-col overflow-hidden rounded-[var(--radius)] {index ===
          matchIndex
            ? 'bg-[var(--tab-active-surface)] text-[var(--tab-active-foreground)]'
            : 'bg-[var(--tab-inactive-surface)] text-[var(--tab-inactive-foreground)]'}"
          data-testid="search-match"
          data-active={index === matchIndex ? 'true' : 'false'}
        >
          <!--
            Текущая строка помечается той же ступенью, что активная вкладка в
            списке: выбор — не отдельное действие, а место, к которому ведёт
            переход, и акцент палитры здесь был бы громче самой книги.
          -->
          <ListRow
            selected={index === matchIndex}
            buttonTestId="search-match-open"
            title={previewText(match.preview)}
            style="--row-fill: transparent; --row-fill-selected: transparent; --row-ink: var(--tab-inactive-foreground); --row-ink-selected: var(--tab-active-foreground);"
            onclick={() => selectMatchAt(match, index)}
          >
            {#snippet titleContent()}
              <span class="min-w-0 truncate role-body" data-testid="search-match-book"
                >{match.title}</span
              >
            {/snippet}
            {#snippet trailing()}
              <!--
                Место в книге стоит справа от названия: у страничной книги это
                номер страницы, у текучей — процент. По нему видно, где искать,
                не открывая вкладку.
              -->
              <span
                class="shrink-0 whitespace-nowrap tabular-nums role-caption text-[var(--muted-foreground)]"
                data-testid="search-match-place"
                >{placeLabel(match.place)}</span
              >
            {/snippet}
            {#snippet meta()}
              <!--
                Фрагмент показывается как в книге: тем же регистром, знаками и
                словами вокруг. Найденное место отмечено подложкой — по нему
                видно, что именно совпало, не открывая вкладку.
              -->
              <span
                class="line-clamp-2 min-w-0 break-words role-caption text-[var(--muted-foreground)]"
                data-testid="search-match-preview"
                >{#each match.preview as piece, pieceIndex (pieceIndex)}{#if piece.match}<mark
                      class="rounded-[2px] bg-[var(--surface-selected-soft)] px-0.5 text-[var(--foreground)]"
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
