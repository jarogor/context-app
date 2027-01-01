<script lang="ts">
  import { t } from '@context/i18n';
  import { Button, Icon, IconButton, Input } from '@context/ui';

  import type { Snippet } from 'svelte';

  type Mode = 'view' | 'edit' | 'add';

  interface Props {
    label: string;
    ariaLabel: string;
    testId: string;
    value: string;
    kind?: 'file' | 'network';
    onSave: (location: string, kind: 'file' | 'network') => void;
    onChooseFolder: () => void;
    onReset?: () => void;
    onAdd?: (location: string, kind: 'file' | 'network') => void;
    addLabel?: string;
    extra?: Snippet;
  }

  let {
    label,
    ariaLabel,
    testId,
    value,
    kind = 'file',
    onSave,
    onChooseFolder,
    onReset,
    onAdd,
    addLabel = '',
    extra,
  }: Props = $props();

  let mode = $state<Mode>('view');

  let draft = $state('');

  let draftKind = $state<'file' | 'network'>('file');

  let field = $state<HTMLInputElement | undefined>();

  $effect(() => {
    if (mode !== 'view' && field) {
      field.focus();
    }
  });

  function startEdit() {
    draft = value;
    draftKind = kind;
    mode = 'edit';
  }

  function startAdd() {
    draft = '';
    draftKind = 'file';
    mode = 'add';
  }

  function cancel() {
    mode = 'view';
  }

  function detectKind(location: string): 'file' | 'network' {
    return /^https?:\/\//i.test(location) ? 'network' : 'file';
  }

  function commit() {
    const location = draft.trim();
    if (!location) {
      return;
    }
    const adding = mode === 'add';
    mode = 'view';
    if (adding) {
      onAdd?.(location, detectKind(location));
    } else {
      onSave(location, draftKind);
    }
  }
</script>

<div class="flex flex-col gap-2">
  
  <div class="flex flex-wrap items-center justify-between gap-2">
    <span class="role-body">{label}</span>
    <div class="flex items-center gap-2">
      {#if extra}
        {@render extra()}
      {/if}
      {#if onAdd}
        <Button
          variant="secondary"
          size="icon"
          title={addLabel || t('app.action.add')}
          ariaLabel={addLabel || t('app.action.add')}
          disabled={mode !== 'view'}
          onclick={startAdd}
        >
          <Icon name="plus" />
        </Button>
      {/if}
      <IconButton
        action="edit"
        title={t('app.action.edit')}
        ariaLabel={`${t('app.action.edit')}: ${label}`}
        disabled={mode !== 'view'}
        onclick={startEdit}
      />
    </div>
  </div>

  {#if value}
    <code class="break-all role-mono text-base-content/70" data-testid={testId}
      >{value}</code
    >
  {:else}
    <p class="role-body text-base-content/70">{t('app.store.appSourceNone')}</p>
  {/if}

  
  {#if mode !== 'view'}
    <div class="flex flex-wrap items-center gap-2">
      <div class="min-w-[12rem] flex-1">
        <Input
          bind:element={field}
          bind:value={draft}
          placeholder={t('app.store.sourcePlaceholder')}
          ariaLabel={mode === 'add' ? addLabel || ariaLabel : ariaLabel}
          onkeydown={(event) => {
            if (event.key === 'Enter') {
              commit();
            }
          }}
        />
      </div>
      {#if mode === 'edit' && onReset}
        
        <Button
          variant="secondary"
          size="sm"
          onclick={() => {
            mode = 'view';
            onReset();
          }}
        >
          {t('app.store.sourceReset')}
        </Button>
      {/if}
      <Button
        variant="secondary"
        size="icon"
        title={t('app.store.chooseFolder')}
        ariaLabel={t('app.store.chooseFolder')}
        onclick={onChooseFolder}
      >
        <Icon name="folder" />
      </Button>
      <Button
        variant="secondary"
        size="icon"
        title={t('app.reader.cancel')}
        ariaLabel={t('app.reader.cancel')}
        onclick={cancel}
      >
        <Icon name="close" />
      </Button>
      <Button
        variant="primary"
        size="icon"
        title={t('app.action.save')}
        ariaLabel={t('app.action.save')}
        disabled={!draft.trim()}
        onclick={commit}
      >
        <Icon name="check" />
      </Button>
    </div>
  {/if}
</div>
