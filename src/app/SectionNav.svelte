<script lang="ts">
  import { Icon, type IconName } from '@context/ui';
  import { t } from '@context/i18n';

  interface Props {
    projectActive: boolean;
    libraryActive: boolean;
    notesActive: boolean;
    settingsOpen?: boolean;
    settingsAlert?: boolean;
    theme?: 'light' | 'dark';
    mobile?: boolean;
    layout?: 'tabs' | 'mobile' | 'sidebar';
    collapsed?: boolean;
    onProject: () => void;
    onLibrary: () => void;
    onNotes: () => void;
    onSettings?: () => void;
    onTheme?: () => void;
    class?: string;
  }

  let {
    projectActive,
    libraryActive,
    notesActive,
    settingsOpen = false,
    settingsAlert = false,
    theme = 'light',
    mobile,
    layout = mobile === true ? 'mobile' : 'tabs',
    collapsed = false,
    onProject,
    onLibrary,
    onNotes,
    onSettings,
    onTheme,
    class: className = '',
  }: Props = $props();

  const sections: Array<{ id: string; label: string; short: string; icon: IconName; active: boolean }> =
    $derived([
      {
        id: 'project',
        label: t('app.section.project'),
        short: t('app.section.project.short'),
        icon: 'project',
        active: projectActive,
      },
      {
        id: 'library',
        label: t('app.section.library'),
        short: t('app.section.library.short'),
        icon: 'library',
        active: libraryActive,
      },
      {
        id: 'notes',
        label: t('app.section.notes'),
        short: t('app.section.notes.short'),
        icon: 'note',
        active: notesActive,
      },
    ]);

  const themeIcon: IconName = $derived(theme === 'dark' ? 'moon' : 'sun');

  const themeLabel = $derived(
    t('app.theme.title', {
      theme: theme === 'dark' ? t('app.theme.dark') : t('app.theme.light'),
    }),
  );

  function selectSection(id: string) {
    if (id === 'project') {
      onProject();
    } else if (id === 'library') {
      onLibrary();
    } else if (id === 'notes') {
      onNotes();
    }
  }
</script>

{#snippet sidebarItem(item: { id: string; label: string; icon: IconName; active: boolean })}
  
  <button
    type="button"
    class="btn min-w-0 shrink-0 items-center justify-start gap-2 px-2 {collapsed
      ? 'w-10 justify-center self-center px-0'
      : 'w-full'} {item.active ? 'btn-primary' : 'btn-ghost text-base-content/70 hover:bg-base-content/10 hover:text-base-content'}"
    aria-pressed={item.active}
    aria-label={item.label}
    title={item.label}
    data-testid={`nav-${item.id}`}
    onclick={() => selectSection(item.id)}
  >
    <Icon name={item.icon} class="size-[calc(var(--spacing)*4.5)] shrink-0" />
    {#if !collapsed}
      <span class="min-w-0 truncate role-subtitle">{item.label}</span>
    {/if}
  </button>
{/snippet}

{#snippet sectionTab(item: { id: string; label: string; icon: IconName; active: boolean })}
  
  <button
    type="button"
    class="btn min-w-0 shrink items-center gap-2 px-2 tablet:px-3 {item.active
 ? 'btn-primary'
 : 'btn-ghost text-base-content/70 hover:text-base-content hover:bg-base-content/10'}"
    aria-pressed={item.active}
    aria-label={item.label}
    title={item.label}
    data-testid={`nav-${item.id}`}
    onclick={() => selectSection(item.id)}
  >
    <Icon name={item.icon} class="size-[calc(var(--spacing)*4.5)]" />
    <span class="min-w-0 truncate role-subtitle">{item.label}</span>
  </button>
{/snippet}

{#snippet mobileTab(item: {
  id: string;
  label: string;
  title: string;
  icon: IconName;
  active: boolean;
  alert?: boolean;
  onClick: () => void;
})}
  <button
    type="button"
    class="btn h-auto min-h-[var(--touch-target)] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-1 py-1 {item.active
 ? 'btn-primary'
 : 'btn-ghost text-base-content/70 hover:text-base-content hover:bg-base-content/10'}"
    aria-pressed={item.active}
    aria-label={item.title}
    title={item.title}
    data-testid={`nav-${item.id}`}
    onclick={item.onClick}
  >
    
    <span class="relative flex">
      <Icon name={item.icon} class="size-[calc(var(--spacing)*5.5)]" />
      {#if item.alert}
        <span
          class="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-error"
          aria-hidden="true"
          data-testid="settings-alert-dot"
        ></span>
      {/if}
    </span>
    <span class="hidden phone:inline role-caption leading-none">{item.label}</span>
  </button>
{/snippet}

{#if layout === 'sidebar'}
  
  <nav
    class="flex w-full flex-none flex-col gap-1.5 {className}"
    aria-label={t('app.sections.label')}
    data-testid="section-nav"
    data-mobile="false"
    data-layout="sidebar"
  >
    {#each sections as item (item.id)}
      {@render sidebarItem(item)}
    {/each}
  </nav>
{:else if layout === 'mobile'}
  
  <nav
    class="flex w-full flex-none items-stretch gap-1 bg-base-100 px-1 pt-1 {className}"
    aria-label={t('app.sections.label')}
    data-testid="section-nav"
    data-mobile="true"
    style="padding-bottom: max(0.25rem, var(--safe-bottom));"
  >
    {#each sections as item (item.id)}
      {@render mobileTab({
        id: item.id,
        label: item.short,
        title: item.label,
        icon: item.icon,
        active: item.active,
        onClick: () => selectSection(item.id),
      })}
    {/each}

    {@render mobileTab({
      id: 'theme',
      label: t('app.theme.short'),
      title: themeLabel,
      icon: themeIcon,
      active: false,
      onClick: () => onTheme?.(),
    })}

    {@render mobileTab({
      id: 'settings',
      label: t('app.settings.short'),
      title: settingsAlert ? t('app.settings.attention') : t('app.settings'),
      icon: 'gear',
      active: settingsOpen,
      alert: settingsAlert,
      onClick: () => onSettings?.(),
    })}
  </nav>
{:else}
  <nav
    class="flex min-w-0 items-center gap-0.5 overflow-hidden {className} tablet:gap-1"
    aria-label={t('app.sections.label')}
    data-testid="section-nav"
    data-mobile="false"
  >
    {#each sections as item (item.id)}
      {@render sectionTab(item)}
    {/each}
  </nav>
{/if}
