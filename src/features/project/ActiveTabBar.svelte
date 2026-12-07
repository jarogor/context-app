<script lang="ts">
  import { t } from '@context/i18n';
  import { Button, Icon, type IconName } from '@context/ui';
  import type { MessageKey } from '@context/i18n';
  import type { ProjectLayout } from './project';
  import { hotkeyHint } from '../hotkeys/registry';

  /**
   * Шапка открытого проекта.
   *
   * Единственная строка контекста. Слева — панель проектов, список вкладок,
   * режимы показа и название проекта; справа — действия над книгой: заметки,
   * свойства, поиск и сосредоточенное чтение. Название книги в шапке не
   * повторяется: оно живёт полосой внутри области чтения и там же остаётся в
   * одиночном режиме.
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
  }

  let {
    projectName,
    projectsToggle = false,
    projectsOpen = false,
    onToggleProjects,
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
  }: Props = $props();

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
  class="flex h-[var(--context-bar-height)] flex-none flex-wrap items-center gap-x-2 gap-y-1 overflow-hidden bg-[var(--app-bar-strip)] px-2 large-tablet:flex-nowrap large-tablet:gap-x-3 large-tablet:px-3 [--control-surface:var(--strip-control-surface)] max-large-tablet:grid max-large-tablet:h-[calc(var(--context-bar-height)*2)] max-large-tablet:grid-cols-[auto_1fr_auto] max-large-tablet:grid-rows-2 max-large-tablet:gap-y-0 max-large-tablet:content-start"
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
    Без проекта полоса называет раздел на месте имени проекта. С открытым
    проектом имя стоит после режимов показа: слева — панель проектов, вкладки,
    режимы, затем название проекта, справа — действия над книгой.
  -->
  {#if projectName === null}
    <span
      class="flex min-w-0 shrink-0 items-center gap-1.5 max-large-tablet:col-start-2 max-large-tablet:row-start-1"
    >
      <span class="min-w-0 truncate role-subtitle" data-testid="project-header-name">
        {t('app.project.switcher.title')}
      </span>
    </span>
    <div class="min-w-0 flex-1"></div>
  {/if}

  {#if projectName !== null}
  <!--
    Слева после панели проектов — состав проекта и раскладка: кнопка списка
    вкладок, затем режимы показа. Порядок постоянен, поэтому нажатие не
    переставляет соседей.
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

  {#if projectName !== null}
    <!--
      Название проекта стоит после режимов показа: слева ряд
      «панель проектов → вкладки → режимы → имя проекта».
    -->
    <span
      class="flex min-w-0 shrink-0 items-center gap-1.5 max-large-tablet:col-start-2 max-large-tablet:row-start-1 max-large-tablet:shrink"
      title={projectName}
    >
      <span class="min-w-0 max-w-[14rem] truncate role-subtitle" data-testid="project-header-name">
        {projectName}
      </span>
    </span>
    <!-- Растягивающийся промежуток: действия над книгой прижаты к правому краю. -->
    <div class="min-w-0 flex-1 max-large-tablet:hidden"></div>
  {/if}

  {#if projectName !== null}
  <!--
    Правый край шапки — всё про книгу: заметки, свойства, поиск и
    сосредоточенное чтение. Шапка стоит над областью чтения, поэтому действия
    над книгой собраны рядом с ней. Название вкладки в шапке не повторяется: оно
    живёт полосой внутри области чтения.
  -->
  <div
    class="ml-auto flex flex-none items-center gap-0.5 py-2.5 large-tablet:ml-0 max-large-tablet:col-start-3 max-large-tablet:row-start-1 max-large-tablet:ml-0"
    data-testid="project-tabs-actions"
  >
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
  {/if}
</div>
