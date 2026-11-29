<script lang="ts">
  import { t } from '@context/i18n';
  import { Button, Icon } from '@context/ui';
  import type { ProjectTab } from './project';
  import { tabBookTitle, tabColorMark, tabCustomName, tabTooltip } from './tab-appearance';
  import { hotkeyHint } from '../hotkeys/registry';

  interface Props {
    /** Вкладки проекта: по ним считается доступность добавления. */
    tabs: ProjectTab[];
    /** Активная вкладка; `null` — открытых книг нет. */
    activeTabId: string | null;
    /** Открыта ли панель списка вкладок. */
    booksOpen: boolean;
    /** Открыта ли панель заметок. */
    notesOpen: boolean;
    /** Открыта ли панель свойств книги. */
    propertiesOpen: boolean;
    /** Режим сосредоточенного чтения. */
    focusMode?: boolean;
    /** Переключение панели списка вкладок. */
    onToggleBooks: () => void;
    /** Переключение панели заметок. */
    onToggleNotes: () => void;
    /** Переключение панели свойств книги. */
    onToggleProperties: () => void;
    /** Переключение режима сосредоточенного чтения. */
    onToggleFocus?: () => void;
    /** Открыта ли панель поиска по книге. */
    searchOpen?: boolean;
    /** Переключение поиска по книге. */
    onToggleSearch?: () => void;
    /**
     * Порядок вкладок, который получится, если отпустить перенос.
     *
     * Пока вкладку держат, номер на панели показывает будущее место — то же,
     * что уже видно в списке. `null` — переноса нет, порядок обычный.
     */
    previewOrder?: readonly string[] | null;
  }

  let {
    tabs,
    activeTabId,
    booksOpen,
    notesOpen,
    propertiesOpen,
    focusMode = false,
    onToggleBooks,
    onToggleNotes,
    onToggleProperties,
    onToggleFocus,
    searchOpen = false,
    onToggleSearch,
    previewOrder = null,
  }: Props = $props();

  /** Активная вкладка — единственная, о которой говорит панель. */
  const tab = $derived(tabs.find((item) => item.id === activeTabId) ?? null);

  /** Номер активной вкладки: её место в составе проекта.
   *
   * Во время переноса берётся из превью: номер показывает результат, который
   * получится после отпускания, а не прежнее место.
   */
  const tabNumber = $derived.by(() => {
    if (tab === null) {
      return null;
    }
    const previewIndex = previewOrder?.indexOf(tab.id) ?? -1;
    if (previewIndex >= 0) {
      return previewIndex + 1;
    }
    return tabs.findIndex((item) => item.id === tab.id) + 1;
  });

  /** Пользовательский цвет вкладки — на номере, как в списке вкладок. */
  const mark = $derived(tab ? tabColorMark(tab.color, { active: true }) : undefined);
</script>

<!--
  Панель активной вкладки: единственное место, где книга названа целиком.

  Горизонтальных вкладок в приложении нет — весь состав проекта живёт в
  панели списка слева. Здесь остаётся только активная книга: номер, иконка,
  название и путь под ним. Места в одной строке достаточно на всю ширину окна,
  поэтому путь помещается целиком, а не обрезается, как в узкой вкладке.

  Слева — открытие книги: переключатель списка вкладок и добавление новой книги.
  Это одно действие: вкладку создаёт новая книга. Справа — действия над уже
  открытой книгой: заметки, свойства и сосредоточенное чтение. Так одна активная
  вкладка открывает сразу всё пространство работы с книгой.
-->
<div
  class="flex flex-none flex-wrap items-center gap-x-2 gap-y-1 overflow-hidden bg-[var(--app-bar-strip)] px-2 large-tablet:flex-nowrap large-tablet:gap-x-3 large-tablet:px-3 [--control-surface:var(--strip-control-surface)]"
  data-testid="project-tabs"
