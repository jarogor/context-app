<script lang="ts">
  import { untrack } from 'svelte';
  import { t } from '@context/i18n';
  import Button from './Button.svelte';
  import Icon from './Icon.svelte';
  import IconButton from './IconButton.svelte';
  import Input from './Input.svelte';
  import Textarea from './Textarea.svelte';

  interface Props {
    label: string;
    value: string;
    multiline?: boolean;
    testId?: string;
    onSave: (value: string) => void;
    onCancel: () => void;
  }

  let { label, value, multiline = false, testId, onSave, onCancel }: Props = $props();

  const removeLabel = $derived(
    multiline ? t('app.action.deleteDescription') : t('app.action.deleteName'),
  );

  let draft = $state(untrack(() => value));

  let field = $state<HTMLInputElement | HTMLTextAreaElement | undefined>();

  $effect(() => {
    field?.focus();
  });

  function handleKey(event: KeyboardEvent) {
    if (event.key !== 'Enter') {
      return;
    }
    if (multiline && !(event.ctrlKey || event.metaKey)) {
      return;
    }
    event.preventDefault();
    save();
  }

  function save() {
    onSave(draft.trim());
  }

  function clear() {
    draft = '';
    save();
  }
</script>

<div class="flex flex-col gap-2" data-testid={testId}>
  {#if multiline}
    <Textarea
      bind:value={draft}
      bind:element={field as HTMLTextAreaElement | undefined}
      placeholder={label}
      ariaLabel={label}
      rows={2}
      onkeydown={handleKey}
    />
  {:else}
    <Input
      bind:value={draft}
      bind:element={field as HTMLInputElement | undefined}
      placeholder={label}
      ariaLabel={label}
      onkeydown={handleKey}
    />
  {/if}
  <div class="flex items-center justify-between gap-2">
    <IconButton
      action="delete"
      title={removeLabel}
      ariaLabel={removeLabel}
      disabled={!draft}
      onclick={clear}
    />
    <div class="flex items-center gap-2">
      <Button
        variant="secondary"
        size="icon"
        title={t('app.reader.cancel')}
        ariaLabel={t('app.reader.cancel')}
        onclick={onCancel}
      >
        <Icon name="close" />
      </Button>
      <Button
        variant="primary"
        size="icon"
        title={t('app.action.save')}
        ariaLabel={t('app.action.save')}
        onclick={save}
      >
        <Icon name="check" />
      </Button>
    </div>
  </div>
</div>
