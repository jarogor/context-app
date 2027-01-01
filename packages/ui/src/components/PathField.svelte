<script lang="ts" module>
</script>

<script lang="ts">
  import { t } from '@context/i18n';
  import Button from './Button.svelte';
  import Icon from './Icon.svelte';
  import { cn } from '../utils';

  interface Props {
    value: string;
    label?: string;
    tone?: 'danger';
    note?: string;
    fit?: boolean;
    nowrap?: boolean;
    class?: string;
    testId?: string;
  }

  let {
    value,
    label = '',
    tone,
    note = '',
    fit = false,
    nowrap = false,
    class: className = '',
    testId,
  }: Props = $props();

  let copied = $state(false);

  let copiedTimer: ReturnType<typeof setTimeout> | undefined;

  async function copy() {
    const text = value.trim();
    if (!text || typeof navigator === 'undefined' || !navigator.clipboard) {
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
      clearTimeout(copiedTimer);
      copiedTimer = setTimeout(() => (copied = false), 1500);
    } catch {
    }
  }
</script>

<div class={cn('flex min-w-0 flex-col gap-1', fit ? 'w-full' : 'w-fit max-w-full', className)}>
  {#if label}
    <span class="role-caption text-base-content/70">{label}</span>
  {/if}
  
  <div
    class="flex min-w-0 items-start gap-1 whitespace-normal rounded-field px-1 py-1 {tone ===
    'danger'
      ? 'bg-base-100 text-error border border-line-strong'
      : 'bg-base-100 border border-line-strong'}"
  >
    
    <Button
      variant="ghost"
      size="icon"
      class="size-7 shrink-0 gap-0 rounded-field p-0 {tone ===
      'danger'
        ? 'text-error hover:text-error'
        : ''}"
      title={copied ? t('app.library.book.pathCopied') : t('app.library.book.copyPath')}
      ariaLabel={t('app.library.book.copyPath')}
      testId="path-copy"
      onclick={copy}
    >
      <Icon name={copied ? 'check' : 'copy'} class="size-[calc(var(--spacing)*3.5)]" />
    </Button>
    
    <span
      class="min-w-0 pr-1 text-xs font-mono leading-[1.5] {nowrap
        ? 'truncate'
        : 'break-all whitespace-pre-wrap'} {fit ? 'flex-1' : ''}"
      title={value}
      data-testid={testId}
    >
      {value}
    </span>
  </div>
  {#if note}
    <span
      class="role-caption {tone === 'danger'
        ? 'text-error'
        : 'text-base-content/70'}"
    >
      {note}
    </span>
  {/if}
</div>
