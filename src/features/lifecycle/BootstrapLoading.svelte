<script lang="ts">
  import { t } from '@context/i18n';

  interface Props {
    message?: string;
  }

  let { message }: Props = $props();
</script>

<div class="boot-screen" data-testid="bootstrap-loading">
  <svg class="boot-spinner" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" opacity="0.25" />
    <path
      d="M12 2a10 10 0 0 1 10 10"
      stroke="currentColor"
      stroke-width="4"
      stroke-linecap="round"
    />
  </svg>
  <p>{message ?? t('app.boot.loading')}</p>
</div>
