<script lang="ts">
  import { Dialog as DialogPrimitive } from 'bits-ui';
  import type { Snippet } from 'svelte';
  import { t } from '@context/i18n';
  import { cn } from '../utils';
  import Icon from './Icon.svelte';

  interface Props {
    /** Открытость диалога. */
    open?: boolean;
    /** Заголовок диалога (нужен для доступности модального окна). */
    title: string;
    /** Дополнительные классы окна. */
    class?: string;
    /** Метка окна для тестов. */
    testId?: string;
    /**
     * Модальное окно: фон затемняется, нажатия мимо окна и Escape его закрывают.
     *
     * Немодальное окно — слой поверх содержимого, но не поверх приложения: фон
     * не затемняется, а остальная оболочка остаётся доступной. Так устроено
     * окно выбора раздела: из него можно уйти в другой раздел.
     */
    modal?: boolean;
    /**
     * Окно стоит в области своего раздела, а не поверх всего приложения.
     *
     * Немодальное окно выбора появляется над содержимым раздела и не накрывает
     * меню и полосы оболочки: из него можно уйти в другой раздел даже на низком
     * окне, где центр экрана приходится на навигацию.
     */
    contained?: boolean;
    /**
     * Можно ли закрыть окно мимо него или по Escape.
     *
     * Некоторые окна требуют решения: пока выбор не сделан, закрывать их
     * некуда — за окном нет ничего, что можно было бы показать.
     */
    dismissible?: boolean;
    /** Показывать ли встроенную кнопку закрытия (крестик). */
    showClose?: boolean;
    /**
     * Своя шапка вместо заголовка мелким кеглем.
     *
     * Нужна окнам со своим заголовком во всю ширину (например, кнопкой
     * возврата). Заголовок при этом остаётся в разметке, но невидимым: он
     * называет окно для экранного диктора.
     */
    header?: Snippet;
    /** Содержимое окна под заголовком. */
    children: Snippet;
    /** Обработчик изменения открытости (закрытие по Esc или клику вне). */
    onOpenChange?: (open: boolean) => void;
  }

  let {
    open = $bindable(false),
    title,
    class: className = '',
    testId,
    modal = true,
    contained = false,
    dismissible = true,
    showClose = true,
    header,
    children,
    onOpenChange,
  }: Props = $props();

  /** Оформление самого окна: центр экрана, полоса заголовка, тень. */
  const windowClass =
    'flex max-h-full w-[min(32.5rem,calc(100vw_-_1.5rem))] flex-col gap-4 overflow-y-auto rounded-lg  bg-[var(--overlay-surface)] p-4 role-body text-[var(--popover-foreground)] outline-none tablet:p-5 shadow-overlay';

  /** Обычное окно стоит по центру окна приложения. */
  const fixedClass =
    'fixed top-1/2 left-1/2 max-h-[85dvh] -translate-x-1/2 -translate-y-1/2 z-[var(--layer-dialog)]';

  /** Закрытие по решению пользователя: мимо окна или клавишей Escape. */
  function closeOnRequest() {
    if (!dismissible) {
      return;
    }
    open = false;
    onOpenChange?.(false);
  }

  /**
   * Нажатие мимо немодального окна.
   *
   * Окно уходит так же, как выпадающий список: состояние приложения остаётся
   * таким, каким сложилось на момент нажатия. Пока выбор не сделан, окно
   * обязательное и мимо него не закрывается.
   *
   * Слои, поднятые из самого окна (меню действий, форма правки), рисуются
   * отдельным переносом, поэтому нажатие в них — не «мимо»: иначе меню исчезло
   * бы раньше, чем сработает выбранный пункт.
   */
  function onDocumentPointerDown(event: PointerEvent) {
    if (!open || !dismissible || modal) {
      return;
    }
    const target = event.target as Element | null;
    if (!target) {
      return;
    }
    if (target.closest('[role="dialog"], [role="menu"], [data-bits-floating]')) {
      return;
    }
    closeOnRequest();
  }

  /** Закрытие немодального окна клавишей Escape. */
  function onDocumentKeyDown(event: KeyboardEvent) {
    if (!open || event.key !== 'Escape') {
      return;
    }
    closeOnRequest();
  }

  $effect(() => {
    if (modal || !open) {
      return;
    }
    document.addEventListener('pointerdown', onDocumentPointerDown);
    document.addEventListener('keydown', onDocumentKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onDocumentPointerDown);
      document.removeEventListener('keydown', onDocumentKeyDown);
    };
  });
</script>

{#if modal}
  <DialogPrimitive.Root bind:open onOpenChange={(value) => onOpenChange?.(value)}>
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay class="fixed inset-0 z-[var(--layer-dialog)] bg-black/40" />
      <DialogPrimitive.Content
        interactOutsideBehavior={dismissible ? 'close' : 'ignore'}
        escapeKeydownBehavior={dismissible ? 'close' : 'ignore'}
        data-testid={testId}
        class={cn(fixedClass, windowClass, className)}
      >
        {#if header}
          <DialogPrimitive.Title class="sr-only">{title}</DialogPrimitive.Title>
          {@render header()}
        {:else}
          <DialogPrimitive.Title class="text-base font-semibold">{title}</DialogPrimitive.Title>
        {/if}
        {@render children()}
        {#if showClose && dismissible}
          <DialogPrimitive.Close
            aria-label={t('app.modal.close')}
            class="absolute top-4 right-4 inline-flex size-7 cursor-pointer items-center justify-center rounded-md text-[var(--muted-foreground)] hover:bg-[var(--surface-hover)] hover:text-[var(--foreground)]"
          >
            <Icon name="close" />
          </DialogPrimitive.Close>
        {/if}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  </DialogPrimitive.Root>
{:else}
  <!--
    Немодальное окно — обычный слой над содержимым: фон не затемняется, нажатия
    мимо него доходят до приложения. Поэтому из обязательного окна выбора можно
    уйти в другой раздел, но само окно остаётся открытым, пока выбор не сделан.
  -->
  {#if open}
    <div
      class="pointer-events-none z-[var(--layer-popup)] flex items-center justify-center p-4 {contained
        ? 'absolute inset-0'
        : 'fixed inset-0'}"
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="false"
        aria-label={title}
        tabindex="-1"
        data-testid={testId}
        class={cn(windowClass, 'pointer-events-auto', className)}
      >
        {#if header}
          <h2 class="sr-only">{title}</h2>
          {@render header()}
        {:else}
          <h2 class="text-base font-semibold">{title}</h2>
        {/if}
        {@render children()}
        {#if showClose && dismissible}
          <button
            type="button"
            aria-label={t('app.modal.close')}
            class="absolute top-4 right-4 inline-flex size-7 cursor-pointer items-center justify-center rounded-md text-[var(--muted-foreground)] hover:bg-[var(--surface-hover)] hover:text-[var(--foreground)]"
            onclick={closeOnRequest}
          >
            <Icon name="close" />
          </button>
        {/if}
      </div>
    </div>
  {/if}
{/if}
