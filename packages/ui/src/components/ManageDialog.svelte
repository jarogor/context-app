<script lang="ts" generics="T">
  import type { Snippet } from 'svelte';
  import { t } from '@context/i18n';
  import Icon, { type IconName } from './Icon.svelte';
  import Button from './Button.svelte';
  import Dialog from './Dialog.svelte';
  import SearchField from './SearchField.svelte';
  import Spinner from './Spinner.svelte';
  import ActionMenu, { type MenuAction, type MenuColor, type MenuIcon } from './ActionMenu.svelte';
  import Badge from './Badge.svelte';
  import { entityStatusVariant, type EntityStatus } from '../entity-status';
  import { accentFill, ACCENT_COLOR_SWATCHES, type AccentColor } from '../accent';

  /**
   * Окно раздела со списком сущностей и их свойствами.
   *
   * Заменяет боковую панель: выбор проекта или библиотеки — редкое действие, и
   * постоянная колонка отнимала место у содержимого. Окно открывается по
   * нажатию названия раздела в шапке, стоит по центру и закрывается выбором
   * сущности либо нажатием мимо него.
   *
   * Состояния окно не хранит: каждый вызов начинается со списка и пустого
   * поиска, даже если в прошлый раз были открыты свойства. Закрытие ничего не
   * меняет — выбранная сущность остаётся выбранной.
   *
   * У пустого раздела выбирать нечего, кроме списка: такое окно обязательное.
   * Пока сущность не выбрана, оно не закрывается — за ним пусто, и закрытие
   * оставило бы человека ни с чем.
   *
   * Свойства рисует потребитель своим содержимым (`details`), а шапку свойств —
   * общий компонент: возврат к списку, залитый цветом оформления заголовок и
   * меню действий.
   */
  interface Props {
    /** Открытость окна (двусторонняя привязка). */
    open?: boolean;
    /** Окно обязательное: пока сущность не выбрана, закрыть его нельзя. */
    required?: boolean;
    /** Закрытие окна пользователем. */
    onClose?: () => void;
    /** Метка окна для тестов. */
    testId: string;
    /** Название раздела в шапке списка. */
    title: string;
    /**
     * Имя окна для экранного диктора.
     *
     * Отличается от заголовка списка: «Проекты» — и заголовок, и название
     * раздела в меню, поэтому окну нужно своё имя, чтобы объявление не
     * путалось с кнопкой раздела.
     */
    dialogLabel: string;
    /** Совпадение сущности поисковому запросу; по умолчанию — по названию. */
    matches?: (item: T, query: string) => boolean;
    /** Подсказка поля поиска. */
    searchPlaceholder: string;
    /** Текст пустого результата поиска. */
    notFoundText: string;
    /** Текст во время загрузки; пустая строка — загрузки нет. */
    loadingText?: string;
    /** Кнопка создания в шапке списка; отсутствует — создания нет. */
    onAdd?: () => void;
    /** Подпись кнопки создания. */
    addTitle?: string;
    /** Кнопка создания занята: показывает индикатор и не нажимается. */
    addBusy?: boolean;
    /** Кнопка создания недоступна. */
    addDisabled?: boolean;
    /** Сущности в порядке показа. */
    items: T[];
    /** Ключ сущности для сопоставления при обновлении. */
    key: (item: T) => string;
    /** Название сущности в строке списка. */
    label: (item: T) => string;
    /** Подпись под названием в строке списка. */
    meta?: (item: T) => string;
    /** Описание под названием в шапке свойств. */
    description?: (item: T) => string | undefined;
    /**
     * Состояние сущности для метки активности в полосе свойств.
     *
     * `active` — выбрана сейчас, `available` — есть, но не выбрана,
     * `unavailable` — недоступна. Метка одна на проекты и библиотеки, поэтому
     * состояние читается одинаково.
     */
    status?: (item: T) => EntityStatus;
    /** Подпись состояния; по умолчанию — общий словарь трёх состояний. */
    statusLabel?: (item: T, status: EntityStatus) => string;
    /** Содержимое рядом с меткой состояния (тип сущности, провайдер). */
    statusAside?: Snippet<[T]>;
    /** Строка недоступна (например, каталога нет). */
    disabled?: (item: T) => boolean;
    /** Сущность открыта сейчас. */
    active?: (item: T) => boolean;
    /** Цвет оформления элемента: иконка перед названием и заливка прогресса. */
    color?: (item: T) => AccentColor | undefined;
    /**
     * Доля выполнения в процентах для пункта; `null` — прогресса нет.
     *
     * Показывается заливкой внутри самого пункта, а не отдельной полосой:
     * элемент сам сообщает, что занят, и показывает, насколько.
     */
    progress?: (item: T) => number | null;
    /** Иконка оформления сущности. */
    icon?: (item: T) => IconName | undefined;
    /** Заливка шапки свойств: пара чернил и цвет строки. */
    cardStyle?: (item: T) => string;
    /** Пункты меню действий сущности. */
    actions?: (item: T) => MenuAction[];
    /** Подпись доступности меню действий сущности. */
    actionsLabel?: string;
    /** Строка выбора цвета в меню. */
    colors?: (item: T) => MenuColor[];
    /** Подпись строки цветов. */
    colorsLabel?: string;
    /** Обработчик выбора цвета. */
    onColorSelect?: (item: T, color: string) => void;
    /** Сброс цвета оформления. */
    onColorReset?: (item: T) => void;
    /** Подпись кнопки сброса цвета. */
    colorResetLabel?: string;
    /** Сетка выбора иконки в меню. */
    icons?: (item: T) => MenuIcon[];
    /** Подпись сетки иконок. */
    iconsLabel?: string;
    /** Обработчик выбора иконки. */
    onIconSelect?: (item: T, icon: string) => void;
    /** Сброс иконки оформления. */
    onIconReset?: (item: T) => void;
    /** Подпись кнопки сброса иконки. */
    iconResetLabel?: string;
    /** Обработчик выбора пункта меню действий. */
    onAction?: (item: T, action: string) => void;
    /** Открытие сущности (кнопка в строке и в свойствах). */
    onSelect: (item: T) => void;
    /** Открытие свойств сущности. */
    onDetails: (item: T) => void;
    /** Подпись кнопки свойств и её доступное имя. */
    propertiesTitle: string;
    /** Сущность, свойства которой открыты; `null` — показан список. */
    detailsId?: string | null;
    /** Подпись возврата к списку. */
    backLabel: string;
    /** Содержимое свойств выбранной сущности. */
    details?: Snippet<[T]>;
    /** Блок под шапкой списка (поле создания, подсказка). */
    beforeSearch?: Snippet;
    /** Блок под поиском (прогресс, пояснение). */
    afterSearch?: Snippet;
    /** Действие внизу списка. */
    footer?: Snippet;
    /** Метка для тестов элементов. */
    listTestId?: string;
    itemTestId?: string;
    openTestId?: string;
    nameTestId?: string;
    propertiesTestId?: string;
    backTestId?: string;
    cardTestId?: string;
    cardNameTestId?: string;
    cardDescriptionTestId?: string;
    /** Метка полосы состояния свойств для тестов. */
    statusTestId?: string;
    /** Метка блока сведений свойств для тестов. */
    detailsTestId?: string;
    /** Метка растущей заливки прогресса пункта для тестов. */
    progressTestId?: string;
    addTestId?: string;
    closeTestId?: string;
    searchCounterTestId?: string;
  }

  let {
    open = $bindable(false),
    required = false,
    onClose,
    testId,
    title,
    dialogLabel,
    matches,
    searchPlaceholder,
    notFoundText,
    loadingText = '',
    onAdd,
    addTitle,
    addBusy = false,
    addDisabled = false,
    items,
    key,
    label,
    meta,
    description,
    status,
    statusLabel,
    statusAside,
    disabled,
    active,
    color,
    progress,
    icon,
    cardStyle,
    actions,
    actionsLabel,
    colors,
    colorsLabel,
    onColorSelect,
    onColorReset,
    colorResetLabel,
    icons,
    iconsLabel,
    onIconSelect,
    onIconReset,
    iconResetLabel,
    onAction,
    onSelect,
    onDetails,
    propertiesTitle,
    detailsId = $bindable(null),
    backLabel,
    details: detailsContent,
    beforeSearch,
    afterSearch,
    footer,
    listTestId,
    itemTestId,
    openTestId,
    nameTestId,
    propertiesTestId,
    backTestId,
    cardTestId,
    cardNameTestId,
    cardDescriptionTestId,
    statusTestId,
    detailsTestId,
    progressTestId,
    addTestId,
    closeTestId,
    searchCounterTestId,
  }: Props = $props();

  /** Строка поиска по названию. */
  let query = $state('');

  /** Сущности с учётом поиска по названию. */
  const visible = $derived.by(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) {
      return items;
    }
    return items.filter((item) =>
      matches ? matches(item, needle) : label(item).toLowerCase().includes(needle),
    );
  });

  /** Сущность, свойства которой открыты. */
  const selected = $derived(
    detailsId === null ? null : (items.find((item) => key(item) === detailsId) ?? null),
  );

  // Каждое закрытие обнуляет окно: список, пустой поиск, никаких свойств.
  // Следующее открытие начинается с того, что задал потребитель, — обычный
  // вызов показывает список, кнопка свойств сразу открывает свойства.
  $effect(() => {
    if (open) {
      return;
    }
    query = '';
    detailsId = null;
  });

  /** Подпись состояния по умолчанию: одна для проектов и библиотек. */
  function defaultStatusLabel(_item: T, status: EntityStatus): string {
    return t(`app.entity.status.${status}`);
  }

  /** Поле поиска: по нему Escape снимает фокус, а не закрывает окно. */
  let searchField = $state<HTMLInputElement | undefined>(undefined);

  /**
   * Escape в поле поиска.
   *
   * Пока человек ищет, Escape означает «выйти из поиска», а не «закрыть
   * окно»: нажатие снимает фокус с поля и не доходит до окна. Следующий
   * Escape, когда поле уже не в фокусе, закрывает окно как обычно.
   */
  function onSearchKeydown(event: KeyboardEvent) {
    if (event.key !== 'Escape') {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    searchField?.blur();
  }

  /** Возврат к списку. */
  function backToList() {
    detailsId = null;
  }

  /**
   * Закрытие окна крестиком.
   *
   * `open` — двусторонняя привязка: окно закрывает себя само, а потребитель
   * узнаёт об этом через неё. Обратный вызов `onClose` только сообщает о
   * закрытии, и полагаться на него одного нельзя: потребитель может его не
   * передать, и крестик тогда молча ничего не делал бы.
   */
  function closeDialog() {
    open = false;
    onClose?.();
  }
</script>

<!--
  Окно раздела модальное: фон затемняется, и нажатие мимо окна закрывает его, не
  доходя до содержимого под ним. Список проектов и библиотек стоит выше книги и
  каталога, поэтому клик по затемнению не может, например, открыть книгу под
  окном.

  Без выбранной сущности окно обязательное: за ним пусто, и закрывать его некуда,
  пока выбор не сделан. Оно затемняет только область своего раздела, чтобы из
  него можно было уйти в другой раздел.
-->
<Dialog
  bind:open
  testId={testId}
  title={dialogLabel}
  modal={!required}
  contained={required}
  showClose={false}
  class="max-h-[85dvh] w-[min(34rem,calc(100%_-_1.5rem))] gap-3 overflow-hidden p-0 [--list-item-hover:var(--surface-hover)] [--list-item-surface:var(--menu-hover)] tablet:p-0"
  onOpenChange={(next) => !next && onClose?.()}
>
  {#snippet header()}
    {#if selected}
      <!--
        Возврат к списку — своя клавиша, а не вся полоса: полоса целиком больше
        не нажимается, поэтому промах по ней ничего не меняет. Закрытие окна
        стоит рядом, справа, и не попадает в возврат.
      -->
      <div class="flex flex-none items-center gap-2 px-4 pt-4">
        <Button
          variant="panel"
          class="h-auto min-h-8 rounded-[var(--radius)] px-2"
          title={backLabel}
          ariaLabel={backLabel}
          testId={backTestId}
          onclick={backToList}
        >
          <Icon name="chevron-left" />
          {backLabel}
        </Button>
        <div class="grow"></div>
        {#if !required}
          <Button
            variant="ghost"
            size="icon"
            title={t('app.sidePanel.close')}
            ariaLabel={t('app.sidePanel.close')}
            testId={closeTestId}
            onclick={closeDialog}
          >
            <Icon name="close" />
          </Button>
        {/if}
      </div>
    {:else}
      <div class="flex flex-none items-center gap-2 px-4 pt-4">
        <span class="role-title">{title}</span>
        <span class="role-caption text-[var(--muted-foreground)]">{items.length}</span>
        <div class="grow"></div>
        <!--
          Порядок постоянен и повторяет другие списки: главное действие раздела
          (создание) — правее, закрытие — крайним справа, где его и ждут.
        -->
        {#if onAdd}
          <Button
            variant="ghost"
            size="icon"
            title={addTitle}
            ariaLabel={addTitle}
            testId={addTestId}
            disabled={addBusy || addDisabled}
            onclick={onAdd}
          >
            {#if addBusy}
              <Spinner class="h-4 w-4" />
            {:else}
              <Icon name="plus" />
            {/if}
          </Button>
        {/if}
        {#if !required}
          <Button
            variant="ghost"
            size="icon"
            title={t('app.sidePanel.close')}
            ariaLabel={t('app.sidePanel.close')}
            testId={closeTestId}
            onclick={closeDialog}
          >
            <Icon name="close" />
          </Button>
        {/if}
      </div>
    {/if}
  {/snippet}

  {#if selected}
    <!--
      Свойства — не карточка поверх окна, а его собственное содержимое: полоса
      названия во всю ширину заливается цветом оформления, под ней — полоса
      состояния и меню, а сведения прижаты к низу окна.

      Название с описанием — клавиша открытия сущности: нажатие на весь блок
      открывает проект или библиотеку, как строка списка. Меню действий стоит
      отдельной полосой ниже названия, справа, рядом с меткой состояния: два
      действия над сущностью не смешиваются в одном ряду с её названием.
    -->
    <div class="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <button
        type="button"
        class="flex min-w-0 flex-none items-start gap-2 bg-[var(--row-fill-selected,var(--surface-inset))] px-4 py-3 text-left text-[var(--row-ink-selected,inherit)] transition-colors [font-family:inherit] {disabled?.(selected)
          ? 'cursor-not-allowed opacity-60'
          : 'cursor-pointer hover:bg-[var(--row-fill-hover,var(--surface-selected))] hover:text-[var(--row-ink-hover,var(--surface-selected-foreground))]'}"
        style={cardStyle?.(selected) ?? ''}
        title={label(selected)}
        aria-label={label(selected)}
        data-testid={cardTestId}
        disabled={disabled?.(selected) ?? false}
        onclick={() => onSelect(selected)}
      >
        <span class="flex min-w-0 flex-1 flex-col gap-0.5">
          <span class="flex min-w-0 items-center gap-2">
            {#if icon?.(selected)}
              {@const selectedIcon = icon(selected)}
              {#if selectedIcon}
                <Icon name={selectedIcon} class="h-4 w-4 shrink-0" />
              {/if}
            {/if}
            <span class="min-w-0 flex-1 truncate role-heading" data-testid={cardNameTestId}>
              {label(selected)}
            </span>
          </span>
          {#if description?.(selected)}
            <span
              class="block whitespace-pre-wrap break-words role-caption opacity-85"
              data-testid={cardDescriptionTestId}
            >
              {description(selected)}
            </span>
          {/if}
        </span>
      </button>

      {#if status || actions}
        <!--
          Полоса состояния: слева — метка состояния, за ней тип сущности,
          справа — меню действий. Порядок один у проектов и библиотек, поэтому
          одноимённые элементы стоят на одних местах. Метка — подпись с цветом
          состояния, а не точка: состояние названо словом.
        -->
        <div
          class="flex flex-none items-center gap-2 px-4 py-2"
          data-testid={statusTestId}
        >
          {#if status}
            {@const current = status(selected)}
            <span class="flex min-w-0 items-center gap-1.5" data-testid="card-status">
              <Badge variant={entityStatusVariant(current)} testId="card-status-label">
                {(statusLabel ?? defaultStatusLabel)(selected, current)}
              </Badge>
              {#if statusAside}
                {@render statusAside(selected)}
              {/if}
            </span>
          {/if}
          {#if actions}
            <span class="ml-auto flex shrink-0">
              <ActionMenu
                ariaLabel={actionsLabel ?? t('app.list.actions')}
                title={actionsLabel ?? t('app.list.actionsTitle')}
                items={actions(selected)}
                icons={icons?.(selected) ?? []}
                oniconselect={(value) => onIconSelect?.(selected, value)}
                oniconreset={onIconReset ? () => onIconReset(selected) : undefined}
                iconResetLabel={iconResetLabel}
                {iconsLabel}
                colors={colors?.(selected) ?? []}
                oncolorselect={(value) => onColorSelect?.(selected, value)}
                oncolorreset={onColorReset ? () => onColorReset(selected) : undefined}
                colorResetLabel={colorResetLabel}
                {colorsLabel}
                onselect={(action) => onAction?.(selected, action)}
              />
            </span>
          {/if}
        </div>
      {/if}

      {#if detailsContent}
        <!--
          Сведения стоят у нижнего края окна: название, метка и меню остаются
          сверху, а данные о сущности читаются снизу вверх, как в остальных
          панелях. `mt-auto` прижимает блок к низу, поэтому при коротких
          сведениях под ними не остаётся пустой полосы.
        -->
        <div class="mt-auto flex min-w-0 flex-none flex-col" data-testid={detailsTestId}>
          {@render detailsContent(selected)}
        </div>
      {/if}
    </div>
  {:else}
    {#if beforeSearch}
      <div class="flex-none px-4">{@render beforeSearch()}</div>
    {/if}

    <div class="flex-none px-4">
      <SearchField
        bind:value={query}
        placeholder={searchPlaceholder}
        ariaLabel={searchPlaceholder}
        shown={visible.length}
        total={items.length}
        counterTestId={searchCounterTestId}
        clearable
        bind:element={searchField}
        onkeydown={onSearchKeydown}
      />
    </div>

    {#if afterSearch}
      <div class="flex-none px-4">{@render afterSearch()}</div>
    {/if}

    <ul
      class="m-0 flex min-h-0 flex-1 list-none flex-col gap-0.5 overflow-y-auto px-4 pb-4"
      data-testid={listTestId}
    >
      {#each visible as item (key(item))}
        {@const isActive = active?.(item) ?? false}
        {@const isDisabled = disabled?.(item) ?? false}
        {@const itemColor = color?.(item)}
        {@const itemIcon = icon?.(item)}
        {@const itemProgress = progress?.(item) ?? null}
        <!--
          Пункт списка — две отдельные клавиши: выбор сущности слева и её
          свойства справа. У каждой своя плашка, своё скругление и своя
          подсветка, между ними стоит зазор — это две кнопки, а не одна полоса.
          Цвет оформления живёт на иконке перед названием, как в шапке свойств.
          У недоступной сущности левая клавиша не нажимается, а свойства
          открываются всегда — сведения о ней должны читаться и тогда, когда
          открыть её нельзя.
        -->
        <li
          class="relative flex items-stretch gap-1 {isActive
            ? 'text-[var(--surface-selected-foreground)] [--meta-ink:var(--surface-selected-foreground-muted)] [--meta-strong-ink:var(--surface-selected-foreground)]'
            : ''}"
          data-testid={itemTestId}
          data-active={isActive ? 'true' : undefined}
          data-progress={itemProgress === null ? undefined : 'true'}
        >
          {#if itemProgress !== null}
            <!--
              Прогресс — растущая заливка самого пункта: элемент показывает
              занятость и её долю своим цветом, а не отдельной полосой.
            -->
            <span
              class="pointer-events-none absolute inset-y-0 left-0 rounded-[var(--radius)] transition-[width] duration-200"
              style="width: {Math.max(0, Math.min(100, itemProgress))}%; background: {itemColor
                ? accentFill(itemColor, { strength: 'soft' })
                : 'var(--primary-soft)'}"
              data-testid={progressTestId}
              aria-hidden="true"
            ></span>
          {/if}
          <!--
            Выбор сущности — своя кнопка со своей плашкой. Рядом стоит
            отдельная кнопка свойств, и ни на выбранной, ни на обычной строке
            они не выглядят одной полосой.
          -->
          <button
            type="button"
            class="relative flex min-w-0 flex-1 items-center gap-2 rounded-[var(--radius)] px-2 py-1.5 text-left transition-colors [font-family:inherit] {isActive
              ? 'border border-[var(--border-strong)] bg-[var(--surface-selected)]'
              : 'border border-[var(--border)] bg-[var(--list-item-surface)]'} {isDisabled
              ? 'cursor-not-allowed opacity-60'
              : isActive
                ? 'cursor-pointer'
                : 'cursor-pointer hover:bg-[var(--list-item-hover)]'}"
            aria-pressed={isActive}
            title={label(item)}
            data-testid={openTestId}
            disabled={isDisabled}
            onclick={() => onSelect(item)}
          >
            <span class="flex min-w-0 flex-1 flex-col">
              <span class="flex min-w-0 items-center gap-1.5">
                {#if itemIcon}
                  <!-- Пользовательская иконка — та же, что на шапке свойств:
                       по ней сущность узнают в списке. Цвет оформления стоит на
                       самой иконке, как в шапке, а значок свойств остаётся
                       обычным: строка не пестрит цветными кнопками. -->
                  <Icon
                    name={itemIcon}
                    class="h-3.5 w-3.5 shrink-0"
                    style={itemColor ? `color: ${ACCENT_COLOR_SWATCHES[itemColor]}` : undefined}
                  />
                {/if}
                <span class="min-w-0 truncate role-body" data-testid={nameTestId}>{label(item)}</span>
              </span>
              <span class="min-w-0 truncate role-caption text-[var(--meta-ink,var(--muted-foreground))]">
                {meta?.(item) ?? ''}
              </span>
            </span>
          </button>
          <!--
            Свойства — отдельная кнопка рядом с выбором: своя плашка, своя
            подсветка и своё скругление. Она не часть строки выбора.
          -->
          <Button
            variant="ghost"
            size="icon"
            title={propertiesTitle}
            ariaLabel={propertiesTitle}
            testId={propertiesTestId}
            class="h-auto w-9 shrink-0 rounded-[var(--radius)] text-[var(--meta-strong-ink,var(--muted-foreground))] {isActive
              ? 'border border-[var(--border-strong)] bg-[var(--surface-selected)]'
              : 'border border-[var(--border)] bg-[var(--list-item-surface)] hover:bg-[var(--list-item-hover)]'}"
            onclick={() => onDetails(item)}
          >
            <Icon name="info" />
          </Button>
        </li>
      {:else}
        <li class="px-2 py-3 text-center role-caption text-[var(--muted-foreground)]">
          {loadingText || notFoundText}
        </li>
      {/each}
    </ul>

    {#if footer}
      <div class="flex-none px-4 pb-4">{@render footer()}</div>
    {/if}
  {/if}
</Dialog>
