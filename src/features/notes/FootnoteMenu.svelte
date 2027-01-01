<script lang="ts">
  import { Button, Icon } from '@context/ui';
  import { t } from '@context/i18n';


  interface Props {
    html: string;
    at: { left: number; top: number; bottom: number };
    area: { width: number; height: number };
    onGoto: () => void;
    onClose: () => void;
  }

  let { html, at, area, onGoto, onClose }: Props = $props();

  const MENU_WIDTH = 320;
  const MENU_HEIGHT = 220;

  const style = $derived.by(() => {
    const x = Math.max(8, Math.min(at.left, Math.max(8, area.width - MENU_WIDTH - 8)));
    const below = at.bottom + 6;
    const y =
      area.height > 0 && below + MENU_HEIGHT > area.height
        ? Math.max(8, at.top - MENU_HEIGHT - 6)
        : below;
    return `left: ${x}px; top: ${y}px; width: ${MENU_WIDTH}px;`;
  });
</script>

<div
  class="absolute z-[var(--layer-popup)] flex flex-col gap-1 rounded-box bg-base-100 p-1 text-base-content border border-line"
  data-testid="footnote-menu"
  {style}
>
  
  <div
    class="max-h-[16rem] overflow-y-auto px-2 py-1 text-sm leading-relaxed [&_a]:pointer-events-none [&_img]:max-w-full [&_img]:h-auto [&_p]:my-1 [&_p:first-child]:mt-0 [&_p:last-child]:mb-0"
    data-testid="footnote-text"
  >
    {@html html}
  </div>
  <div class="flex items-center justify-end gap-1">
    <Button
      variant="secondary"
      size="icon"
      title={t('app.reader.footnote.goto')}
      ariaLabel={t('app.reader.footnote.goto')}
      testId="footnote-goto"
      onclick={onGoto}
    >
      <Icon name="chevron-down" />
    </Button>
    <Button
      variant="ghost"
      size="icon"
      title={t('app.modal.close')}
      ariaLabel={t('app.modal.close')}
      onclick={onClose}
    >
      <Icon name="close" />
    </Button>
  </div>
</div>
