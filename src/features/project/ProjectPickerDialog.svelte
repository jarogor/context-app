<script lang="ts">
  import { t } from '@context/i18n';
  import { Dialog, Icon, SearchCreate } from '@context/ui';

  /** Проект в диалоге выбора. */
  interface ProjectItem {
    /** Идентификатор проекта. */
    id: string;
    /** Имя проекта. */
    name: string;
  }

  interface Props {
    /** Открытость диалога. */
    open?: boolean;
    /** Проекты для выбора. */
    projects: ProjectItem[];
    /** Выбор проекта. */
    onSelect: (id: string) => void;
    /** Создание проекта с указанным именем. */
    onCreate: (name: string) => void;
    /** Обработчик изменения открытости (закрытие по Esc или клику вне). */
    onOpenChange?: (open: boolean) => void;
  }

  let { open = $bindable(false), projects, onSelect, onCreate, onOpenChange }: Props = $props();

  /** Строка поиска по имени проекта. */
  let query = $state('');

  /** Проекты, отфильтрованные поиском по имени. */
  const filtered = $derived.by(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) {
      return projects;
    }
    return projects.filter((item) => item.name.toLowerCase().includes(needle));
  });
</script>

<Dialog
  bind:open
  title={t('app.picker.title')}
  onOpenChange={(value) => {
    if (!value) {
      query = '';
    }
    onOpenChange?.(value);
  }}
>
  <p class="role-body text-[var(--muted-foreground)]">
    {t('app.picker.description')}
  </p>
  <SearchCreate
    bind:query
    createPlaceholder={t('app.search.newProject.placeholder')}
    createTitle={t('app.picker.createTitle')}
    createAriaLabel={t('app.picker.createAria')}
    searchPlaceholder={t('app.search.project.placeholder')}
    {onCreate}
  />

  {#if filtered.length === 0}
    <p class="role-body text-[var(--muted-foreground)]" data-testid="project-picker-empty">
      {projects.length === 0 ? t('app.picker.noProjects') : t('app.picker.notFound')}
    </p>
  {:else}
    <ul
      class="flex max-h-[20rem] list-none flex-col gap-1.5 overflow-y-auto p-0"
      data-testid="project-picker-list"
    >
      {#each filtered as item (item.id)}
        <li>
          <button
            type="button"
            data-testid="project-picker-item"
            class="flex w-full cursor-pointer items-center gap-2 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-left role-body transition-colors [font-family:inherit] hover:bg-[var(--surface-hover)]"
            title={item.name}
            onclick={() => onSelect(item.id)}
          >
            <Icon name="project" class="h-4 w-4 shrink-0 text-[var(--muted-foreground)]" />
            <span class="min-w-0 flex-1 truncate">{item.name}</span>
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</Dialog>
