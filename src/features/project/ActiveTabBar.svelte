<script lang="ts">
  import { t } from '@context/i18n';
  import { Button, Icon, type IconName } from '@context/ui';
  import { hotkeyHint } from '../hotkeys/registry';

  interface Props {
    projectName: string | null;
    projectIcon?: IconName;
    projectColor?: string;
    onOpenProjects: () => void;
    booksOpen: boolean;
    notesOpen: boolean;
    propertiesOpen: boolean;
    searchOpen?: boolean;
    focusMode?: boolean;
    onToggleBooks: () => void;
    onToggleNotes: () => void;
    onToggleProperties: () => void;
    onToggleSearch?: () => void;
    onToggleFocus?: () => void;
  }

  let {
    projectName,
    projectIcon,
    projectColor,
    onOpenProjects,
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


<div
  class="flex h-[var(--context-bar-height)] flex-none flex-wrap items-center gap-x-2 gap-y-1 overflow-hidden border-b border-line px-2 large-tablet:flex-nowrap large-tablet:gap-x-3 tablet:gap-x-4 max-large-tablet:grid max-large-tablet:h-[calc(var(--context-bar-height)*2)] max-large-tablet:grid-cols-[auto_1fr_auto] max-large-tablet:grid-rows-2 max-large-tablet:gap-y-0 max-large-tablet:content-start {focusMode
    ? 'max-large-tablet:h-[var(--context-bar-height)] max-large-tablet:grid-rows-1'
    : ''}"
  data-testid="project-tabs"
>
  
  {#if projectName === null}
    <span
      class="flex min-w-0 shrink-0 items-center gap-0.5 py-2.5 max-large-tablet:col-start-1 max-large-tablet:row-start-1"
    >
      <Button
        variant="ghost"
        class="h-auto min-h-0 max-w-full gap-1.5 rounded-full px-2 py-1"
        title={t('app.project.switcher.title')}
        ariaLabel={t('app.project.switcher.open')}
        testId="project-switcher-open"
        onclick={onOpenProjects}
      >
        <Icon name="project" class="size-[calc(var(--spacing)*4)] shrink-0" />
        <span
          class="min-w-0 truncate role-subtitle text-base-content"
          data-testid="project-header-name"
        >
          {t('app.project.switcher.title')}
        </span>
      </Button>
    </span>
    <div class="min-w-0 flex-1"></div>
  {/if}

  {#if projectName !== null && !focusMode}
  
  <div
    class="flex flex-none items-center gap-0 py-2.5 max-large-tablet:col-start-1 max-large-tablet:row-start-2"
    data-testid="project-open-actions"
  >
    <Button
      variant={booksOpen ? 'selected' : 'ghost'}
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
    
    <span
      class="flex min-w-0 shrink-0 items-center gap-0.5 py-2.5 max-large-tablet:col-start-2 max-large-tablet:row-start-1 max-large-tablet:shrink"
      data-testid="project-header"
    >
      <Button
        variant="ghost"
        class="h-auto min-h-0 max-w-full gap-1.5 rounded-full px-2 py-1"
        title={projectName}
        ariaLabel={t('app.project.switcher.open')}
        testId="project-switcher-open"
        onclick={onOpenProjects}
      >
        <Icon
          name={projectIcon ?? 'project'}
          class="size-[calc(var(--spacing)*4)] shrink-0"
          style={projectColor ? `color: ${projectColor}` : undefined}
        />
        <span
          class="min-w-0 max-w-[14rem] truncate role-subtitle text-base-content"
          data-testid="project-header-name"
        >
          {projectName}
        </span>
      </Button>
    </span>
    
    <div class="min-w-0 flex-1 max-large-tablet:hidden"></div>
  {/if}

  {#if projectName !== null}
  
  <div
    class="ml-auto flex flex-none items-center gap-0 py-2.5 large-tablet:ml-0 max-large-tablet:col-start-3 max-large-tablet:row-start-1 max-large-tablet:ml-0"
    data-testid="project-tabs-actions"
  >
    {#if !focusMode}
      <Button
        variant={notesOpen ? 'selected' : 'ghost'}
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
        variant={propertiesOpen ? 'selected' : 'ghost'}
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
          variant={searchOpen ? 'selected' : 'ghost'}
          title={hotkeyHint('reader.search', t('app.reader.searchShort'))}
          ariaLabel={t('app.reader.searchShort')}
          ariaPressed={searchOpen}
          testId="reader-search-toggle"
          onclick={onToggleSearch}
        >
          <Icon name="search" />
        </Button>
      {/if}
    {/if}
    {#if onToggleFocus}
      
      <Button
        variant={focusMode ? 'selected' : 'ghost'}
        size="icon"
        title={hotkeyHint(
          'project.focus',
          focusMode ? t('app.project.area.focusExit') : t('app.project.area.focus'),
        )}
        ariaLabel={focusMode ? t('app.project.area.focusExit') : t('app.project.area.focus')}
        ariaPressed={focusMode}
        testId={focusMode ? 'project-focus-exit' : 'project-focus-toggle'}
        onclick={onToggleFocus}
      >
        <Icon name="focus" />
      </Button>
    {/if}
  </div>
  {/if}
</div>
