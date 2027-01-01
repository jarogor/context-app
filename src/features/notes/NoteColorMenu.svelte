<script lang="ts">
  import { ColorPicker, type ColorSwatch } from '@context/ui';
  import { NOTE_COLORS, noteColorLabel, NOTE_COLOR_SWATCHES, type NoteColor } from './notes';

  interface Props {
    onpick: (color: NoteColor) => void;
    labelPrefix?: string;
    class?: string;
  }

  let { onpick, labelPrefix, class: className }: Props = $props();

  const swatches = $derived<ColorSwatch[]>(
    NOTE_COLORS.map((color) => ({
      id: color,
      label: noteColorLabel(color),
      value: NOTE_COLOR_SWATCHES[color],
    })),
  );
</script>

<ColorPicker
  colors={swatches}
  onpick={(id) => onpick(id as NoteColor)}
  ariaLabel={labelPrefix}
  testIdPrefix="note-color"
  class={className}
/>
