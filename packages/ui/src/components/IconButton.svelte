<script lang="ts" module>
  export type IconButtonAction = 'add' | 'delete' | 'edit' | 'refresh';
</script>

<script lang="ts">
  import { t, type MessageKey } from '@context/i18n';
  import Button from './Button.svelte';
  import Icon, { type IconName } from './Icon.svelte';

  interface Props {
    action: IconButtonAction;
    onclick?: (event: MouseEvent) => void;
    title?: string;
    ariaLabel?: string;
    size?: 'md' | 'sm' | 'icon';
    disabled?: boolean;
    class?: string;
  }

  const ACTIONS: Record<
    IconButtonAction,
    { variant: 'primary' | 'secondary' | 'ghost-danger'; title: MessageKey; icon: IconName }
  > = {
    add: { variant: 'primary', title: 'app.action.add', icon: 'plus' },
    delete: { variant: 'ghost-danger', title: 'app.action.delete', icon: 'trash' },
    edit: { variant: 'secondary', title: 'app.action.edit', icon: 'pencil' },
    refresh: { variant: 'secondary', title: 'app.action.refresh', icon: 'refresh' },
  };

  let {
    action,
    onclick,
    title,
    ariaLabel,
    size = 'icon',
    disabled = false,
    class: className = '',
  }: Props = $props();

  const spec = $derived(ACTIONS[action]);

  const label = $derived(title ?? t(spec.title));
</script>

<Button
  variant={spec.variant}
  {size}
  title={label}
  ariaLabel={ariaLabel ?? label}
  {disabled}
  {onclick}
  class={className}
>
  <Icon name={spec.icon} />
</Button>
