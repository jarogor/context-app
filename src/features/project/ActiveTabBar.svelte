<script lang="ts">
  import { t } from '@context/i18n';
  import { Button, Icon, type IconName } from '@context/ui';
  import type { MessageKey } from '@context/i18n';
  import type { ProjectLayout, ProjectTab } from './project';
  import { tabBookTitle, tabColorMark, tabCustomName, tabTooltip } from './tab-appearance';
  import { hotkeyHint } from '../hotkeys/registry';

  /**
   * Шапка открытого проекта.
   *
   * Единственная строка контекста: возврат к списку, раздел и имя проекта,
   * активная вкладка и кнопки панелей. Панели принадлежат проекту, поэтому их
   * переключатели стоят здесь, а не в отдельной полосе над книгой.
   *
   * Активная вкладка остаётся в шапке: при нескольких панелях чтения нужно
   * видеть, какая книга сейчас главная, и её номер — тот же, что в списке
   * вкладок.
   */
  interface Props {
    /** Имя открытого проекта; `null` — проект не выбран. */
    projectName: string | null;
    /** Показывать ли кнопку панели проектов: на широком окне панель постоянна. */
    projectsToggle?: boolean;
    /** Открыта ли панель проектов (на узком окне). */
    projectsOpen?: boolean;
    /** Переключение панели проектов на узком окне. */
    onToggleProjects?: () => void;
    /** Вкладки проекта: по ним считается номер активной. */
    tabs: ProjectTab[];
    /** Активная вкладка; `null` — открытых книг нет. */
    activeTabId: string | null;
    /** Открыта ли панель списка вкладок. */
    booksOpen: boolean;
    /** Открыта ли панель заметок. */
    notesOpen: boolean;
    /** Открыта ли панель свойств книги. */
    propertiesOpen: boolean;
    /** Открыта ли панель поиска по книге. */
    searchOpen?: boolean;
    /** Раскладка областей чтения проекта. */
    layout?: ProjectLayout;
    /** Смена раскладки областей чтения. */
    onChangeLayout?: (layout: ProjectLayout) => void;
    /** Режим сосредоточенного чтения. */
    focusMode?: boolean;
    /** Переключение панели списка вкладок. */
    onToggleBooks: () => void;
    /** Переключение панели заметок. */
    onToggleNotes: () => void;
    /** Переключение панели свойств книги. */
    onToggleProperties: () => void;
    /** Переключение поиска по книге. */
    onToggleSearch?: () => void;
    /** Переключение режима сосредоточенного чтения. */
    onToggleFocus?: () => void;
    /**
     * Порядок вкладок, который получится, если отпустить перенос.
     *
     * Пока вкладку держат, номер в шапке показывает будущее место — то же, что
     * уже видно в списке. `null` — переноса нет, порядок обычный.
     */
    previewOrder?: readonly string[] | null;
  }

  let {
    projectName,
    projectsToggle = false,
    projectsOpen = false,
    onToggleProjects,
    tabs,
    activeTabId,
    booksOpen,
    notesOpen,
    propertiesOpen,
    searchOpen = false,
    layout = 'single',
    onChangeLayout,
    focusMode = false,
    onToggleBooks,
    onToggleNotes,
    onToggleProperties,
    onToggleSearch,
    onToggleFocus,
    previewOrder = null,
  }: Props = $props();

  /** Активная вкладка — единственная, о которой говорит шапка. */
  const tab = $derived(tabs.find((item) => item.id === activeTabId) ?? null);

  /** Номер активной вкладки в составе проекта. */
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

  /** Кнопки раскладки: порядок и подписи постоянны. */
  const LAYOUT_BUTTONS: { layout: ProjectLayout; icon: IconName; label: MessageKey }[] = [
    { layout: 'single', icon: 'pane', label: 'app.project.layout.single' },
    { layout: 'columns', icon: 'columns', label: 'app.project.layout.columns' },
    { layout: 'rows', icon: 'rows', label: 'app.project.layout.rows' },
    { layout: 'grid', icon: 'grid', label: 'app.project.layout.grid' },
  ];
</script>

<!--
  Шапка проекта — одна строка: возврат, раздел с именем проекта, активная
  вкладка, кнопки панелей и сосредоточенное чтение. Кнопки не меняют соседей:
  состав ряда постоянен, поэтому нажатие ничего не сдвигает.
-->
<div
  class="flex h-[var(--context-bar-height)] flex-none flex-wrap items-center gap-x-2 gap-y-1 overflow-hidden bg-[var(--app-bar-strip)] px-2 large-tablet:flex-nowrap large-tablet:gap-x-3 large-tablet:px-3 [--control-surface:var(--strip-control-surface)] [--panel-key-surface:var(--app-bar-strip)] max-large-tablet:grid max-large-tablet:h-[calc(var(--context-bar-height)*2)] max-large-tablet:grid-cols-[auto_1fr_auto] max-large-tablet:grid-rows-2 max-large-tablet:gap-y-0 max-large-tablet:content-start"
  data-testid="project-tabs"
