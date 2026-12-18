<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { ErrorToast, UiRenderer, collectValues, createAsyncState } from '@context/ui';
  import { t } from '@context/i18n';
  import type { UiIntent, UiNode, UiSpaceDeclaration } from '@context/ui-schema';
  import { listenEvent } from '../../shared/app-bridge';
  import {
    loadSettingsUi,
    saveSettingsSections,
    sendSettingsIntent,
    type NormalizedDeclaration,
    type SettingsSectionValues,
  } from './settings';

  interface Props {
    /** Декларации, загруженные на бутстрапе; `undefined` — загрузить при монтировании. */
    initialDeclarations?: NormalizedDeclaration[];
    /** Ошибка загрузки деклараций на бутстрапе. */
    initialError?: string;
    /**
     * Показывать только перечисленные секции.
     *
     * Раздел настроек может собирать секции разных владельцев: «Система»
     * показывает техническую секцию приложения рядом с обновлениями, а «Общие» —
     * остальные. Фильтр применяется к декларациям, а не к разметке, поэтому
     * сохранение, черновик и подсветка изменений остаются общими.
     */
    only?: readonly string[];
    /**
     * Сообщение о появлении и снятии несохранённых правок.
     *
     * Кнопка сохранения стоит в шапке раздела, которой владеет оболочка: страница
     * ведёт черновик, сообщает наружу признак правок и отдаёт действие `save`.
     */
    onDirtyChange?: (dirty: boolean) => void;
    }

  let {
    initialDeclarations,
    initialError = '',
    only,
    onDirtyChange,
  }: Props = $props();

  /** Декларации пространства «секция настроек», отданные плагином. */
  let declarations = $state<NormalizedDeclaration[]>(untrack(() => initialDeclarations ?? []));

  /** Декларации с учётом фильтра секций. */
  const visible = $derived(
    only
      ? declarations.filter(
          (item) => item.declaration && only.includes(item.declaration.id),
        )
      : declarations,
  );
  /** Черновик значений по идентификатору секции (правки до сохранения). */
  let draft = $state<Record<string, Record<string, unknown>>>({});
  /** Сохранённые значения по идентификатору секции: источник для сравнения. */
  let saved = $state<Record<string, Record<string, unknown>>>({});

  /** Состояние загрузки и ошибок страницы настроек. */
  const asyncState = createAsyncState();

  /** Секции, изменение которых страница инициировала сама.
   *
   * Своё сохранение возвращает те же декларации, что и событие
   * `settings:changed`, поэтому повторная загрузка по событию для этих секций
   * только задерживала отклик. Набор очищается после применения события.
   */
  let ignoreChanged = new Set<string>();

  // Ошибка, переданная с бутстрапа, показывается сразу при монтировании.
  asyncState.error = untrack(() => initialError);

  /** Значения контролов секции из её декларации. */
  function valuesFromNodes(nodes: UiNode[]): Record<string, unknown> {
    return collectValues(nodes);
  }

  /** Пересборка исходных значений из текущих деклараций. */
  function syncSaved(list: NormalizedDeclaration[]) {
    const next: Record<string, Record<string, unknown>> = {};
    for (const item of list) {
      if (item.declaration) {
        next[item.declaration.id] = valuesFromNodes(item.declaration.nodes);
      }
    }
    saved = next;
  }

  // Исходные значения при первой отрисовке — из деклараций бутстрапа.
  syncSaved(untrack(() => declarations));

  /** Сравнение черновика с сохранённым состоянием по всем секциям. */
  const hasChanges = $derived.by(() => {
    for (const [id, values] of Object.entries(draft)) {
      const base = saved[id] ?? {};
      const keys = new Set([...Object.keys(base), ...Object.keys(values)]);
      for (const key of keys) {
        if (JSON.stringify(values[key] ?? null) !== JSON.stringify(base[key] ?? null)) {
          return true;
        }
      }
    }
    return false;
  });

  // Признак правок уходит в шапку раздела: кнопка сохранения стоит там, а
  // состояние черновика знает только эта страница.
  $effect(() => {
    onDirtyChange?.(hasChanges);
  });

  /** Загрузка деклараций интерфейса настроек. */
  async function load() {
    const result = await asyncState.run(loadSettingsUi);
    if (result) {
      declarations = result.declarations;
      syncSaved(result.declarations);
      asyncState.error = result.error;
    }
  }

  /** Передача действия плагину и обновление деклараций. */
  async function dispatch(intent: UiIntent) {
    const result = await asyncState.run(() => sendSettingsIntent(intent));
    if (result) {
      declarations = result.declarations;
      syncSaved(result.declarations);
      asyncState.error = result.error;
    }
  }

  /** Сохранение черновика всех секций одним неделимым действием.
   *
   * Интерфейс не ждёт записи: значения сразу считаются сохранёнными (кнопка
   * гаснет, раздел можно закрыть), а запись идёт в фоне. Ошибка записи
   * возвращает черновик и показывается сообщением, поэтому неудачное сохранение
   * не теряется молча.
   *
   * Кнопкой владеет оболочка: она стоит в шапке раздела, рядом с закрытием, а не
   * панелью у низа страницы, поэтому действие вызывается снаружи.
   */
  export function save() {
    const sections: SettingsSectionValues[] = Object.entries(draft).map(([section, values]) => ({
      section,
      values,
    }));
    if (sections.length === 0) {
      return;
    }
    const pending = draft;
    // Своё сохранение уже возвращает актуальные декларации, поэтому ответ на
    // событие `settings:changed` для этих секций не нужен: повторная загрузка
    // всего интерфейса настроек задерживала отклик на закрытие раздела.
    ignoreChanged = new Set(sections.map((item) => item.section));
    // Кнопка гаснет сразу: правки приняты, ждать записи незачем.
    draft = {};
    void writeSections(sections, pending);
  }

  /** Фоновая запись значений и разбор результата.
   *
   * Отдельно от `save`, чтобы отклик интерфейса не зависел от времени записи в
   * хранилище плагина.
   *
   * Дерево деклараций после сохранения **не подменяется**: состав полей при
   * записи значений не меняется, а замена дерева заставляла `UiRenderer`
   * пересобрать все контролы и вернуть черновик — страница перерисовывалась
   * целиком в тот момент, когда пользователь закрывает раздел, и это давало
   * заметную паузу при большом числе настроек.
   *
   * База сохранённых значений берётся из уже принятого черновика: плагин
   * проверяет и записывает ровно эти значения, поэтому повторно разбирать и
   * сравнивать свежие декларации (большой JSON) незачем. Обновление `saved`
   * меняло `baseline` у всех секций и запускало полную перепроверку полей —
   * именно на ней интерфейс и подвисал после нажатия «Сохранить».
   */
  async function writeSections(
    sections: SettingsSectionValues[],
    pending: Record<string, Record<string, unknown>>,
  ) {
    const result = await asyncState.run(() => saveSettingsSections(sections));
    if (!result) {
      // Запись не удалась: возвращаем правки, чтобы их не потерять.
      draft = pending;
      return;
    }
    asyncState.error = result.error;
    if (result.error) {
      draft = pending;
      return;
    }
    // Значения записаны и совпадают с принятым черновиком: база обновляется без
    // пересборки дерева контролов.
    saved = { ...saved, ...pending };
  }

  /** Обновление черновика секции из контролов. */
  function updateDraft(id: string, values: Record<string, unknown>) {
    draft = { ...draft, [id]: values };
  }

  onMount(() => {
    let unlisten: (() => void) | undefined;
    void (async () => {
      unlisten = await listenEvent('settings:changed', (value) => {
        // Событие о собственных сохранённых секциях повторной загрузки не
        // требует: декларации уже пришли ответом на сохранение. Чужие секции
        // (например, изменённые плагином) применяются как прежде.
        const section = (value as { section?: unknown } | null)?.section;
        if (typeof section === 'string' && ignoreChanged.has(section)) {
          ignoreChanged.delete(section);
          return;
        }
        void load();
      });
      // Декларации уже загружены на бутстрапе; без них (в изоляции) грузим сами.
      if (initialDeclarations === undefined) {
        await load();
      }
    })();
    return () => {
      unlisten?.();
    };
  });
</script>

{#snippet sectionsContent()}
  {#if visible.length === 0}
    <div class="p-6 text-center role-body text-[var(--muted-foreground)]">
      {t('app.settings.empty')}
    </div>
  {:else}
    {#each visible as item, index (item.declaration?.id ?? index)}
      {#if item.declaration}
        <section
          class="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] p-5"
          data-testid="settings-section"
        >
          <UiRenderer
            declaration={item.declaration}
            diagnostics={item.diagnostics}
            showGroup
            baseline={saved[(item.declaration as UiSpaceDeclaration).id] ?? {}}
            onintent={dispatch}
            onvalues={(values: Record<string, unknown>) =>
              updateDraft((item.declaration as UiSpaceDeclaration).id, values)}
          />
        </section>
      {/if}
    {/each}
  {/if}
{/snippet}

<!--
  Секции настроек — часть страницы раздела: собственной прокрутки и рамки у них
  нет, её даёт страница-хозяин. Кнопка сохранения стоит в шапке раздела, поэтому
  здесь остаются только сами секции: второй полосы управления у низа страницы
  нет.
-->
<div class="flex w-full flex-col gap-6" data-testid="settings-embedded">
  {@render sectionsContent()}
</div>

<ErrorToast message={asyncState.error} />
