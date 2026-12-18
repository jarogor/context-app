<script lang="ts">
  import { t } from '@context/i18n';
  import { Button, cn, Icon, type IconName, type ResolvedTheme } from '@context/ui';
  import logoMarkup from './context-logo.svg?raw';
  import SectionNav from './SectionNav.svelte';

  /**
   * Левое меню десктопа: постоянная колонка оболочки.
   *
   * Сверху — знак приложения, под ним разделы (проекты, книги, заметки).
   * Внизу — служебные действия: тема, настройки и сворачивание меню.
   *
   * Меню живёт в двух состояниях: развёрнутое — колонка с подписями, свёрнутое —
   * узкая полоса только с иконками. Свёрнутое состояние освобождает место
   * содержимому, не убирая навигацию совсем.
   *
   * Нижние действия стоят именно внизу: они меняются реже разделов и не должны
   * спорить с ними за внимание.
   */
  interface Props {
    /** Открыт ли раздел проектов. */
    projectActive: boolean;
    /** Открыт ли раздел «Библиотеки». */
    libraryActive: boolean;
    /** Открыт ли раздел «Заметки». */
    notesActive: boolean;
    /** Открыт ли раздел настроек. */
    settingsOpen: boolean;
    /** В настройках есть важное, что ждёт внимания: точка на кнопке. */
    settingsAlert?: boolean;
    /** Показанная сейчас сторона темы. */
    theme: ResolvedTheme;
    /** Меню свёрнуто: только иконки, без подписей. */
    collapsed: boolean;
    /** Выбор раздела «Проекты». */
    onProject: () => void;
    /** Выбор раздела «Библиотеки». */
    onLibrary: () => void;
    /** Выбор раздела «Заметки». */
    onNotes: () => void;
    /** Открытие раздела настроек. */
    onSettings: () => void;
    /** Переключение темы. */
    onTheme: () => void;
    /** Сворачивание и раскрытие меню. */
    onToggleCollapsed: () => void;
  }

  let {
    projectActive,
    libraryActive,
    notesActive,
    settingsOpen,
    settingsAlert = false,
    theme,
    collapsed,
    onProject,
    onLibrary,
    onNotes,
    onSettings,
    onTheme,
    onToggleCollapsed,
  }: Props = $props();

  /** Иконка кнопки темы: показывает текущую сторону. */
  const themeIcon: IconName = $derived(theme === 'dark' ? 'moon' : 'sun');

  /** Подпись кнопки темы: называет показанную сейчас сторону. */
  const themeTitle = $derived(
    t('app.theme.title', {
      theme: theme === 'dark' ? t('app.theme.dark') : t('app.theme.light'),
    }),
  );

  /** Ширина колонки: подписи требуют места, иконки — нет.
   *
   * Ширина меняется сразу, без перехода. Подписи и разметка кнопок меняются
   * одним кадром вместе с ней; при анимации ширины подписи успевали исчезнуть
   * на первом кадре, кнопки прыгали к центру ещё широкой колонки, и только
   * потом панель доезжала до узкой — это читалось как два разных движения.
   */
  const widthClass = $derived(collapsed ? 'w-14' : 'w-52');

  /** Классы кнопки меню: свёрнутая кнопка — квадрат по центру полосы. */
  const buttonClass = $derived(
    cn(
      'flex h-9 min-w-0 shrink-0 cursor-pointer items-center gap-2 rounded-[var(--radius)] transition-colors [font-family:inherit] pointer-coarse:h-11',
      collapsed ? 'w-10 justify-center self-center' : 'w-full px-2',
    ),
  );
</script>

<aside
  class="flex flex-none flex-col gap-1 border-r border-[var(--border)] bg-[var(--background)] px-2 {widthClass}"
  data-testid="side-nav"
  data-collapsed={collapsed ? 'true' : 'false'}
  style="padding-left: max(0.5rem, var(--safe-left));"
>
  <!--
    Знак приложения. В свёрнутом меню он остаётся один: по нему узнают
    приложение, и он же — единственный опознавательный знак полосы.

    Блок занимает высоту верхней панели страницы (`--app-bar-height-wide`), а
    знак стоит в нём по центру. Так знак выровнен по центру панели любого
    раздела и остаётся там при смене своего размера или масштаба.
  -->
  <div class="flex h-[var(--app-bar-height-wide)] flex-none items-center gap-2 {collapsed ? 'justify-center' : 'px-2'}">
    <span
      class="text-[var(--primary)] flex size-8 shrink-0 items-center justify-center [&>svg]:size-full"
      role="img"
      aria-label={t('app.name')}
      title={t('app.name')}
      data-testid="app-name"
    >
      {@html logoMarkup}
    </span>
    {#if !collapsed}
      <span class="min-w-0 truncate role-subtitle text-[var(--foreground)]">{t('app.name')}</span>
    {/if}
  </div>

  <!--
    Разделы приложения. Названия — «Проект», «Библиотеки», «Заметки»: это
    те же разделы, что были в шапке, но в столбик и с постоянными подписями.
  -->
  <SectionNav
    layout="sidebar"
    {projectActive}
    {libraryActive}
    {notesActive}
    {collapsed}
    {onProject}
    {onLibrary}
    {onNotes}
  />

  <div class="flex-1"></div>

  <!--
    Служебные действия внизу: тема, настройки, сворачивание. Порядок снизу
    вверх — от редкого к частому: сворачивание у самого края, настройки выше.
  -->
  <div class="flex flex-col gap-1" data-testid="side-nav-actions">
    <button
      type="button"
      class="{buttonClass} text-muted-foreground hover:bg-[var(--surface-hover)] hover:text-[var(--foreground)]"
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
        ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
        : 'text-muted-foreground hover:bg-[var(--surface-hover)] hover:text-[var(--foreground)]'}"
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
            class="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-[var(--destructive)]"
            aria-hidden="true"
            data-testid="settings-alert-dot"
          ></span>
        {/if}
      </span>
      {#if !collapsed}
        <span class="min-w-0 truncate role-subtitle">{t('app.settings.short')}</span>
      {/if}
    </button>
    <!--
      Кнопка сворачивания — клавиша полосы: она идёт от края до края и внизу
      примыкает к краю меню, поэтому её подложка шире остальных кнопок. Значок
      при этом стоит на тех местах, что у соседей: слева — на линии их значков,
      сверху — на общей высоте ряда (`pt-2` против `pb-3` у прежнего вида: при
      высоте 48 значок съезжал на 13 вместо 9 у соседей).
    -->
    <Button
      variant="panel"
      class="h-12 w-[calc(100%+1rem)] min-w-0 -mx-2 gap-2 pt-0 pb-3 [font-family:inherit] pointer-coarse:h-14 {collapsed
        ? 'justify-center px-2'
        : 'justify-start pl-4 pr-2'}"
      title={collapsed ? t('app.sideNav.expand') : t('app.sideNav.collapse')}
      ariaLabel={collapsed ? t('app.sideNav.expand') : t('app.sideNav.collapse')}
      ariaExpanded={!collapsed}
      testId="nav-collapse"
      onclick={onToggleCollapsed}
    >
      <Icon
        name={collapsed ? 'chevrons-right' : 'chevrons-left'}
        class="size-[calc(var(--spacing)*4.5)] shrink-0"
      />
      {#if !collapsed}
        <span class="min-w-0 truncate role-subtitle">{t('app.sideNav.collapse')}</span>
      {/if}
    </Button>
  </div>
</aside>