>
  {#if projectsToggle}
    <Button
      variant="panel"
      class="h-auto -ml-2 self-stretch px-3 tablet:px-6 large-tablet:-ml-3 max-large-tablet:col-start-1 max-large-tablet:row-start-1"
      title={t('app.project.area.panel')}
      ariaLabel={t('app.project.area.panel')}
      ariaPressed={projectsOpen}
      testId="project-rail-toggle"
      onclick={() => onToggleProjects?.()}
    >
      <Icon name="project" />
    </Button>
  {/if}

  <!--
    Полоса одна и при открытом проекте, и без него: меняется только содержимое
    справа. Без проекта здесь стоит название раздела — то же место, где у
    открытого проекта стоят его имя и вкладка.
  -->
  {#if projectName === null}
    <span
      class="flex min-w-0 shrink-0 items-center gap-1.5 max-large-tablet:col-start-2 max-large-tablet:row-start-1"
    >
      <span class="min-w-0 truncate role-subtitle" data-testid="project-header-name">
        {t('app.project.switcher.title')}
      </span>
    </span>
  {:else}
  <span
    class="flex min-w-0 shrink-0 items-center gap-1.5 max-large-tablet:col-start-2 max-large-tablet:row-start-1 max-large-tablet:shrink"
    title={projectName}
  >
    <span class="role-caption text-[var(--muted-foreground)]">
      {t('app.section.project')}
    </span>
    <span class="role-caption text-[var(--muted-foreground)]" aria-hidden="true">·</span>
    <span class="min-w-0 max-w-[14rem] truncate role-subtitle" data-testid="project-header-name">
      {projectName}
    </span>
  </span>
  {/if}

  {#if projectName !== null}
  <!--
    Панели проекта: вкладки, заметки, книга и поиск. Порядок постоянен, поэтому
    нажатие не переставляет соседей.
  -->
  <div
    class="flex flex-none items-center gap-0.5 py-2.5 max-large-tablet:col-start-1 max-large-tablet:row-start-2"
    data-testid="project-open-actions"
  >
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
      ariaPressed={notesOpen}
      testId="project-notes-toggle"
      onclick={onToggleNotes}
    >
      <Icon name="note" />
    </Button>
    <Button
      variant={propertiesOpen ? 'primary' : 'ghost'}
      size="icon"
      title={hotkeyHint('project.properties', t('app.project.area.properties'))}
      ariaLabel={t('app.project.area.properties')}
      ariaPressed={propertiesOpen}
      testId="project-properties-toggle"
      onclick={onToggleProperties}
    >
      <Icon name="book" />
    </Button>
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
  {/if}

  <!--
    Раскладка областей чтения: одна, рядом, друг под другом, сетка 2×2. Кнопки
    стоят постоянным рядом, поэтому основание под ними не сдвигается.
  -->
  {#if projectName !== null && onChangeLayout}
    <div
      class="flex flex-none items-center gap-0.5 py-2.5 max-large-tablet:hidden"
      data-testid="project-layout"
    >
      {#each LAYOUT_BUTTONS as item (item.layout)}
        <Button
          variant={layout === item.layout ? 'primary' : 'ghost'}
          size="icon"
          title={t(item.label)}
          ariaLabel={t(item.label)}
          ariaPressed={layout === item.layout}
          testId="project-layout-{item.layout}"
          onclick={() => onChangeLayout(item.layout)}
        >
          <Icon name={item.icon} />
        </Button>
      {/each}
    </div>
  {/if}

  {#if projectName === null}
    <div class="min-w-0 flex-1"></div>
  {:else if tab}
    <!--
      Активная вкладка: номер с цветом вкладки, название книги и своё имя.
      На широком окне заливка идёт от края до края по высоте шапки; на узком
      вкладка переносится отдельной полосой под кнопками — иначе шапка занимала
      бы две строки и отнимала у книги место на телефоне.
    -->
    <div
      class="flex min-w-0 flex-1 items-center gap-2 self-stretch bg-[var(--tab-active-surface)] px-2 text-[var(--tab-active-foreground)] large-tablet:px-3 max-large-tablet:col-span-2 max-large-tablet:col-start-2 max-large-tablet:row-start-2 max-large-tablet:min-h-10"
      style={mark ? `--tab-mark-fill: ${mark.fill}; --tab-mark-ink: ${mark.ink};` : ''}
      data-testid="project-active-tab"
    >
      <span
        class="flex size-[calc(var(--spacing)*7)] shrink-0 items-center justify-center text-sm font-semibold tabular-nums {tab.color
          ? 'rounded-[calc(var(--radius)*0.5)] bg-[var(--tab-mark-fill)] text-[var(--tab-mark-ink)]'
          : 'opacity-60'}"
        data-testid="project-tab-number"
        >{tabNumber}</span
      >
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
    Сосредоточенное чтение — режим над всем проектом, поэтому он стоит в конце
    ряда и не смешивается с кнопками панелей.
  -->
  <div
    class="ml-auto flex flex-none items-center gap-0.5 py-2.5 large-tablet:ml-0 max-large-tablet:col-start-3 max-large-tablet:row-start-1 max-large-tablet:ml-0"
    data-testid="project-tabs-actions"
  >
    {#if projectName !== null && onToggleFocus}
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
