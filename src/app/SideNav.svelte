<script lang="ts">
  import { t } from '@context/i18n';
  import { cn, Icon, type IconName, type ResolvedTheme } from '@context/ui';
  import logoMarkup from './context-logo.svg?raw';
  import SectionNav from './SectionNav.svelte';

  interface Props {
    projectActive: boolean;
    libraryActive: boolean;
    settingsOpen: boolean;
    settingsAlert?: boolean;
    theme: ResolvedTheme;
    collapsed: boolean;
    onProject: () => void;
    onLibrary: () => void;
    onSettings: () => void;
    onTheme: () => void;
    onToggleCollapsed: () => void;
  }

  let {
    projectActive,
    libraryActive,
    settingsOpen,
    settingsAlert = false,
    theme,
    collapsed,
    onProject,
    onLibrary,
    onSettings,
    onTheme,
    onToggleCollapsed,
  }: Props = $props();

  const themeIcon: IconName = $derived(theme === 'dark' ? 'moon' : 'sun');

  const themeTitle = $derived(
    t('app.theme.title', {
      theme: theme === 'dark' ? t('app.theme.dark') : t('app.theme.light'),
    }),
  );

  const widthClass = $derived(collapsed ? 'w-14' : 'w-52');

  const buttonClass = $derived(
    cn(
      'btn h-auto min-h-[calc(var(--spacing)*12)] min-w-0 shrink-0 items-center gap-2 py-3',
      collapsed ? 'w-full justify-center px-0' : 'w-full justify-start px-3',
    ),
  );
</script>

<aside
  class="flex h-full flex-none flex-col gap-0 border-r border-line bg-base-100 text-base-content {widthClass}"
  data-testid="side-nav"
  data-collapsed={collapsed ? 'true' : 'false'}
  style="padding-left: var(--safe-left); padding-bottom: max(calc(var(--spacing) * 3), var(--safe-bottom));"
>
  
  <div class="flex h-[var(--context-bar-height)] flex-none items-center gap-2 {collapsed ? 'justify-center' : 'px-3'}">
    <span
      class="text-primary flex size-8 shrink-0 items-center justify-center [&>svg]:size-full"
      role="img"
      aria-label={t('app.name')}
      title={t('app.name')}
      data-testid="app-name"
    >
      {@html logoMarkup}
    </span>
    {#if !collapsed}
      <span class="min-w-0 truncate role-subtitle">{t('app.name')}</span>
    {/if}
  </div>

  
  <SectionNav
    layout="sidebar"
    {projectActive}
    {libraryActive}
    {collapsed}
    {onProject}
    {onLibrary}
  />

  <div class="flex-1"></div>

  
  <div class="flex flex-col gap-0" data-testid="side-nav-actions">
    <button
      type="button"
      class="{buttonClass} btn-ghost text-base-content/70 hover:bg-hover hover:text-base-content"
      title={themeTitle}
      aria-label={t('app.theme.switch')}
      data-testid="nav-theme"
      onclick={onTheme}
    >
      <Icon name={themeIcon} class="size-[calc(var(--spacing)*4.5)] shrink-0" />
      {#if !collapsed}
        <span class="min-w-0 truncate role-subtitle">{t('app.theme.short')}</span>
      {/if}
    </button>
    <button
      type="button"
      class="{buttonClass} relative {settingsOpen
        ? 'bg-selected text-base-content hover:bg-selected'
        : 'btn-ghost text-base-content/70 hover:bg-hover hover:text-base-content'}"
      title={settingsAlert ? t('app.settings.attention') : t('app.settings')}
      aria-label={t('app.settings')}
      aria-pressed={settingsOpen}
      data-testid="nav-settings"
      onclick={onSettings}
    >
      <span class="relative flex shrink-0">
        <Icon name="gear" class="size-[calc(var(--spacing)*4.5)]" />
        {#if settingsAlert}
          <span
            class="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-error"
            aria-hidden="true"
            data-testid="settings-alert-dot"
          ></span>
        {/if}
      </span>
      {#if !collapsed}
        <span class="min-w-0 truncate role-subtitle">{t('app.settings.short')}</span>
      {/if}
    </button>
    <button
      type="button"
      class="{buttonClass} btn-ghost text-base-content/70 hover:bg-hover hover:text-base-content"
      title={collapsed ? t('app.sideNav.expand') : t('app.sideNav.collapse')}
      aria-label={collapsed ? t('app.sideNav.expand') : t('app.sideNav.collapse')}
      aria-expanded={!collapsed}
      data-testid="nav-collapse"
      onclick={onToggleCollapsed}
    >
      <Icon
        name={collapsed ? 'chevrons-right' : 'chevrons-left'}
        class="size-[calc(var(--spacing)*4.5)] shrink-0"
      />
      {#if !collapsed}
        <span class="min-w-0 truncate role-subtitle">{t('app.sideNav.collapse')}</span>
      {/if}
    </button>
  </div>
</aside>
