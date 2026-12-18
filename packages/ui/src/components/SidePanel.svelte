<script lang="ts">
  import type { Snippet } from 'svelte';
  import { t } from '@context/i18n';
  import Icon, { type IconName } from './Icon.svelte';
  import { cn } from '../utils';

  /**
   * Общая боковая панель области.
   *
   * Единое строение панелей приложения: шапка с заголовком и действиями,
   * необязательный поиск и содержимое. На узком окне панель занимает всю ширину
   * области и получает кнопку закрытия; на широком — свою ширину (классом
   * потребителя) и остаётся на месте содержимого рядом с ним.
   *
   * Где ставить панель рядом, а где поверх, решает потребитель: в области
   * чтения это зависит от ширины **области**, а не окна, поэтому панель там
   * не слушает ширину окна вовсе (`responsive={false}`).
   */
  interface Props {
    /** Заголовок панели. */
    title: string;
    /** Значок перед заголовком: иконка оформления выбранной сущности. */
    icon?: IconName;
    /**
     * Собственная шапка панели вместо стандартной.
     *
     * Нужна там, где шапка несёт не только подпись: название, описание, меню и
     * нажатие на всю область входа (панель библиотеки). Стандартная шапка тогда
     * не рисуется, а заголовок остаётся доступным именем панели.
     */
    header?: Snippet;
    /** Значок рядом с заголовком (например, счётчик). */
    badge?: Snippet;
    /** Действия в шапке панели. */
    headerActions?: Snippet;
    /** Поле поиска под полосой вкладок. */
    search?: Snippet;
    /**
     * Короткая строка между шапкой и поиском.
     *
     * Нужна там, где над поиском стоит то, по чему ищут: в реестре заметок
     * это книга набора. Поиск ищет среди проектов выбранной книги, поэтому
     * книга стоит выше и объясняет, что ниже ищется.
     */
    banner?: Snippet;
    /** Полоса вкладок панели: стоит над поиском и не сдвигается им. */
    tabs?: Snippet;
    /** Показывать ли поиск (по умолчанию — да, если он передан). */
    showSearch?: boolean;
    /** Содержимое панели (список). */
    children?: Snippet;
    /** Закрытие панели; задаётся там, где панель перекрывает содержимое. */
    onClose?: () => void;
    /**
     * Панель лежит поверх содержимого и на широком окне.
     *
     * Так устроено быстрое добавление книги в проекте: каталог не сужается и
     * не сдвигается, а панель со своим поиском появляется над книгой.
     */
    overlay?: boolean;
    /** Метка для тестов. */
    testId?: string;
    /** Сторона панели относительно содержимого: справа (по умолчанию) или слева. */
    side?: 'left' | 'right';
    /** Слушать ли ширину окна: ниже `large-tablet` панель становится накладной.
     *
     * Так ведут себя разделы библиотеки и заметок. Область чтения выключает
     * это: её панели подчиняются ширине области, а не окна.
     */
    responsive?: boolean;
    /**
     * Панель на всю высоту раздела, без собственной рамки и фона карточки.
     *
     * Нужна там, где панель — отдельная колонка страницы, а не карточка рядом с
     * содержимым: шапка, поиск и список остаются слева, а панель занимает правый
     * край на всю доступную высоту. Заливка шапки задаётся потребителем.
     */
    flush?: boolean;
    /** Дополнительные классы (ширина панели задаётся здесь). */
    class?: string;
    /** Фрагмент inline-стиля шапки: цвет оформления выбранной сущности. */
    headerStyle?: string;
    /** Фрагмент inline-стиля самой панели: цвет оформления выбранной сущности. */
    style?: string;
  }

  let {
    title,
    icon,
    header,
    badge,
    headerActions,
    search,
    banner,
    tabs,
    showSearch = true,
    children,
    onClose,
    testId,
    side = 'right',
    responsive = true,
    overlay = false,
    flush = false,
    class: className = '',
    headerStyle = '',
    style = '',
  }: Props = $props();

  /** Классы границы: панель справа отделена слева, панель слева — справа. */
  const borderClass = $derived(
    side === 'left'
      ? 'border-r border-[var(--border)]'
      : 'border-l border-[var(--border)]',
  );

  /*
   * Панель накрывает содержимое только на узкой компоновке — телефоне и
   * планшете, — где рядом с книгой места нет вовсе.
   *
   * На десктопе режим один: панель стоит рядом и никогда не накрывает книгу.
   * Второго режима «поверх, когда стало тесно» больше нет: он срабатывал в
   * середине диапазона, и один и тот же экран вёл себя по-разному в зависимости
   * от ширины. Тесноту на десктопе не даёт создать минимальный размер окна.
   */
  const positionClass = $derived(
    overlay
      ? 'absolute inset-y-0 left-0 z-[var(--layer-panel)] shadow-overlay'
      : responsive
        ? 'max-large-tablet:absolute max-large-tablet:inset-0 max-large-tablet:z-[var(--layer-panel)] max-large-tablet:w-auto'
        : '',
  );


  /** Готовые классы панели: фон обычной панели или отдельной колонки раздела. */
  const panelClass = $derived(
    cn(
      'flex h-full min-w-0 flex-none flex-col',
      // Колонка раздела читается отдельной панелью, как главное меню: тот же фон
      // полосы оболочки, поэтому панель не выглядит карточкой внутри списка.
      'bg-[var(--background)]',
      flush ? 'text-[var(--foreground)]' : '',
      positionClass,
      borderClass,
      className,
    ),
  );

  /** Показывать ли крестик: он есть там, где панель можно закрыть. */
  const showClose = $derived(Boolean(onClose));
