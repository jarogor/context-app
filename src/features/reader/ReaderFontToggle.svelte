<script lang="ts">
  import { Button } from '@context/ui';
  import { t } from '@context/i18n';


  interface Props {
    readerFont: 'serif' | 'sans';
    onToggle: () => void;
    onActivate?: () => void;
  }

  let { readerFont, onToggle, onActivate }: Props = $props();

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
    title={title}
    ariaLabel={title}
    testId="reader-font-toggle"
    onclick={() => {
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
