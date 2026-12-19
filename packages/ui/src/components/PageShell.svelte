<script lang="ts">
  import type { Snippet } from 'svelte';
  import { t } from '@context/i18n';
  import type { IconName } from './Icon.svelte';
  import ScrollArea from './ScrollArea.svelte';
  import EmptyState from './EmptyState.svelte';
  import ErrorState from './ErrorState.svelte';
  import Skeleton from './Skeleton.svelte';

  /**
   * Каркас страницы-раздела «Печатного листа».
   *
   * Раздел читается сверху вниз тремя независимыми слоями, и каждый включается
   * только там, где нужен:
   * - **шапка** — надзаголовок, заголовок-антиква, пояснение и главное действие;
   * - **полоса управления** — поиск и фильтры раздела (не прокручивается);
   * - **содержимое** — то, что прокручивается, с общим пределом ширины.
   *
   * Раскладку содержимого задаёт сама страница: каркас не навязывает «форму
   * слева, список справа». Список, сетка карточек, двухпанельный просмотр —
   * это решение страницы, а не общего каркаса.
   */
  interface Props {
    /** Надзаголовок (короткая метка раздела). */
    eyebrow?: string;
    /** Заголовок раздела. */
    title?: string;
    /** Пояснение под заголовком. */
    subtitle?: string;
    /** Главное действие и вспомогательные кнопки раздела. */
    actions?: Snippet;
    /** Средства управления (поиск, фильтры) — под шапкой над содержимым. */
    controls?: Snippet;
    /** Содержимое страницы, когда нет состояний загрузки, ошибки или пустоты. */
    children?: Snippet;
    /** Боковая область страницы: справа от содержимого. */
    side?: Snippet;
    /**
     * Панель раздела справа — отдельная колонка на всю доступную высоту.
     *
     * `false` (по умолчанию) — `side` стоит рядом со списком внутри содержимого.
     * `true` — панель становится отдельной колонкой страницы: шапка и полоса
     * управления стоят над обеими колонками и не сдвигаются от открытия панели,
     * а сама панель занимает правый край на всю высоту раздела. Так устроены
     * реестры проектов, библиотек и наборов заметок: выбранный элемент
     * показывается панелью, а не карточкой внутри списка.
     */
    panel?: boolean;
    /**
     * Показана ли панель раздела.
     *
     * На узком окне панель накладная и закрывает список, поэтому при скрытой
     * панели список остаётся на месте. На широком окне панель видна всегда.
     */
    panelOpen?: boolean;
    /** Идёт загрузка содержимого. */
    loading?: boolean;
    /** Ошибка загрузки содержимого (пустая строка — ошибки нет). */
    error?: string;
    /** Повтор неудачной операции (показывает кнопку повтора в состоянии ошибки). */
    onRetry?: () => void;
    /** Содержимое пусто. */
    empty?: boolean;
    /** Иконка пустого состояния. */
    emptyIcon?: IconName;
    /** Заголовок пустого состояния (если не задано встроенное содержимое). */
    emptyTitle?: string;
    /** Действие пустого состояния. */
    emptyAction?: Snippet;
    /** Содержимое состояния загрузки (переопределяет встроенное). */
    loadingContent?: Snippet;
    /** Содержимое состояния ошибки (переопределяет встроенное). */
    errorContent?: Snippet;
    /** Содержимое пустого состояния (переопределяет встроенное). */
    emptyContent?: Snippet;
    /** Текст встроенного состояния загрузки. */
    loadingText?: string;
    /** Текст встроенного пустого состояния. */
    emptyText?: string;
    /** Метка состояния загрузки для тестов. */
    loadingTestId?: string;
    /** Метка состояния ошибки для тестов. */
    errorTestId?: string;
    /** Метка пустого состояния для тестов. */
    emptyTestId?: string;
    /** Метка страницы для тестов. */
    testId?: string;
    /** Дополнительные классы области прокрутки. */
    class?: string;
    /**
     * Ширина содержимого: `content` — общий предел страницы (по умолчанию),
     * `full` — вся доступная ширина окна. Полная ширина нужна разделам, где
     * список и карточка делят пространство и предел оставлял бы пустоту справа.
     */
    width?: 'content' | 'full';
  }

  let {
    eyebrow = '',
    title = '',
    subtitle = '',
    actions,
    controls,
    children,
    side,
    panel = false,
    panelOpen = true,
    loading = false,
    error = '',
    onRetry,
    empty = false,
    emptyIcon,
    emptyTitle = '',
    emptyAction,
    loadingContent,
    errorContent,
    emptyContent,
    loadingText,
    emptyText = '',
    loadingTestId,
    errorTestId,
    emptyTestId,
    testId,
    class: className = '',
    width = 'content',
  }: Props = $props();

  /** Текущее состояние содержимого каркаса. */
  const state = $derived(loading ? 'loading' : error ? 'error' : empty ? 'empty' : 'content');

  /** Есть ли шапка: без неё лишний отступ не резервируется. */
  const hasHeader = $derived(Boolean(eyebrow || title || subtitle || actions));

  /**
   * Скрыт ли список под накладной панелью.
   *
   * На узком окне панель занимает область целиком, поэтому список под ней не
   * должен ни читаться диктором, ни ловить нажатия.
   */
  const contentHidden = $derived(panel && panelOpen);
