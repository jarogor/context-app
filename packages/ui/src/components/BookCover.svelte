<script lang="ts">
  import { cn } from '../utils';
  import BookCoverPlaceholder from './BookCoverPlaceholder.svelte';

  interface Props {
    src?: string | null;
    alt?: string;
    class?: string;
    imgClass?: string;
    testId?: string;
  }

  let { src = null, alt = '', class: className = '', imgClass = '', testId }: Props = $props();

  let failed = $state(false);

  $effect(() => {
    void src;
    failed = false;
  });

  const showImage = $derived(Boolean(src) && !failed);
</script>

{#if showImage}
  <span
    class={cn(
      'block aspect-[2/3] w-full overflow-hidden rounded-field border border-base-content/10 bg-base-300',
      className,
    )}
    data-testid={testId}
  >
    <img class={cn('h-full w-full object-cover', imgClass)} src={src} {alt} onerror={() => (failed = true)} />
  </span>
{:else}
  <BookCoverPlaceholder class={className} {testId} />
{/if}
