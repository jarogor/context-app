<script lang="ts">
  import { Dialog as DialogPrimitive } from 'bits-ui';
  import type { Snippet } from 'svelte';
  import { t } from '@context/i18n';
  import { cn } from '../utils';
  import { centerDialog } from '../dialog-placement';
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
     * Модальное окно: фон затемняется на весь экран, нажатие мимо окна и Escape
     * его закрывают, а клик под окном не срабатывает.
     *
     * Немодальное окно появляется только тогда, когда закрывать его нельзя:
     * выбор ещё не сделан. Оно затемняет и перехватывает нажатия в области
     * своего раздела, но не закрывает приложение целиком — из него можно уйти
     * в другой раздел.
     */
    modal?: boolean;
    /**
     * Немодальное окно стоит в области своего раздела, а не поверх приложения.
     *
     * Затемнение и перехват нажатий ограничены областью раздела: меню и полосы
     * оболочки остаются доступными, поэтому обязательный выбор не запирает
     * пользователя в одном разделе.
     */
    contained?: boolean;
    /** Показывать ли встроенную кнопку закрытия (крестик). */
    showClose?: boolean;
    /**
     * Окно открылось из другого окна: форма правки — из списка.
     *
     * Такое окно рисуется ступенью выше, иначе оно оказалось бы под окном,
     * из которого его открыли, и до него нельзя было бы добраться.
     */
    nested?: boolean;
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
    showClose = true,
    nested = false,
    header,
    children,
    onOpenChange,
  }: Props = $props();

  /** Оформление самого окна: центр экрана, полоса заголовка, тень. */
  const windowClass =
    'flex max-h-full w-[min(32.5rem,calc(100vw_-_1.5rem))] flex-col gap-4 overflow-y-auto rounded-lg  bg-[var(--overlay-surface)] p-4 role-body text-[var(--popover-foreground)] outline-none tablet:p-5 shadow-overlay';

  /**
   * Обычное окно стоит по центру окна приложения.
   *
   * Центр считает `centerDialog` целыми пикселями: авто-поля и сдвиг
   * `-translate-1/2` делили нечётный остаток пополам, окно вставало на
   * половине пикселя, и текст в нём растеризовался размытым.
   */
  const fixedClass = 'fixed max-h-[85dvh]';

  /** Слой окна: вложенное окно выше окна, из которого его открыли. */
  const layerClass = $derived(
    nested ? 'z-[var(--layer-dialog-nested)]' : 'z-[var(--layer-dialog)]',
  );

  /** Узел окна: по нему окно ставится на целый пиксель. */
  let content = $state<HTMLElement | null>(null);

  /** Верх окна, закреплённый при открытии: выросшее окно растёт вниз. */
  let anchorTop = $state<number | null>(null);

  /**
   * Предел высоты окна в долях от окна приложения.
   *
   * Модальное окно занимает не больше 85% высоты — как и задано в оформлении
   * (`max-h-[85dvh]`). Обязательное окно стоит в области раздела и ограничено
   * этой областью, поэтому своего предела у него нет. Значение считается здесь,
   * а не читается из CSS: `dvh` считается от окна приложения, а область раздела
   * меньше него, и прочитанный предел съедал высоту окна.
   */
  const maxHeightShare = $derived(modal ? 0.85 : 1);

  /**
   * Привязка окна к целому пикселю.
   *
   * Окно стоит по центру, и при нечётной разнице высот его верх приходится на
   * половину пикселя. Дробная позиция растеризует подписи размыто, а
   * скругления — с грязным краем. Место считается целыми пикселями, поэтому
   * текст остаётся резким.
   *
   * Верх закрепляется при открытии: когда содержимое вырастает (появляется поле
   * создания), окно растёт вниз, а не переезжает целиком под курсором.
   */
  $effect(() => {
    const node = content;
    if (!open || !node) {
      anchorTop = null;
      return;
    }
    const area = node.parentElement;
    const place = () => {
      const box = area?.getBoundingClientRect();
      // Окно на `fixed` позиционируется от окна приложения, а не от родителя:
      // у портала родителем оказывается `body`, и его высота меньше окна.
      const fixed = getComputedStyle(node).position === 'fixed';
      anchorTop = centerDialog(
        node,
        fixed ? window.innerWidth : (box?.width ?? window.innerWidth),
        fixed ? window.innerHeight : (box?.height ?? window.innerHeight),
        anchorTop,
        maxHeightShare * window.innerHeight,
      );
    };
    place();
    const observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
    observer?.observe(node);
    if (area) {
      observer?.observe(area);
    }
    window.addEventListener('resize', place);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', place);
    };
  });
</script>

{#if modal}
  <DialogPrimitive.Root bind:open onOpenChange={(value) => onOpenChange?.(value)}>
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay class="fixed inset-0 bg-black/40 {layerClass}" />
      <DialogPrimitive.Content
        bind:ref={content}
        data-testid={testId}
        class={cn(layerClass, fixedClass, windowClass, className)}
      >
        {#if header}
          <DialogPrimitive.Title class="sr-only">{title}</DialogPrimitive.Title>
          {@render header()}
        {:else}
          <DialogPrimitive.Title class="text-base font-semibold">{title}</DialogPrimitive.Title>
        {/if}
        {@render children()}
        {#if showClose}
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
    Обязательное окно — слой в области раздела: фон затемнён, и нажатие мимо
    окна до содержимого не доходит, но само окно не закрывается — выбора ещё
    нет, за окном пусто. Нажатия в меню и полосах оболочки остаются доступными:
    обязательный выбор не запирает пользователя в разделе.
  -->
  {#if open}
    <div
      class="z-[var(--layer-popup)] flex items-center justify-center bg-black/40 p-4 {contained
        ? 'absolute inset-0'
        : 'fixed inset-0'}"
      role="presentation"
    >
      <div
        bind:this={content}
        role="dialog"
        aria-modal="false"
        aria-label={title}
        tabindex="-1"
        data-testid={testId}
        class={cn(windowClass, 'absolute', className)}
      >
        {#if header}
          <h2 class="sr-only">{title}</h2>
          {@render header()}
        {:else}
          <h2 class="text-base font-semibold">{title}</h2>
        {/if}
        {@render children()}
        {#if showClose}
          <button
            type="button"
            aria-label={t('app.modal.close')}
            class="absolute top-4 right-4 inline-flex size-7 cursor-pointer items-center justify-center rounded-md text-[var(--muted-foreground)] hover:bg-[var(--surface-hover)] hover:text-[var(--foreground)]"
            onclick={() => {
              open = false;
              onOpenChange?.(false);
            }}
          >
            <Icon name="close" />
          </button>
        {/if}
      </div>
    </div>
  {/if}
{/if}
