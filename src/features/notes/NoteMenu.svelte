<script lang="ts">
  import { ActionGroup, Button, Icon } from '@context/ui';
  import { t } from '@context/i18n';
  import type { NoteType } from './notes';


  interface Props {
    type: NoteType;
    quote?: string;
    at: { left: number; top: number; bottom: number };
    area: { width: number; height: number };
    onMove: () => void;
    onResize: () => void;
    onEditText?: () => void;
    onClose: () => void;
  }

  let { type, quote = '', at, area, onMove, onResize, onEditText, onClose }: Props = $props();

  const MENU_WIDTH = 78;
  const MENU_HEIGHT = 40;

  const style = $derived.by(() => {
    const x = Math.max(8, Math.min(at.left, Math.max(8, area.width - MENU_WIDTH - 8)));
    const below = at.bottom + 6;
    const y =
      area.height > 0 && below + MENU_HEIGHT > area.height
        ? Math.max(8, at.top - MENU_HEIGHT - 6)
        : below;
    return `left: ${x}px; top: ${y}px;`;
  });

  async function copyQuote() {
    const value = quote.trim();
    if (value && typeof navigator !== 'undefined' && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(value);
      } catch {
      }
    }
    onClose();
  }
</script>

<div
  class="absolute z-[var(--layer-popup)] flex items-center gap-1"
  data-testid="note-menu"
  {style}
>
  
  <ActionGroup
    ariaLabel={t('app.note.menu.label')}
    testId="note-menu-actions"
    class="rounded-field bg-base-100 border border-line"
  >
    {#if type === 'quote'}
      <Button
        variant="secondary"
        size="icon"
        class="join-item shrink-0"
        title={t('app.note.menu.copy')}
        ariaLabel={t('app.note.menu.copy')}
        onclick={copyQuote}
      >
        <Icon name="copy" />
      </Button>
      <Button
        variant="secondary"
        size="icon"
        class="join-item shrink-0"
        title={t('app.note.menu.resize')}
        ariaLabel={t('app.note.menu.resize')}
        onclick={onResize}
      >
        <Icon name="pencil" />
      </Button>
    {:else}
      {#if type === 'text'}
        <Button
          variant="secondary"
          size="icon"
          class="join-item shrink-0"
          title={t('app.note.menu.editText')}
          ariaLabel={t('app.note.menu.editText')}
          onclick={onEditText}
        >
          <Icon name="pencil" />
        </Button>
      {/if}
      <Button
        variant="secondary"
        size="icon"
        class="join-item shrink-0"
        title={t('app.note.menu.move')}
        ariaLabel={t('app.note.menu.move')}
        onclick={onMove}
      >
        <Icon name="move" />
      </Button>
    {/if}
  </ActionGroup>
</div>
