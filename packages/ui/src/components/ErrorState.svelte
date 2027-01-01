<script lang="ts">
  import { t } from '@context/i18n';
  import Icon from './Icon.svelte';
  import Button from './Button.svelte';
  import { cn } from '../utils';

  interface Props {
    message: string;
    retryLabel?: string;
    onretry?: () => void;
    testId?: string;
    class?: string;
  }

  let {
    message,
    retryLabel,
    onretry,
    testId,
    class: className = '',
  }: Props = $props();
</script>

<div
  class={cn(
    'alert alert-error alert-soft flex flex-wrap items-center gap-2 px-3 py-2 role-body',
    className,
  )}
  data-testid={testId}
  role="alert"
>
  <Icon name="flag" class="h-4 w-4 shrink-0" />
  <span class="min-w-0 flex-1 break-words">{message}</span>
  {#if onretry}
    <Button variant="secondary" size="sm" onclick={onretry}>
      {retryLabel ?? t('app.action.retry')}
    </Button>
  {/if}
</div>
