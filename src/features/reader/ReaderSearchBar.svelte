<script lang="ts">
  import { t } from '@context/i18n';
  import { onMount } from 'svelte';
  import { Button, Icon, SearchField } from '@context/ui';
  import type { SearchOptions, SearchScope, SearchState } from './search-state';
  import { DEFAULT_SEARCH_OPTIONS } from './search-state';

  /** Поле поиска в своей панели.
   *
   * Поиск выполняет область чтения: текучая книга ищется по главам, плагин
   * формата — по текстовому слою страниц. При поиске по всем книгам панель
   * собирает ответы всех вкладок проекта. Здесь только запрос, счётчик,
   * переключатель области и строгость.
   *
   * Строгость — те же два уточнения, что в редакторах кода: точный регистр и
   * границы слова. Оба выключены по умолчанию, и поиск тогда нестрогий —
   * регистр не важен, слово находится и внутри другого слова.
   */

  interface Props {
    /** Текущий запрос. */
    query?: string;
    /** Состояние поиска: сколько найдено и к какому вхождению ведёт переход. */
    state: SearchState;
    /** Строгость поиска. */
    options?: SearchOptions;
    /** Где искать: в открытой книге или во всех вкладках проекта. */
    scope?: SearchScope;
    /** Идёт ли поиск (медленный формат отвечает не сразу). */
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
  }

  let {
    query = '',
    // Внутри компонента проп называется `search`: имя `state` конфликтует с
    // руной Svelte `$state`.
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

  /** Есть ли вхождения для перехода. */
  const canStep = $derived(search.total > 0);

  /** Подпись счётчика: «2 из 17», а до выбора места — «Найдено: 17». */
  const counter = $derived(
    search.total === 0
      ? ''
      : search.index !== null
        ? t('app.reader.search.counter', { index: search.index + 1, total: search.total })
        : t('app.reader.search.found', { total: search.total }),
  );

  /** Сообщение о результате: пустой запрос молчит, найденное показывает счётчик. */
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

  /** Поле ввода: при открытии поиска курсор сразу в нём. */
  let searchField = $state<HTMLInputElement | undefined>();

  onMount(() => {
    // Поиск открывается действием или кнопкой: печатать запрос нужно сразу.
    searchField?.focus();
  });

  /** Переключение уточнения строгости: одно нажатие — одно уточнение. */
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
  <div class="flex items-center gap-1">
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

  <!--
    Нижняя строка панели — область и строгость поиска. Область отвечает на
    вопрос «где искать», строгость — «как»; обе стоят одной строкой под полем и
    не двигают его.
  -->
  <div class="flex flex-wrap items-center gap-1">
    <Button
      variant={scope === 'book' ? 'primary' : 'ghost'}
      size="sm"
      ariaPressed={scope === 'book'}
      testId="reader-search-scope-book"
      onclick={() => onScope?.('book')}
    >
      {t('app.search.scope.book')}
    </Button>
    <Button
      variant={scope === 'all' ? 'primary' : 'ghost'}
      size="sm"
      ariaPressed={scope === 'all'}
      testId="reader-search-scope-all"
      onclick={() => onScope?.('all')}
    >
      {t('app.search.scope.all')}
    </Button>
    <span class="ml-auto flex items-center gap-1">
      <Button
        variant={options.caseSensitive ? 'primary' : 'ghost'}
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
        variant={options.wholeWord ? 'primary' : 'ghost'}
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
    <div class="flex items-center gap-2 px-1 text-xs text-[var(--muted-foreground)]">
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
