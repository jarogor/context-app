<script lang="ts">
  import type { Snippet } from 'svelte';
  import { t } from '@context/i18n';
  import { Button, Icon, type IconName } from '@context/ui';
  import logoMarkup from './context-logo.svg?raw';

  interface Props {
    section: string;
    selection: string | null;
    detail?: string | null;
    sectionIsContext?: boolean;
    mobile: boolean;
    sectionIcon?: IconName;
    sectionColor?: string;
    onSection?: () => void;
    sectionActionLabel?: string;
    leading?: Snippet;
    showLeading?: boolean;
    trailing?: Snippet;
  }

  let {
    section,
    selection,
    detail = null,
    sectionIsContext = true,
    mobile,
    sectionIcon,
    sectionColor,
    onSection,
    sectionActionLabel,
    leading,
    showLeading = false,
    trailing,
  }: Props = $props();

  const contextTitle = $derived(
    selection
      ? `${section}${t('app.context.separator')}${selection}${detail ? `${t('app.context.separator')}${detail}` : ''}`
      : section,
  );
</script>

<header
  class="flex min-h-[var(--context-bar-height)] flex-none items-center gap-2 border-b border-base-content/10 bg-base-100 px-3 tablet:gap-4"
  style="padding-top: var(--safe-top);"
  data-testid="app-bar"
>
  
  {#if mobile}
    <span
      class="text-primary flex size-8 shrink-0 items-center justify-center [&>svg]:size-full"
      data-testid="app-name"
      role="img"
      aria-label={t('app.name')}
      title={t('app.name')}
    >
      {@html logoMarkup}
    </span>
  {/if}
  
  {#if showLeading && leading}
    <span class="-ml-3 flex shrink-0 items-stretch self-stretch" data-testid="app-bar-leading">
      {@render leading()}
    </span>
  {/if}
  
  
  {#snippet sectionTitle()}
    <Icon
      name={sectionIcon ?? 'library'}
      class="size-[calc(var(--spacing)*4)] shrink-0"
      style={sectionColor ? `color: ${sectionColor}` : undefined}
    />
    <span class="min-w-0 truncate role-subtitle text-base-content">{section}</span>
  {/snippet}

  <span
    class="flex min-w-0 items-center gap-1 role-caption text-base-content/70"
    data-testid="app-context"
    title={contextTitle}
  >
    {#if onSection}
      
      <Button
        variant="ghost"
        class="h-auto min-h-0 max-w-full gap-1.5 px-2 py-1"
        title={section}
        ariaLabel={sectionActionLabel ?? section}
        testId="app-context-name"
        onclick={onSection}
      >
        {@render sectionTitle()}
      </Button>
      {#if selection}
        {t('app.context.separator')}<span class="min-w-0 truncate font-semibold">{selection}</span>
      {/if}
    {:else if mobile && selection && sectionIsContext}
      <span class="min-w-0 truncate font-semibold">{selection}</span>{#if detail}{t('app.context.separator')}{detail}{/if}
    {:else}
      
      <span
        class="flex max-w-full min-w-0 items-center gap-1.5 rounded-field px-2 py-1"
        data-testid="app-context-name"
        title={section}
      >
        {@render sectionTitle()}
      </span>
      {#if selection}
        {t('app.context.separator')}<span class="min-w-0 truncate font-semibold">{selection}</span>{#if detail}{t('app.context.separator')}{detail}{/if}
      {/if}
    {/if}
  </span>

  
  {#if trailing}
    <div class="ml-auto flex shrink-0 items-center gap-1">
      {@render trailing()}
    </div>
  {/if}


</header>
