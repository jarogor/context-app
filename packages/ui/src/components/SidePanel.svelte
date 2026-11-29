<script lang="ts">
  import type { Snippet } from 'svelte';
  import { t } from '@context/i18n';
  import Icon from './Icon.svelte';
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
    /** Значок рядом с заголовком (например, счётчик). */
    badge?: Snippet;
    /** Действия в шапке панели. */
    headerActions?: Snippet;
    /** Поле поиска под полосой вкладок. */
    search?: Snippet;
    /** Полоса вкладок панели: стоит над поиском и не сдвигается им. */
    tabs?: Snippet;
    /** Показывать ли поиск (по умолчанию — да, если он передан). */
    showSearch?: boolean;
    /** Содержимое панели (список). */
    children?: Snippet;
    /** Закрытие панели; задаётся там, где панель перекрывает содержимое. */
    onClose?: () => void;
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
    /** Дополнительные классы (ширина панели задаётся здесь). */
    class?: string;
  }

  let {
    title,
    badge,
    headerActions,
    search,
    tabs,
    showSearch = true,
    children,
    onClose,
    testId,
    side = 'right',
    responsive = true,
    class: className = '',
  }: Props = $props();

  /** Классы границы: панель справа отделена слева, панель слева — справа. */
  const borderClass = $derived(
    side === 'left'
      ? ' '
      : ' ',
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
    responsive
      ? 'max-large-tablet:absolute max-large-tablet:inset-0 max-large-tablet:z-[var(--layer-panel)] max-large-tablet:w-auto'
      : '',
  );


  /** Показывать ли крестик: он есть там, где панель можно закрыть. */
  const showClose = $derived(Boolean(onClose));
</script>

<aside
  class={cn(
    'flex h-full min-w-0 flex-none flex-col bg-[var(--panel)]',
    positionClass,
    borderClass,
    className,
  )}
  data-side={side}
  data-testid={testId}
  style="padding-left: var(--safe-left); padding-right: var(--safe-right);"
>
  <!--
    Шапка одной высоты у всех панелей: панели с кнопками и панели с одной
    подписью стоят на одной линии, и переход между вкладками, заметками,
    свойствами и поиском не поднимает и не опускает содержимое.
  -->
  <div
    class="flex h-[var(--panel-header-height)] flex-none flex-nowrap items-center gap-2 overflow-hidden px-3"
    data-testid="side-panel-header"
  >
    {#if onClose && showClose}
      <span class="flex large-tablet:hidden">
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
  <!--
    Полоса вкладок панели стоит **над** поиском и не зависит от него: у
    раздела без поиска основание вкладок не сдвигается, и нажатие на вкладку
    не переставляет саму панель. Полоса держит постоянную высоту, а её
    собственные вкладки переносятся внутри неё, не меняя места.
  -->
  {#if tabs}
    <div class="px-2 py-1.5">
      {@render tabs()}
    </div>
  {/if}
  <!--
    Поиск — отдельная полоса постоянной высоты: у раздела с поиском она есть,
    у раздела без него её нет, но вкладки от этого не переезжают, потому что
    стоят выше.
  -->
  {#if search && showSearch}
    <div class="p-2">{@render search()}</div>
  {/if}
  <div class="flex min-h-0 flex-1 flex-col">{@render children?.()}</div>
</aside>
