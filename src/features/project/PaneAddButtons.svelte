<script lang="ts">
  import { t } from '@context/i18n';
  import { ActionGroup, Button, Icon } from '@context/ui';
  import type { PaneDirection, ProjectLayout } from './project';

  interface Props {
    layout: ProjectLayout;
    limitReached?: boolean;
    limit?: number;
    onAdd?: (direction: PaneDirection) => void;
  }

  let { layout, limitReached = false, limit = 0, onAdd }: Props = $props();

  const directions: {
    direction: PaneDirection;
    icon: 'chevron-left' | 'chevron-right' | 'chevron-up' | 'chevron-down';
    label: string;
  }[] = $derived(
    layout === 'rows'
      ? [
          { direction: 'before', icon: 'chevron-up', label: t('app.project.pane.addAbove') },
          { direction: 'after', icon: 'chevron-down', label: t('app.project.pane.addBelow') },
        ]
      : [
          { direction: 'before', icon: 'chevron-left', label: t('app.project.pane.addLeft') },
          { direction: 'after', icon: 'chevron-right', label: t('app.project.pane.addRight') },
        ],
  );

  function titleFor(label: string): string {
    return limitReached ? t('app.project.pane.limitReached', { count: limit }) : label;
  }
</script>


<ActionGroup
  ariaLabel={t('app.project.pane.addGroup')}
  testId="open-books-pane-buttons"
  class="h-7 gap-0 overflow-hidden p-0 pointer-coarse:h-11"
>
  {#each directions as item (item.direction)}
    <Button
      variant="secondary"
      size="icon"
      class="join-item size-7 [&_svg]:size-3.5 pointer-coarse:size-11"
      title={titleFor(item.label)}
      ariaLabel={item.label}
      testId="open-books-pane-{item.direction}"
      disabled={limitReached}
      onclick={() => onAdd?.(item.direction)}
    >
      <Icon name={item.icon} />
    </Button>
  {/each}
</ActionGroup>
