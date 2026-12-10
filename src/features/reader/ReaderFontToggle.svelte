<script lang="ts">
  import { Button } from '@context/ui';
  import { t } from '@context/i18n';

  /** Переключатель гарнитуры книги в левом нижнем углу области чтения.
   *
   * Стоит на том же месте, что и меню инструмента заметок: у текучей книги
   * доступна только цитата, выбирать тип нечего, и вместо меню — переключение
   * шрифта. Кнопка та же, что у меню — обычная на поверхности и внизу: одно
   * место не должно выглядеть двумя разными кнопками.
   */

  interface Props {
    /** Текущая гарнитура книги. */
    readerFont: 'serif' | 'sans';
    /** Переключение гарнитуры книги. */
    onToggle: () => void;
    /** Активация вкладки, к которой относится кнопка. */
    onActivate?: () => void;
  }

  let { readerFont, onToggle, onActivate }: Props = $props();

  /** Подпись кнопки называет шрифт, на который она переключает. */
  const title = $derived(
    readerFont === 'serif' ? t('app.font.switchToSans') : t('app.font.switchToSerif'),
  );
</script>

<div
  class="absolute bottom-3 left-2 z-[calc(var(--layer-panel)-1)]"
  data-testid="note-tool"
>
  <Button
    variant="secondary"
    size="icon"
    class="bg-[var(--pane-strip-surface)] text-[var(--foreground)] hover:bg-[var(--pane-strip-active-surface)]"
    title={title}
    ariaLabel={title}
    testId="reader-font-toggle"
    onclick={() => {
      // Кнопка принадлежит вкладке: в неактивной области первое нажатие делает
      // её активной, а шрифт переключается уже у своей книги.
      onActivate?.();
      onToggle();
    }}
  >
    <span
      class="text-base leading-none"
      style="font-family: {readerFont === 'serif'
        ?"system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
        :"Georgia, 'Times New Roman', serif"}"
      aria-hidden="true">Аа</span
    >
  </Button>
</div>