</script>

{#snippet header()}
  {#if hasHeader}
    <!--
      Шапка страницы стоит на той же полосе (`--panel`), что и строка контекста
      разделов: все разделы читаются одним каркасом, а не отдельным окном.
      Заголовок — роль подписи раздела, а не крупный дисплей: он называет место,
      не перетягивая внимание с содержимого.
    -->
    <header
      class="flex min-h-[var(--context-bar-height)] flex-none flex-wrap items-center gap-x-3 gap-y-2 bg-[var(--panel)] px-3 py-1.5 [--control-surface:var(--strip-control-surface)] tablet:gap-x-4"
      data-testid="page-header"
    >
      <div class="flex min-w-0 flex-1 items-center gap-2">
        {#if eyebrow}
          <span class="role-caption text-[var(--muted-foreground)]">{eyebrow}</span>
        {/if}
        {#if title}
          <h1 class="truncate role-subtitle text-[var(--foreground)]" data-testid="page-title">
            {title}
          </h1>
        {/if}
        {#if subtitle}
          <span class="truncate role-caption text-[var(--muted-foreground)]">{subtitle}</span>
        {/if}
      </div>
      {#if actions}
        <div class="flex min-w-0 flex-wrap items-center gap-2">{@render actions()}</div>
      {/if}
    </header>
  {/if}
{/snippet}

{#snippet controlStrip()}
  {#if controls}
    <!--
      Полоса управления — та же полоса оболочки (`--panel`), что у каталога
      библиотеки и шапок разделов: она стыкуется с шапкой и с панелью раздела
      без разрыва и цвета страницы между ними. Поля и кнопки на полосе берут
      поверхность контрола (`--strip-control-surface`).
    -->
    <div
      class="flex flex-none flex-wrap items-center gap-3 bg-[var(--panel)] px-4 py-2 [--control-surface:var(--strip-control-surface)] tablet:px-6"
      data-testid="page-controls"
    >
      {@render controls()}
    </div>
  {/if}
{/snippet}

{#snippet content()}
  {#if state === 'loading'}
    {#if loadingContent}
      {@render loadingContent()}
    {:else}
      <Skeleton rows={4} testId={loadingTestId} />
      {#if loadingText}
        <p class="mt-2 role-caption text-[var(--muted-foreground)]" aria-hidden="true">
          {loadingText ?? t('app.loading')}
        </p>
      {/if}
    {/if}
  {:else if state === 'error'}
    {#if errorContent}
      {@render errorContent()}
    {:else}
      <ErrorState message={error} onretry={onRetry} testId={errorTestId} />
    {/if}
  {:else if state === 'empty'}
    {#if emptyContent}
      {@render emptyContent()}
    {:else}
      <EmptyState
        icon={emptyIcon}
        title={emptyTitle || emptyText}
        action={emptyAction}
        testId={emptyTestId}
      />
    {/if}
  {:else if children}
    {@render children()}
  {/if}
{/snippet}

<div
  class="flex min-h-0 min-w-0 flex-1 flex-col"
  data-testid={testId}
  data-layout={panel ? 'panel' : undefined}
>
  {#if !panel}
    {@render header()}
    {@render controlStrip()}
  {/if}

  {#if panel && (hasHeader || controls)}
    <div
      class="flex flex-none flex-col {contentHidden
        ? 'max-large-tablet:invisible'
        : ''}"
    >
      {@render header()}
      {@render controlStrip()}
    </div>
  {/if}

  <div class="relative flex min-h-0 min-w-0 flex-1">
    <!--
      Содержимое и панель раздела делят ширину. В режиме панели шапка и полоса
      управления стоят над обеими колонками: открытие панели сужает только
      список и не сдвигает поиск и сортировку. Панель начинается прямо под
      полосой и примыкает к правому краю — как панели других разделов.
    -->
    <div
      class="flex min-h-0 min-w-0 flex-1 flex-col {contentHidden ? 'max-large-tablet:invisible' : ''}"
      data-testid={panel ? 'page-content' : undefined}
    >
      <ScrollArea class={className}>
        <div
          class="flex w-full shrink-0 flex-col gap-4 px-4 pt-4 pb-[max(1.5rem,var(--safe-bottom))] tablet:px-6 tablet:pt-5 tablet:pb-[max(2rem,var(--safe-bottom))] {width ===
          'full'
            ? 'min-h-full'
            : 'max-w-[var(--content-max-width)]'}"
        >
          {@render content()}
        </div>
      </ScrollArea>
    </div>
    {@render side?.()}
  </div>
</div>