</script>

<aside
  class={panelClass}
  data-side={side}
  data-testid={testId}
  data-flush={flush ? 'true' : undefined}
  style="padding-left: var(--safe-left); padding-right: var(--safe-right); {style}"
>
  <!--
    Шапка одной высоты у всех панелей: панели с кнопками и панели с одной
    подписью стоят на одной линии, и переход между вкладками, заметками,
    свойствами и поиском не поднимает и не опускает содержимое.
  -->
  {#if header}
    <div
      class="flex min-h-[var(--panel-header-height)] flex-none items-stretch {headerStyle
        ? 'bg-[var(--row-fill-selected,transparent)] text-[var(--row-ink-selected,inherit)]'
        : ''}"
      style={headerStyle || undefined}
      aria-label={title}
      data-testid="side-panel-header"
    >
      {#if onClose && showClose}
        <span class="flex shrink-0 pl-3 {overlay ? '' : 'large-tablet:hidden'}">
          <button
            type="button"
            class="text-muted-foreground hover:bg-[var(--surface-hover)] hover:text-[var(--foreground)] flex h-8 w-8 cursor-pointer items-center justify-center rounded-[var(--radius)] transition-colors [font-family:inherit] pointer-coarse:h-11 pointer-coarse:w-11"
            title={t('app.sidePanel.close')}
            aria-label={t('app.sidePanel.close')}
            data-testid="side-panel-close"
            onclick={onClose}
          >
            <Icon name="close" />
          </button>
        </span>
      {/if}
      <div class="flex min-w-0 flex-1 flex-col">{@render header()}</div>
    </div>
  {:else}
    <div
      class="flex h-[var(--panel-header-height)] flex-none flex-nowrap items-center gap-2 overflow-hidden px-3 {headerStyle
        ? 'bg-[var(--row-fill-selected,transparent)] text-[var(--row-ink-selected,inherit)]'
        : ''}"
      style={headerStyle || undefined}
      data-testid="side-panel-header"
    >
      {#if onClose && showClose}
        <span class="flex {overlay ? '' : 'large-tablet:hidden'}">
          <button
            type="button"
            class="text-muted-foreground hover:bg-[var(--surface-hover)] hover:text-[var(--foreground)] flex h-8 w-8 cursor-pointer items-center justify-center rounded-[var(--radius)] transition-colors [font-family:inherit] pointer-coarse:h-11 pointer-coarse:w-11"
            title={t('app.sidePanel.close')}
            aria-label={t('app.sidePanel.close')}
            data-testid="side-panel-close"
            onclick={onClose}
          >
            <Icon name="close" />
          </button>
        </span>
      {/if}
      {#if icon}
        <!-- Значок стоит перед названием, как в строках списка: оформление
             опознаётся одним местом во всех разделах. -->
        <Icon name={icon} class="h-4 w-4 shrink-0 text-current opacity-80" />
      {/if}
      <span class="role-heading min-w-0 truncate text-[var(--foreground)]">{title}</span>
      {#if badge}
        {@render badge()}
      {/if}
      {#if headerActions}
        <div class="ml-auto flex min-w-0 flex-nowrap items-center justify-end gap-2">
          {@render headerActions()}
        </div>
      {/if}
    </div>
  {/if}
  <!--
    Поиск стоит **над** вкладками: он общий для них, и так видно, что он ищет
    по всем разделам панели, а не по одному. Полосы обеих постоянной высоты:
    полоса поиска есть только у разделов с поиском, но вкладки стоят ниже её и
    от её отсутствия не переезжают.
  -->
  {#if banner}
    <div class="flex-none px-2 pt-2">{@render banner()}</div>
  {/if}
  {#if search && showSearch}
    <div class="p-2">{@render search()}</div>
  {/if}
  {#if tabs}
    <div class="px-2 py-1.5">
      {@render tabs()}
    </div>
  {/if}
  <div class="flex min-h-0 flex-1 flex-col">{@render children?.()}</div>
</aside>
