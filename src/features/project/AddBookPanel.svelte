<script lang="ts">
  import { untrack } from 'svelte';
  import { t } from '@context/i18n';
  import { Button, Icon, Input, SidePanel, Skeleton } from '@context/ui';
  import type { BookChoice } from '../library/library';
  import { searchBookChoices } from '../library/library';
  import { pushDismissLayer } from '../hotkeys/dismiss-layer';

  /**
   * Панель быстрого добавления книги.
   *
   * Простой сценарий: пользователь знает, что ищет. Поле поиска и первые
   * совпадения активной библиотеки дают книгу в один шаг; у книги, уже открытой
   * вкладкой, это видно, а повторное добавление создаёт новую вкладку — так
   * задумано, одна книга может быть открыта многими вкладками.
   *
   * Сложный сценарий — «Открыть библиотеку и выбрать…»: уход в каталог с
   * фильтрами, сортировкой и страницей книги. Из проекта при этом не выходим:
   * кнопка возврата стоит в шапке проекта.
   */
  interface Props {
    /** Открыта ли панель. */
    open: boolean;
    /** Уже открытые вкладки: путь → номер вкладки. */
    openPaths: Record<string, number>;
    /** Сколько вкладок открыто и каков лимит. */
    tabCount: number;
    openTabsLimit: number;
    /** Добавление книги новой вкладкой. */
    onAdd: (book: { path: string; title: string; format: string }) => void;
    /** Открытие полного каталога библиотеки. */
    onOpenLibrary: () => void;
    /** Открытие файла с диска. */
    onAddFile: () => void;
    /** Закрытие панели. */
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

  /** Задержка поиска: набор текста не должен порождать запрос на каждую букву. */
  const SEARCH_DELAY_MS = 250;

  /** Сколько книг показывает панель: список — подсказка, а не каталог. */
  const RESULT_LIMIT = 8;

  /** Запрос поиска. */
  let query = $state('');

  /** Найденные книги. */
  let choices: BookChoice[] = $state([]);

  /** Всего книг в активной библиотеке. */
  let total = $state(0);

  /** Идёт ли загрузка. */
  let loading = $state(false);

  /** Текст ошибки загрузки; пустая строка — ошибки нет. */
  let error = $state('');

  /** Номер последнего запроса: ответы устаревших запросов отбрасываются. */
  let token = 0;

  /** Таймер отложенного поиска. */
  let timer: ReturnType<typeof setTimeout> | null = null;

  /** Доступно ли добавление новой вкладки. */
  const blocked = $derived(tabCount >= openTabsLimit);

  /** Подсказка заблокированной кнопке. */
  const blockedTitle = $derived(
    tabCount > openTabsLimit
      ? t('app.project.area.limitExceeded')
      : t('app.project.area.limitReached'),
  );

  /** Загрузка книг по текущему запросу. */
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

  /** Отложенная загрузка: текст набирают быстрее, чем отвечает каталог. */
  function schedule(): void {
    if (timer) {
      clearTimeout(timer);
    }
    timer = setTimeout(() => {
      timer = null;
      void load();
    }, SEARCH_DELAY_MS);
  }

  /** Закрытие панели: сброс поиска, чтобы следующее открытие начиналось с чистого поля. */
  function close(): void {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    query = '';
    onClose();
  }

  // Загрузка при открытии: панель показывает книги активной библиотеки сразу,
  // не дожидаясь ввода. Чтение запроса внутри `load` не должно стать
  // зависимостью эффекта: иначе каждая буква запускала бы запрос мимо задержки
  // `schedule`, и поиск ходил бы в каталог на каждый символ.
  $effect(() => {
    if (!open) {
      return;
    }
    untrack(() => {
      token += 1;
      void load();
    });
  });

  // Escape закрывает панель, не трогая проект: это верхний слой.
  $effect(() => {
    if (!open) {
      return;
    }
    return pushDismissLayer(() => {
      close();
    });
  });

  /** Добавление книги вкладкой. */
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

  /**
   * Частые запросы: слова из найденных книг, повторяющиеся чаще других.
   *
   * Считаются по уже загруженной выдаче, поэтому подсказки не стоят отдельного
   * запроса к источнику и всегда соответствуют библиотеке.
   */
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

  /** Подпись второй строки: авторы, а без них — имя файла. */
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
  <!--
    Поиск стоит над списком: он главное действие панели. Подсказка о лимите
    появляется только у достигнутого предела и не занимает места заранее.
  -->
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
      <p class="m-0 px-1 role-caption text-[var(--warning)]" data-testid="add-book-limit">
        {blockedTitle}
      </p>
    {/if}
    <!--
      Частые запросы — быстрый повтор: нажатие подставляет слово в поиск, а не
      делает что-то ещё. Подсказки не занимают места, когда поиск пуст.
    -->
    {#if query.trim() === '' && recentQueries.length > 0}
      <div class="flex flex-wrap items-center gap-1 px-1" data-testid="add-book-suggestions">
        {#each recentQueries as suggestion (suggestion)}
          <button
            type="button"
            class="cursor-pointer rounded-full bg-[var(--muted)] px-2 py-0.5 role-caption text-[var(--foreground)] transition-colors [font-family:inherit] hover:bg-[var(--surface-hover)] focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:outline-none"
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
      <p class="m-0 px-1 role-body text-[var(--destructive)]" data-testid="add-book-error">
        {t('app.project.area.addPanel.loadError')}
      </p>
    {:else if loading && choices.length === 0}
      <div class="px-1" data-testid="add-book-loading">
        <Skeleton rows={4} rowClass="h-10" />
      </div>
    {:else if choices.length === 0}
      <p class="m-0 px-1 role-body text-[var(--muted-foreground)]" data-testid="add-book-empty">
        {total === 0 && !query.trim()
          ? t('app.project.area.addPanel.noLibrary')
          : t('app.project.area.addPanel.empty')}
      </p>
    {:else}
      <ul class="m-0 flex list-none flex-col gap-1 p-0" data-testid="add-book-list">
        {#each choices as choice (choice.key)}
          {@const openNumber = openPaths[choice.key]}
          <li
            class="flex items-center gap-2 rounded-[var(--radius)] bg-[var(--card)] px-2.5 py-2"
            data-testid="add-book-item"
            data-open={openNumber ? 'true' : undefined}
          >
            <span class="flex min-w-0 flex-1 flex-col">
              <span class="min-w-0 truncate role-body" data-testid="add-book-title">
                {choice.title}
              </span>
              <span class="flex min-w-0 items-center gap-1.5 role-caption text-[var(--muted-foreground)]">
                <span class="min-w-0 truncate">{subtitle(choice)}</span>
                {#if choice.format}
                  <span class="shrink-0 uppercase tracking-wide">{choice.format}</span>
                {/if}
                {#if openNumber}
                  <span
                    class="shrink-0 rounded-full bg-[var(--surface-inset)] px-1.5 tabular-nums"
                    title={t('app.project.area.addPanel.alreadyOpen', { number: openNumber })}
                    data-testid="add-book-open-number"
                  >
                    №{openNumber}
                  </span>
                {/if}
              </span>
            </span>
            <Button
              variant="primary"
              size="sm"
              disabled={blocked}
              title={blocked ? blockedTitle : t('app.project.area.addPanel.addAsTab')}
              ariaLabel={t('app.project.area.addPanel.addAsTab')}
              testId="add-book-add"
              onclick={() => add(choice)}
            >
              {t('app.project.area.addPanel.addAsTab')}
            </Button>
          </li>
        {/each}
      </ul>
    {/if}
  </div>

  <!--
    Выход в сложный сценарий. Отдельная строка внизу: он реже, чем простое
    добавление, и не должен спорить с ним за внимание.
  -->
  <div
    class="flex flex-none flex-col gap-1.5 border-t border-[color-mix(in_oklab,var(--foreground)_8%,transparent)] p-2"
    data-testid="add-book-deep"
  >
    <Button variant="secondary" class="w-full justify-start" onclick={onOpenLibrary}>
      <Icon name="library" />
      {t('app.project.area.addPanel.openLibrary')}
    </Button>
    <p class="m-0 px-1 role-caption text-[var(--muted-foreground)]">
      {t('app.project.area.addPanel.openLibraryHint')}
    </p>
    <Button variant="ghost" size="sm" class="justify-start" onclick={onAddFile}>
      <Icon name="folder" />
      {t('app.project.area.addFile')}
    </Button>
  </div>
</SidePanel>
