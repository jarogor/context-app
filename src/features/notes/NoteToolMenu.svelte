<script lang="ts">
  import {
    Button,
    ColorPicker,
    Icon,
    Menu,
    MenuItem,
    SegmentedControl,
    type ColorSwatch,
    type SegmentedItem,
  } from '@context/ui';
  import { t } from '@context/i18n';
  import { pushDismissLayer } from '../hotkeys/dismiss-layer';
  import {
    DEFAULT_NOTE_TYPE,
    NOTE_COLORS,
    NOTE_COLOR_SWATCHES,
    NOTE_TYPES,
    noteColorLabel,
    noteTypeLabel,
    SHAPE_KINDS,
    shapeKindLabel,
    type NoteColor,
    type NoteTool,
    type NoteType,
    type ShapeKind,
  } from './notes';


  interface Props {
    tool: NoteTool;
    allowedTypes: readonly NoteType[];
    onToolChange: (tool: NoteTool) => void;
    onActivate?: () => void;
    active?: boolean;
  }

  let { tool, allowedTypes, onToolChange, onActivate, active = true }: Props = $props();

  let open = $state(false);

  const typeOptions = $derived(NOTE_TYPES.filter((type) => allowedTypes.includes(type)));

  const shapeItems = $derived<SegmentedItem[]>(
    SHAPE_KINDS.map((shape) => ({ value: shape, label: shapeKindLabel(shape), icon: shape })),
  );

  const colorSwatches = $derived<ColorSwatch[]>(
    NOTE_COLORS.map((color) => ({
      id: color,
      label: noteColorLabel(color),
      value: NOTE_COLOR_SWATCHES[color],
      selected: tool.color === color,
    })),
  );

  function selectType(type: NoteType) {
    onToolChange({ ...tool, type });
  }

  function selectShape(shape: string) {
    onToolChange({ ...tool, shape: shape as ShapeKind });
  }

  function selectColor(color: NoteColor) {
    onToolChange({ ...tool, color });
  }

  function close() {
    open = false;
    if (tool.type !== DEFAULT_NOTE_TYPE) {
      onToolChange({ ...tool, type: DEFAULT_NOTE_TYPE });
    }
  }

  function toggle() {
    onActivate?.();
    if (open) {
      close();
      return;
    }
    open = true;
  }

  $effect(() => {
    if (!open) {
      return;
    }
    return pushDismissLayer(close);
  });

  $effect(() => {
    if (!active && open) {
      close();
    }
  });
</script>


<div
  class="absolute bottom-3 left-2 z-[calc(var(--layer-panel)-1)] flex flex-col-reverse items-start gap-1"
  data-testid="note-tool"
>
  <Button
    variant="secondary"
    size="icon"
    title={open ? t('app.modal.close') : t('app.bookBar.tool')}
    ariaLabel={open ? t('app.modal.close') : t('app.bookBar.tool')}
    ariaPressed={open}
    testId={open ? 'note-tool-close' : 'note-tool-toggle'}
    onclick={toggle}
  >
    <Icon name={open ? 'close' : 'pencil'} />
  </Button>

  {#if open}
    <div
      class="flex w-[13rem] flex-col gap-2 rounded-box bg-base-100 p-2 border border-line"
      data-testid="note-tool-menu"
      role="dialog"
      aria-label={t('app.bookBar.tool')}
    >
      <Menu ariaLabel={t('app.note.typeLabel')}>
        {#each typeOptions as type (type)}
          <MenuItem active={tool.type === type} onclick={() => selectType(type)}>
            <span class="flex min-w-0 items-center gap-2">
              <Icon name={type} class="size-4 shrink-0" />
              <span class="min-w-0 flex-1 truncate">{noteTypeLabel(type)}</span>
            </span>
          </MenuItem>
        {/each}
      </Menu>

      {#if tool.type === 'shape' && typeOptions.includes('shape')}
        
        <div data-testid="note-tool-shape">
          <SegmentedControl
            items={shapeItems}
            value={tool.shape}
            ariaLabel={t('app.note.shapeLabel')}
            onchange={selectShape}
          />
        </div>

        <ColorPicker
          colors={colorSwatches}
          onpick={(id) => selectColor(id as NoteColor)}
          ariaLabel={t('app.note.colorMenuLabel')}
          testIdPrefix="note-tool-color"
          size="sm"
        />
      {/if}
    </div>
  {/if}
</div>
