<script lang="ts">
  import type { UiIntent, UiSpaceDeclaration } from '@context/ui-schema';
  import { localize } from '@context/i18n';
  import { untrack } from 'svelte';
  import UiNodeView from './UiNodeView.svelte';
  import { collectValues } from './values';

  interface Props {
    /** Декларация пространства интерфейса от плагина. */
    declaration: UiSpaceDeclaration;
    /** Отклонённые каталогом узлы (диагностика). */
    diagnostics?: string[];
    /** Передача интента плагину. */
    onintent: (intent: UiIntent) => void;
    /** Текущая карта значений контролов после правок пользователя. */
    onvalues?: (values: Record<string, unknown>) => void;
    /** Сохранённые значения контролов: база для подсветки изменённых полей. */
    baseline?: Record<string, unknown>;
    /** Показывать заголовок и описание декларации как заголовок группы. */
    showGroup?: boolean;
  }

  let {
    declaration,
    diagnostics = [],
    onintent,
    onvalues,
    baseline,
    showGroup = false,
  }: Props = $props();

  /** Текущие значения контролов пространства. */
  let values = $state<Record<string, unknown>>({});

  // Пересборка значений при смене декларации: источник истины — плагин.
  // Если декларация пришла с сервера заново, черновик страницы синхронизируется с ней.
  $effect(() => {
    values = collectValues(declaration.nodes);
  });

  // Уведомление наружу о текущих значениях. Колбэк вызывается вне реактивных
  // зависимостей: иначе пересоздаваемый родителем `onvalues` зациклил бы эффект.
  $effect(() => {
    const snapshot = { ...values };
    untrack(() => onvalues?.(snapshot));
  });

  /** Обновление значения контрола. */
  function setValue(name: string, value: unknown) {
    if (!name) {
      return;
    }
    values = { ...values, [name]: value };
  }

  /** Передача действия плагину со снимком текущих значений. */
  function dispatch(action: string) {
    onintent({ space: declaration.space, id: declaration.id, action, values: { ...values } });
  }

  /** Описание экземпляра пространства, если оно задано. */
  const groupDescription = $derived(
    typeof declaration.description === 'string' ? localize(declaration.description) : '',
  );
  /** Переведённый заголовок группы: плагины вправе отдавать ключ словаря. */
  const groupTitle = $derived(
    typeof declaration.title === 'string' ? localize(declaration.title) : '',
  );
</script>

{#if diagnostics.length > 0}
  <p class="text-destructive mb-2 text-xs" role="status">
    {diagnostics.join('; ')}
  </p>
{/if}
{#if showGroup && (groupTitle || groupDescription)}
  <!--
    Заголовок группы — та же роль, что заголовок блока страницы: кегль, начертание
    и отступ до содержимого совпадают с ним. Группа настроек не отличается от
    соседних блоков раздела, поэтому и вид у неё общий.
  -->
  <div class="mb-3 flex items-center gap-3" data-testid="settings-group-heading">
    {#if groupTitle}
      <h2 class="role-heading shrink-0 text-[var(--foreground)]">
        {groupTitle}
      </h2>
    {/if}
    <span class="min-w-4 flex-1" aria-hidden="true"></span>
  </div>
  {#if groupDescription}
    <p class="mb-3 text-muted-foreground role-body" data-testid="settings-group-description">
      {groupDescription}
    </p>
  {/if}
{/if}
<div class="@container flex flex-col gap-5 pl-4" data-testid="settings-group-body">
  {#each declaration.nodes as node}
    {#if node.type !== '#text'}
      <UiNodeView {node} {values} {baseline} onvalue={setValue} onaction={dispatch} />
    {/if}
  {/each}
</div>