>
  <!--
    Слева — работа с книгой: переключатель списка вкладок, заметки и свойства.
    Это действия над открытой книгой, поэтому они стоят рядом с её названием.
    Открытие новой книги живёт в панели вкладок: новую вкладку создаёт книга.
  -->
  <div class="flex flex-none items-center gap-0.5 py-2.5" data-testid="project-open-actions">
    <Button
      variant={booksOpen ? 'primary' : 'ghost'}
      size="icon"
      title={hotkeyHint('project.books', t('app.project.area.tabs'))}
      ariaLabel={t('app.project.area.tabs')}
      ariaPressed={booksOpen}
      testId="project-books-toggle"
      onclick={onToggleBooks}
    >
      <Icon name="tabs" />
    </Button>
    <Button
      variant={notesOpen ? 'primary' : 'ghost'}
      size="icon"
      title={hotkeyHint('project.notes', t('app.project.area.notes'))}
      ariaLabel={t('app.project.area.notes')}
      testId="project-notes-toggle"
      ariaPressed={notesOpen}
      onclick={onToggleNotes}
    >
      <Icon name="note" />
    </Button>
    <Button
      variant={propertiesOpen ? 'primary' : 'ghost'}
      size="icon"
      title={hotkeyHint('project.properties', t('app.project.area.properties'))}
      ariaLabel={t('app.project.area.properties')}
      testId="project-properties-toggle"
      ariaPressed={propertiesOpen}
      onclick={onToggleProperties}
    >
      <Icon name="book" />
    </Button>
    <!--
      Поиск по книге стоит сразу за её панелями: это действие над открытой
      книгой, поэтому оно в одном ряду с вкладками, заметками и свойствами.
    -->
    {#if onToggleSearch}
      <Button
        size="icon"
        variant={searchOpen ? 'primary' : 'ghost'}
        title={hotkeyHint('reader.search', t('app.reader.searchShort'))}
        ariaLabel={t('app.reader.searchShort')}
        ariaPressed={searchOpen}
        testId="reader-search-toggle"
        onclick={onToggleSearch}
      >
        <Icon name="search" />
      </Button>
    {/if}
  </div>

  {#if tab}
    <!--
      Активная вкладка — не отдельная плашка внутри панели, а её собственная
      секция: заливка идёт от края до края по высоте панели, поля дают воздух
      содержимому, а не уменьшают его. Поэтому две строки подписи не растягивают
      панель: место занимает сама секция, а не её внешние отступы.
      Цвет вкладки остаётся на номере.
    -->
    <div
      class="flex min-w-0 flex-1 items-center gap-2 self-stretch bg-[var(--tab-active-surface)] px-2 text-[var(--tab-active-foreground)] large-tablet:px-3"
      style={mark ? `--tab-mark-fill: ${mark.fill}; --tab-mark-ink: ${mark.ink};` : ''}
      data-testid="project-active-tab"
    >
      <!--
        Номер стоит первым и несёт пользовательский цвет вкладки: он тот же, что
        в списке слева, поэтому книгу узнают по одному признаку в обоих местах.
      -->
      <span
        class="flex size-[calc(var(--spacing)*7)] shrink-0 items-center justify-center text-sm font-semibold tabular-nums {tab.color
          ? 'rounded-[calc(var(--radius)*0.5)] bg-[var(--tab-mark-fill)] text-[var(--tab-mark-ink)]'
          : 'opacity-60'}"
        data-testid="project-tab-number"
        >{tabNumber}</span
      >
      <!--
        Иконка, название книги и своё имя стоят в одном столбце: иконка в
        строке книги, имя ниже — без отступа слева, от того же края.
      -->
      <span
        class="flex min-w-0 flex-1 flex-col gap-0.5"
        title={tabTooltip(tab)}
        data-testid="project-active-title"
      >
        <span class="flex min-w-0 items-center gap-1.5">
          {#if tab.icon}
            <Icon name={tab.icon} class="size-4 shrink-0" />
          {/if}
          <span class="min-w-0 truncate role-subtitle" data-testid="project-tab"
            >{tabBookTitle(tab)}</span
          >
        </span>
        {#if tabCustomName(tab)}
          <span class="min-w-0 truncate role-caption" data-testid="project-tab-name"
            >{tabCustomName(tab)}</span
          >
        {/if}
      </span>
    </div>
  {:else}
    <div class="min-w-0 flex-1"></div>
  {/if}

  <!--
    Действия над активной книгой. Панели и сосредоточенное чтение стоят одним
    рядом справа: состав панели от их состояния не меняется, поэтому нажатие не
    сдвигает соседние кнопки. Добавление сюда не входит — оно открывает новую
    книгу, а не действует на текущую.
  -->
  <div
    class="ml-auto flex flex-none items-center gap-0.5 py-2.5 large-tablet:ml-0"
    data-testid="project-tabs-actions"
  >
    {#if onToggleFocus}
      <Button
        variant={focusMode ? 'primary' : 'ghost'}
        size="icon"
        title={hotkeyHint(
          'project.focus',
          focusMode ? t('app.project.area.focusExit') : t('app.project.area.focus'),
        )}
        ariaLabel={focusMode ? t('app.project.area.focusExit') : t('app.project.area.focus')}
        ariaPressed={focusMode}
        testId="project-focus-toggle"
        onclick={onToggleFocus}
      >
        <Icon name="focus" />
      </Button>
    {/if}

  </div>
</div>
