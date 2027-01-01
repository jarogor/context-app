<script lang="ts">
  import { t } from '@context/i18n';
  import {
    ActionMenu,
    Button,
    EmptyState,
    Icon,
    Input,
    SidePanel,
    Skeleton,
    type MenuAction,
    type MenuColor,
  } from '@context/ui';
  import { NOTE_COLORS, noteColorLabel, NOTE_COLOR_SWATCHES, type Note, type NoteColor, type NoteListItem, type NoteSetSummary } from './notes';
  import NoteEntry from './NoteEntry.svelte';
  import NoteSetsControl from './NoteSetsControl.svelte';
  import NoteEditor from './NoteEditor.svelte';

  interface Props {
    items: NoteListItem[];
    sets: NoteSetSummary[];
    activeSetId: string | null;
    loading?: boolean;
    hasBook?: boolean;
    onGoToNote?: (note: Note) => void;
    selectedId?: string | null;
    onDeleteNote?: (noteId: string) => void;
    onChangeColor?: (noteId: string, color: NoteColor) => void;
    onEditNote?: (noteId: string, details: { title: string; comment: string }) => void;
    onSelectSet?: (setId: string) => void;
    onCreateSet?: (name: string) => void;
    onRenameSet?: (setId: string, name: string) => void;
    onRemoveSet?: (setId: string) => void;
    onClose?: () => void;
    onOpenRegistry?: () => void;
  }

  let {
    items,
    sets,
    activeSetId,
    loading = false,
    hasBook = true,
    onGoToNote,
    selectedId = null,
    onDeleteNote,
    onChangeColor,
    onEditNote,
    onSelectSet,
    onCreateSet,
    onRenameSet,
    onRemoveSet,
    onClose,
    onOpenRegistry,
  }: Props = $props();

  let query = $state('');

  let editingNoteId: string | null = $state(null);

  let editingNote: Note | null = $state(null);

  const visible = $derived.by(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) {
      return items;
    }
    return items.filter(
      (item) =>
        item.name.toLowerCase().includes(needle) ||
        item.note.comment.toLowerCase().includes(needle) ||
        item.place.toLowerCase().includes(needle),
    );
  });

  const noteActions: MenuAction[] = $derived([
    { id: 'edit', label: t('app.notes.panel.edit') },
    { id: 'delete', label: t('app.notes.panel.delete'), destructive: true },
  ]);

  function noteColorOptions(current: NoteColor): MenuColor[] {
    return NOTE_COLORS.map((color) => ({
      id: color,
      label: noteColorLabel(color),
      color: NOTE_COLOR_SWATCHES[color],
      selected: color === current,
    }));
  }

  function startEditNote(note: Note) {
    editingNoteId = note.id;
    editingNote = note;
  }

  function cancelEditNote() {
    editingNoteId = null;
    editingNote = null;
  }

  function commitEditNote(noteId: string, details: { title: string; comment: string }) {
    onEditNote?.(noteId, details);
    cancelEditNote();
  }

  function runNoteAction(noteId: string, action: string) {
    if (action === 'delete') {
      onDeleteNote?.(noteId);
    }
    if (action === 'edit') {
      const item = items.find((candidate) => candidate.note.id === noteId);
      if (item) {
        startEditNote(item.note);
      }
    }
  }
</script>

<SidePanel
  title={t('app.notes.panel.title')}
  testId="notes-panel"
  side="right"
  showSearch={hasBook}
  class="w-[var(--notes-panel-width)]"
  {onClose}
>
  {#snippet headerActions()}
    
    {#if onOpenRegistry}
      <Button
        variant="ghost"
        size="icon"
        title={t('app.notes.panel.registry')}
        ariaLabel={t('app.notes.panel.registry')}
        testId="notes-open-registry"
        onclick={onOpenRegistry}
      >
        <Icon name="layers" />
      </Button>
    {/if}
  {/snippet}

  {#snippet search()}
    <Input
        bind:value={query}
        placeholder={t('app.search.notes.placeholder')}
        ariaLabel={t('app.search.notes.placeholder')}
        icon="search"
        clearable
      />
  {/snippet}

  {#if !hasBook}
    <div class="p-4" data-testid="notes-panel-empty">
      <EmptyState
        icon="book"
        title={t('app.notes.panel.noBook.title')}
        description={t('app.notes.panel.noBook.description')}
      />
    </div>
  {:else}
    <NoteSetsControl
      {sets}
      {activeSetId}
      onSelect={(setId) => onSelectSet?.(setId)}
      onCreate={(name) => onCreateSet?.(name)}
      onRename={(setId, name) => onRenameSet?.(setId, name)}
      onRemove={(setId) => onRemoveSet?.(setId)}
    />

    {#if loading && items.length === 0}
      <div class="p-3"><Skeleton rows={3} rowClass="h-10" /></div>
    {:else}
      <ul
        class="m-0 flex min-h-0 flex-1 list-none flex-col gap-2 overflow-y-auto p-2"
        data-testid="notes-list"
      >
        {#each visible as item (item.note.id)}
          <NoteEntry
            {item}
            selected={selectedId === item.note.id}
            onclick={(note) => onGoToNote?.(note)}
          >
            {#snippet actions()}
              <ActionMenu
                ariaLabel={t('app.notes.panel.actionsLabel')}
                title={t('app.action.actions')}
                class="h-7 w-7"
                items={noteActions}
                colors={noteColorOptions(item.note.color)}
                colorsLabel={t('app.notes.panel.colorLabel')}
                oncolorselect={(color) => onChangeColor?.(item.note.id, color as NoteColor)}
                onselect={(action) => runNoteAction(item.note.id, action)}
              />
            {/snippet}
            {#snippet children()}
              {#if editingNoteId === item.note.id && editingNote}
                <NoteEditor
                  noteId={item.note.id}
                  initialTitle={editingNote.title}
                  initialComment={editingNote.comment}
                  onCommit={commitEditNote}
                  onCancel={cancelEditNote}
                />
              {/if}
            {/snippet}
          </NoteEntry>
        {:else}
          <li
            class="px-2 py-4 text-center role-body text-base-content/70"
            data-testid="notes-list-empty"
          >
            {query ? t('app.notes.panel.empty') : t('app.notes.panel.emptyHint')}
          </li>
        {/each}
      </ul>
    {/if}
  {/if}
</SidePanel>
