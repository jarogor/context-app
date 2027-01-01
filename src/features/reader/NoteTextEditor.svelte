<script lang="ts">
  import { t } from '@context/i18n';
  import { untrack } from 'svelte';
  import {
    Button,
    ColorPicker,
    Icon,
    Textarea,
    readerThemeTokens,
    type ColorSwatch,
    type ReaderThemeId,
  } from '@context/ui';
  import {
    DEFAULT_NOTE_COLOR,
    NOTE_COLORS,
    noteColorLabel,
    NOTE_COLOR_SWATCHES,
    type NoteColor,
  } from '../notes/notes';

  interface Props {
    initialText?: string;
    initialColor?: NoteColor;
    point?: { x: number; y: number } | null;
    readerTheme?: ReaderThemeId;
    area?: { left: number; top: number; width: number; height: number } | null;
    onConfirm: (text: string, color: NoteColor) => void;
    onCancel: () => void;
  }

  let {
    initialText = '',
    initialColor = DEFAULT_NOTE_COLOR,
    point = null,
    readerTheme = 'light',
    area = null,
    onConfirm,
    onCancel,
  }: Props = $props();

  let draft = $state(untrack(() => initialText));

  let color = $state<NoteColor>(untrack(() => initialColor));

  const markerColors = $derived(readerThemeTokens(readerTheme));

  const colorSwatches = $derived<ColorSwatch[]>(
    NOTE_COLORS.map((value) => ({
      id: value,
      label: noteColorLabel(value),
      value: NOTE_COLOR_SWATCHES[value],
      selected: color === value,
    })),
  );

  function confirm() {
    const text = draft.trim();
    if (text) {
      onConfirm(text, color);
    }
  }

  const placement = $derived.by(() => {
    if (!point) {
      return { class: 'absolute inset-x-0 bottom-4 mx-auto', style: '' };
    }
    const height = 190;
    const margin = 8;
    const gap = 24;
    const bounds =
      area ??
      (typeof window === 'undefined'
        ? { left: 0, top: 0, width: 420 + margin * 2, height: height + margin * 2 }
        : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight });
    const minTop = bounds.top + margin;
    const maxTop = Math.max(minTop, bounds.top + bounds.height - height - margin);
    const below = point.y + gap + height + margin <= bounds.top + bounds.height;
    const rawTop = below ? point.y + gap : point.y - gap - height;
    const top = Math.max(minTop, Math.min(rawTop, maxTop));
    const maxWidth = Math.max(240, Math.min(420, bounds.width - margin * 2));
    return {
      class: 'fixed -translate-x-1/2',
      style: `left: ${Math.round(bounds.left + bounds.width / 2)}px; top: ${Math.round(top)}px; max-width: ${Math.round(maxWidth)}px;`,
    };
  });
</script>


{#if point}
  <span
    class="pointer-events-none fixed z-[var(--layer-popup)] flex size-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center"
    style="left: {Math.round(point.x)}px; top: {Math.round(point.y)}px; color: {markerColors.text}; filter: drop-shadow(0 0 1px {markerColors.background}) drop-shadow(0 0 2px {markerColors.background});"
    data-testid="text-card-anchor"
    aria-hidden="true"
  >
    <Icon name="crosshair" class="size-6" />
  </span>
{/if}

<div
  class="overlay-surface z-[var(--layer-popup)] w-[26.25rem] max-w-[90%] rounded-box p-3 {placement.class}"
  style={placement.style}
  data-testid="text-card-editor"
>
  <Textarea
    bind:value={draft}
    placeholder={t('app.reader.note.editor.placeholder')}
    ariaLabel={t('app.reader.note.editor.placeholder')}
    rows={3}
  />
  <div class="mt-2 flex items-center justify-between gap-2">
    <ColorPicker
      colors={colorSwatches}
      onpick={(id) => (color = id as NoteColor)}
      ariaLabel={t('app.reader.note.editor.colorLabel')}
      testIdPrefix="text-card-color"
    />
    <div class="flex items-center gap-2">
      <Button variant="secondary" size="sm" onclick={onCancel}>{t('app.reader.cancel')}</Button>
      <Button variant="primary" size="sm" disabled={!draft.trim()} onclick={confirm}
      >{t('app.action.save')}</Button
    >
    </div>
  </div>
</div>
