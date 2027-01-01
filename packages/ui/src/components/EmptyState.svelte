<script lang="ts">
  import type { Snippet } from 'svelte';
  import Icon, { type IconName } from './Icon.svelte';
  import { cn } from '../utils';

  interface Props {
    icon?: IconName;
    title: string;
    description?: string;
    action?: Snippet;
    testId?: string;
    class?: string;
  }

  let {
    icon,
    title,
    description = '',
    action,
    testId,
    class: className = '',
  }: Props = $props();
</script>

<div
  class={cn(
    'flex flex-col items-center justify-center gap-2 px-6 py-12 text-center',
    className,
  )}
  data-testid={testId}
>
  {#if icon}
    <span
      class="text-base-content/70 flex size-12 items-center justify-center rounded-full border border-base-content/10 bg-base-100"
      aria-hidden="true"
    >
      <Icon name={icon} class="h-6 w-6" />
    </span>
  {/if}
  <p class="role-heading mt-1 text-base-content">{title}</p>
  {#if description}
    <p class="max-w-[28rem] role-body text-base-content/70">{description}</p>
  {/if}
  {#if action}
    <div class="mt-2">{@render action()}</div>
  {/if}
</div>
