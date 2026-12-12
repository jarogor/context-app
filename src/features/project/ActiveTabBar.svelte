<script lang="ts">
  import { t } from '@context/i18n';
  import { Button, Icon } from '@context/ui';
  import { hotkeyHint } from '../hotkeys/registry';

  /**
   * Шапка открытого проекта.
   *
   * Единственная строка контекста. Слева — панель проектов, список вкладок и
   * название проекта; справа — действия над книгой: заметки, свойства, поиск и
   * сосредоточенное чтение. Название книги в шапке не повторяется: оно живёт
   * полосой внутри области чтения. Раскладка областей тоже не здесь: её кнопки
   * стоят в нижней полосе проекта, рядом с самими областями.
   */
  interface Props {
    /** Имя открытого проекта; `null` — проект не выбран. */
    projectName: string | null;
    /** Открыть список проектов (нажатие на название или на кнопку свойств). */
    onOpenProjects: () => void;
    /** Открыть свойства текущего проекта. */
    onOpenProjectProperties?: () => void;
    /** Открыта ли полоса списка вкладок. */
    booksOpen: boolean;
    /** Открыта ли панель заметок. */
    notesOpen: boolean;
    /** Открыта ли панель свойств книги. */
    propertiesOpen: boolean;
    /** Открыта ли панель поиска по книге. */
    searchOpen?: boolean;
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
    onOpenProjects,
    onOpenProjectProperties,
    booksOpen,
    notesOpen,
    propertiesOpen,
    searchOpen = false,
    focusMode = false,
    onToggleBooks,
    onToggleNotes,
    onToggleProperties,
    onToggleSearch,
    onToggleFocus,
  }: Props = $props();
</script>

<!--
  Шапка проекта — одна строка: название проекта, вкладки, действия над книгой и
  сосредоточенное чтение. Список проектов открывается нажатием на название:
  постоянной панели нет, и шапка остаётся единственным местом, где проект
  выбирают. Кнопки не меняют соседей: состав ряда постоянен, поэтому нажатие
  ничего не сдвигает.
-->
<div
  class="flex h-[var(--context-bar-height)] flex-none flex-wrap items-center gap-x-2 gap-y-1 overflow-hidden bg-[var(--panel)] px-2 large-tablet:flex-nowrap large-tablet:gap-x-3 large-tablet:px-3 [--control-surface:var(--strip-control-surface)] max-large-tablet:grid max-large-tablet:h-[calc(var(--context-bar-height)*2)] max-large-tablet:grid-cols-[auto_1fr_auto] max-large-tablet:grid-rows-2 max-large-tablet:gap-y-0 max-large-tablet:content-start"
  data-testid="project-tabs"
>
  <!--
    Без проекта полоса называет раздел на месте имени проекта. Название —
    всегда клавиша: нажатие открывает список проектов, и без проекта это
    единственный путь к выбору.
  -->
  {#if projectName === null}
    <span
      class="flex min-w-0 shrink-0 items-center gap-0.5 py-2.5 max-large-tablet:col-start-1 max-large-tablet:row-start-1"
    >
      <Button
        variant="panel"
        class="h-auto min-h-0 max-w-full gap-1.5 rounded-[var(--radius)] px-2 py-1"
        title={t('app.project.switcher.title')}
        ariaLabel={t('app.project.switcher.open')}
        testId="project-switcher-open"
        onclick={onOpenProjects}
      >
        <Icon name="project" class="size-[calc(var(--spacing)*4)] shrink-0" />
        <span class="min-w-0 truncate role-subtitle" data-testid="project-header-name">
          {t('app.project.switcher.title')}
        </span>
      </Button>
    </span>
    <div class="min-w-0 flex-1"></div>
  {/if}

  {#if projectName !== null}
  <!--
    Слева в шапке — кнопка списка вкладок. Порядок постоянен, поэтому нажатие
    не переставляет соседей.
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

  {#if projectName !== null}
    <!--
      Название проекта — клавиша списка проектов: так выглядит и библиотека в
      своей шапке, и выбор проекта всегда под рукой. Рядом кнопка свойств: она
      открывает тот же список сразу на свойствах текущего проекта.
    -->
    <span
      class="flex min-w-0 shrink-0 items-center gap-0.5 py-2.5 max-large-tablet:col-start-2 max-large-tablet:row-start-1 max-large-tablet:shrink"
      data-testid="project-header"
    >
      <Button
        variant="panel"
        class="h-auto min-h-0 max-w-full gap-1.5 rounded-[var(--radius)] px-2 py-1"
        title={projectName}
        ariaLabel={t('app.project.switcher.open')}
        testId="project-switcher-open"
        onclick={onOpenProjects}
      >
        <span
          class="min-w-0 max-w-[14rem] truncate role-subtitle"
          data-testid="project-header-name"
        >
          {projectName}
        </span>
      </Button>
      {#if onOpenProjectProperties}
        <Button
          variant="ghost"
          size="icon"
          class="size-7 [&_svg]:size-4"
          title={t('app.project.properties')}
          ariaLabel={t('app.project.properties')}
          testId="project-properties-show"
          onclick={onOpenProjectProperties}
        >
          <Icon name="info" />
        </Button>
      {/if}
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
