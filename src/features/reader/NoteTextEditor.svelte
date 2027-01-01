<script lang="ts">
  import { t } from '@context/i18n';
  import { untrack } from 'svelte';
  import { Button, ColorPicker, Textarea, type ColorSwatch } from '@context/ui';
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
    onConfirm: (text: string, color: NoteColor) => void;
    onCancel: () => void;
  }

  let {
    initialText = '',
    initialColor = DEFAULT_NOTE_COLOR,
    point = null,
    onConfirm,
    onCancel,
  }: Props = $props();

  let draft = $state(untrack(() => initialText));

  let color = $state<NoteColor>(untrack(() => initialColor));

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
    const width = 420;
    const height = 170;
    const margin = 8;
    const maxX = typeof window === 'undefined' ? Infinity : window.innerWidth - width - margin;
    const maxY = typeof window === 'undefined' ? Infinity : window.innerHeight - height - margin;
    const left = Math.max(margin, Math.min(point.x + 8, maxX));
    const top = Math.max(margin, Math.min(point.y + 8, maxY));
    return {
      class: 'fixed',
      style: `left: ${Math.round(left)}px; top: ${Math.round(top)}px;`,
    };
  });
</script>


<div
  class="z-[var(--layer-popup)] w-[26.25rem] max-w-[90%] rounded-box bg-base-100 p-3 border border-line {placement.class}"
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
