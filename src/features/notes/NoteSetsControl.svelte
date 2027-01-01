<script lang="ts">
  import { t } from '@context/i18n';
  import { ActionMenu, Button, Input, Select, type MenuAction } from '@context/ui';
  import type { NoteSetSummary } from './notes';
  import { pushDismissLayer } from '../hotkeys/dismiss-layer';

  interface Props {
    sets: NoteSetSummary[];
    activeSetId: string | null;
    onSelect: (setId: string) => void;
    onCreate: (name: string) => void;
    onRename: (setId: string, name: string) => void;
    onRemove: (setId: string) => void;
  }

  let { sets, activeSetId, onSelect, onCreate, onRename, onRemove }: Props = $props();

  let creating = $state(false);

  let newSetName = $state('');

  let renaming = $state(false);

  let renameName = $state('');

  $effect(() => {
    if (!creating && !renaming) {
      return;
    }
    return pushDismissLayer(() => {
      creating = false;
      renaming = false;
    });
  });

  const activeSet = $derived(sets.find((set) => set.id === activeSetId) ?? null);

  const setOptions = $derived(
    sets.map((set) => ({ value: set.id, label: `${set.name} (${set.noteCount})` })),
  );

  const setActions = $derived<MenuAction[]>([
    { id: 'create', label: t('app.notes.sets.new') },
    { id: 'rename', label: t('app.notes.sets.rename'), disabled: !activeSet },
    {
      id: 'delete',
      label: t('app.notes.sets.delete'),
      destructive: true,
      disabled: !activeSet,
    },
  ]);

  function startCreate() {
    creating = true;
    renaming = false;
    newSetName = '';
  }

  function commitCreate() {
    const name = newSetName.trim();
    if (!name) {
      return;
    }
    onCreate(name);
    creating = false;
    newSetName = '';
  }

  function startRename() {
    if (!activeSet) {
      return;
    }
    renaming = true;
    creating = false;
    renameName = activeSet.name;
  }

  function commitRename() {
    if (!activeSet) {
      return;
    }
    const name = renameName.trim();
    if (name) {
      onRename(activeSet.id, name);
    }
    renaming = false;
    renameName = '';
  }

  function changeSet(setId: string) {
    if (setId && setId !== activeSetId) {
      onSelect(setId);
    }
  }

  function runSetAction(action: string) {
    if (action === 'create') {
      startCreate();
    }
    if (action === 'rename') {
      startRename();
    }
    if (action === 'delete' && activeSet) {
      onRemove(activeSet.id);
    }
  }
</script>

<div class="flex flex-col gap-2 p-2" data-testid="notes-sets">
  {#if creating}
    <label class="flex flex-col gap-1">
      <span class="role-caption text-base-content/70"
        >{t('app.notes.sets.nameLabel')}</span
      >
      <Input
        bind:value={newSetName}
        placeholder={t('app.notes.sets.new')}
        onkeydown={(event) => {
          if (event.key === 'Enter') {
            commitCreate();
          }
        }}
      />
    </label>
    <div class="flex gap-2">
      <Button variant="primary" size="sm" disabled={!newSetName.trim()} onclick={commitCreate}>
        {t('app.action.create')}
      </Button>
      <Button variant="secondary" size="sm" onclick={() => (creating = false)}
        >{t('app.reader.cancel')}</Button
      >
    </div>
  {:else if renaming}
    <label class="flex flex-col gap-1">
      <span class="role-caption text-base-content/70"
        >{t('app.notes.sets.newName')}</span
      >
      <Input
        bind:value={renameName}
        placeholder={t('app.notes.sets.newName')}
        onkeydown={(event) => {
          if (event.key === 'Enter') {
            commitRename();
          }
        }}
      />
    </label>
    <div class="flex gap-2">
      <Button variant="primary" size="sm" disabled={!renameName.trim()} onclick={commitRename}>
        {t('app.action.save')}
      </Button>
      <Button variant="secondary" size="sm" onclick={() => (renaming = false)}
        >{t('app.reader.cancel')}</Button
      >
    </div>
  {:else}
    <div class="flex items-center gap-2">
      <Select
        value={activeSetId ?? ''}
        items={setOptions}
        placeholder={sets.length === 0 ? t('app.notes.sets.noSets') : t('app.notes.sets.choose')}
        disabled={sets.length === 0}
        ariaLabel={t('app.notes.sets.label')}
        class="min-w-0 flex-1"
        onchange={changeSet}
      />
      <ActionMenu
        ariaLabel={t('app.notes.sets.actionsLabel')}
        title={t('app.action.actions')}
        plain
        items={setActions}
        onselect={runSetAction}
      />
    </div>
  {/if}
</div>
