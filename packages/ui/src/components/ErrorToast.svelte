<script lang="ts">
  interface Props {
    message: string;
  }

  let { message }: Props = $props();
</script>

{#if message}
  
  <div
    class="alert alert-error alert-soft fixed right-[0.5rem] left-[0.5rem] z-[var(--layer-popup)] px-3 py-2 role-body"
    style="bottom: calc(var(--safe-bottom) + var(--overlay-bottom-offset, 0.5rem));"
    role="alert"
  >
    {message}
  </div>
{/if}
