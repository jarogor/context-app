<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { Button, Icon, IconButton, Input, Textarea } from '@context/ui';
  import { t } from '@context/i18n';

  interface Props {
    noteId: string;
    initialTitle: string;
    initialComment: string;
    onCommit: (noteId: string, details: { title: string; comment: string }) => void;
    onCancel: () => void;
  }

  let { noteId, initialTitle, initialComment, onCommit, onCancel }: Props = $props();

  let title = $state(untrack(() => initialTitle));

  let comment = $state(untrack(() => initialComment));

  function commit() {
    onCommit(noteId, { title, comment });
  }

  function clearComment() {
    comment = '';
  }

  onMount(() => {
    const editor = document.querySelector('[data-testid="notes-item-editor"]');
    if (editor && typeof editor.scrollIntoView === 'function') {
      editor.scrollIntoView({ block: 'end' });
    }
  });
</script>

<div
  class="mt-2 flex flex-col gap-2 pt-2"
  data-testid="notes-item-editor"
>
  <Input
    bind:value={title}
    placeholder={t('app.notes.editor.titlePlaceholder')}
    ariaLabel={t('app.notes.editor.titleLabel')}
  />
  <Textarea
    bind:value={comment}
    placeholder={t('app.notes.editor.commentPlaceholder')}
    ariaLabel={t('app.notes.editor.commentLabel')}
    rows={3}
  />
  <div class="flex items-center justify-between gap-2">
    
    <IconButton
      action="delete"
      title={t('app.notes.editor.deleteComment')}
      ariaLabel={t('app.notes.editor.deleteComment')}
      disabled={!comment}
      onclick={clearComment}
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
        onclick={commit}
      >
        <Icon name="check" />
      </Button>
    </div>
  </div>
</div>
