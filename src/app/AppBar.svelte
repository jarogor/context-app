<script lang="ts">
  import type { Snippet } from 'svelte';
  import { t } from '@context/i18n';
  import { Button, Icon, type IconName } from '@context/ui';
  import logoMarkup from './context-logo.svg?raw';

  /**
   * Верхняя панель приложения — строка контекста.
   *
   * На десктопе несёт только контекст: где находится пользователь и что
   * выбрано (раздел или имя открытого проекта). Разделы, тема и
   * настройки живут в левом меню, поэтому шапка не повторяет навигацию.
   *
   * На телефоне меню нет — там шапка остаётся прежней: знак приложения, контекст
   * и нижняя навигация с разделами и служебными действиями.
   */
  interface Props {
    /** Название раздела: где находится пользователь. */
    section: string;
    /** Имя выбранного объекта раздела (проект, библиотека), либо `null`. */
    selection: string | null;
    /** Уточнение выбора после его имени (открытая книга), либо `null`. */
    detail?: string | null;
    /**
     * Первая часть — название раздела, а не имя выбранного объекта. На узком
     * окне раздел не нужен (его показывают иконки меню), а имя библиотеки нужно
     * и там: оно уточняет открытую книгу.
     */
    sectionIsContext?: boolean;
    /** Узкое окно: шапка несёт знак приложения и подписи. */
    mobile: boolean;
    /** Иконка названного объекта (библиотеки): знак её оформления. */
    sectionIcon?: IconName;
    /** Цвет значка названного объекта: насыщенный образец его палитры. */
    sectionColor?: string;
    /** Действие названия объекта (открывает его список). */
    onSection?: () => void;
    /** Подсказка названия-действия. */
    sectionActionLabel?: string;
    /** Действие кнопки свойств рядом с названием (открывает свойства объекта). */
    onSectionDetails?: () => void;
    /** Подсказка кнопки свойств. */
    sectionDetailsLabel?: string;
    /** Кнопка возврата раздела: шапка — единственное место выхода к списку. */
    leading?: Snippet;
    /** Действия раздела справа: переключение вида, режимы. */
    trailing?: Snippet;
  }

  let {
    section,
    selection,
    detail = null,
    sectionIsContext = true,
    mobile,
    sectionIcon,
    sectionColor,
    onSection,
    sectionActionLabel,
    onSectionDetails,
    sectionDetailsLabel,
    leading,
    trailing,
  }: Props = $props();

  /** Подсказка навигационного текста: полный путь к выбранному объекту. */
  const contextTitle = $derived(
    selection
      ? `${section}${t('app.context.separator')}${selection}${detail ? `${t('app.context.separator')}${detail}` : ''}`
      : section,
  );
</script>

<header
  class="flex min-h-[var(--context-bar-height)] flex-none items-center gap-2 bg-[var(--panel)] px-3 tablet:gap-4 tablet:px-6"
  style="padding-top: var(--safe-top);"
  data-testid="app-bar"
>
  <!--
    Знак приложения — логотип из файла `context-logo.svg`. Знак стоит в шапке
    один, без подписи рядом: настоящее имя остаётся доступным именем элемента,
    его читают экранные дикторы, и оно попадает в подсказку.

    Логотип вставляется разметкой, а не картинкой: его контуры рисуются
    `currentColor` и берут цвет активной темы (`--primary`), поэтому знак
    согласован с выделением раздела и виден на светлой и тёмной стороне. Размер
    задан в `rem` (2rem) и остаётся меньше высоты шапки, поэтому знак
    заметный, но высоту шапки не меняет.
  -->
  {#if mobile}
    <span
      class="text-[var(--primary)] flex size-8 shrink-0 items-center justify-center [&>svg]:size-full"
      data-testid="app-name"
      role="img"
      aria-label={t('app.name')}
      title={t('app.name')}
    >
      {@html logoMarkup}
    </span>
  {/if}
  <!--
    Кнопка возврата раздела. Стоит перед названием вровень с левым краем
    шапки: возврат — действие над разделом, поэтому он стоит там же, где
    называется раздел, а не в полосе управления содержимого. На узком окне
    кнопка остаётся: без неё к списку из книги не выйти.
  -->
  {#if leading}
    <span class="-ml-3 flex shrink-0 items-stretch self-stretch tablet:-ml-6" data-testid="app-bar-leading">
      {@render leading()}
    </span>
  {/if}
  <!--
    Навигационный текст. На узком окне (телефон, планшет) остаётся только имя
    выбранного объекта: название раздела уже показано меню-иконками, и «Рабочее
    место · foo» занимало бы место без пользы. На широком окне показывается и
    раздел, и выбор — шапка остаётся единственным местом, где это видно.
  -->
  {#if onSection}
    <!--
      Название выбранного объекта — клавиша шапки: значок в его цвете и
      пользовательское имя. Значок просто окрашен цветом записи, без плашки:
      плашка спорила с полосой шапки, а цветом иконку видно так же, как значок
      свойств в списке. Нажатие открывает список объектов — так же выглядит
      название проекта в его шапке, и выбор всегда под рукой. Рядом — кнопка
      свойств: она открывает тот же список сразу на свойствах текущего объекта.
      Открытая книга уточняет название после него.
    -->
    <span
      class="flex min-w-0 items-center gap-1 role-caption text-[var(--muted-foreground)]"
      data-testid="app-context"
      title={contextTitle}
    >
      <Button
        variant="panel"
        class="h-auto min-h-0 max-w-full gap-1.5 rounded-[var(--radius)] px-2 py-1"
        title={section}
        ariaLabel={sectionActionLabel ?? section}
        testId="app-context-name"
        onclick={onSection}
      >
        <Icon
          name={sectionIcon ?? 'library'}
          class="size-[calc(var(--spacing)*4)] shrink-0"
          style={sectionColor ? `color: ${sectionColor}` : undefined}
        />
        <span class="min-w-0 truncate role-subtitle text-[var(--foreground)]">{section}</span>
      </Button>
      {#if onSectionDetails}
        <Button
          variant="ghost"
          size="icon"
          class="size-7 [&_svg]:size-4"
          title={sectionDetailsLabel}
          ariaLabel={sectionDetailsLabel}
          testId="app-context-details"
          onclick={onSectionDetails}
        >
          <Icon name="info" />
        </Button>
      {/if}
      {#if selection}
        {t('app.context.separator')}<span class="min-w-0 truncate font-semibold">{selection}</span>
      {/if}
    </span>
  {:else}
    <span
      class="min-w-0 truncate role-caption text-[var(--muted-foreground)] {leading ? '' : 'max-tablet:ml-4'}"
      data-testid="app-context"
      title={contextTitle}
    >
      {#if mobile && selection && sectionIsContext}
        <span class="font-semibold">{selection}</span>{#if detail}{t('app.context.separator')}{detail}{/if}
      {:else if mobile && !selection && sectionIsContext}
        {section}
      {:else}
        {section}{#if selection}{t('app.context.separator')}<span class="font-semibold">{selection}</span>{/if}{#if detail}{t('app.context.separator')}{detail}{/if}
      {/if}
    </span>
  {/if}

  <!--
    Действия раздела — справа: переключение вида библиотек и подборок. Они
    относятся ко всему разделу, поэтому стоят в шапке, а не в полосе списка.
  -->
  {#if trailing}
    <div class="ml-auto flex shrink-0 items-center gap-1">
      {@render trailing()}
    </div>
  {/if}


</header>
