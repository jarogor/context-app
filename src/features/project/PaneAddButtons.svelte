<script lang="ts">
  import { t } from '@context/i18n';
  import { ActionGroup, Button, Icon } from '@context/ui';
  import type { PaneDirection, ProjectLayout } from './project';

  /**
   * Кнопки добавления области к вкладке.
   *
   * Один компонент на оба места, где вкладку открывают областью: кнопки стоят
   * группой в строке списка вкладок. Направление задаёт раскладка проекта:
   * рядом — «слева/справа», друг под другом — «сверху/снизу». Смысл кнопки —
   * именно добавление области, поэтому подсказка называется «Добавить», а не
   * «Показать»: вкладка уже открыта, добавляется место рядом с ней.
   */
  interface Props {
    /** Раскладка областей: от неё зависят направления и иконки. */
    layout: ProjectLayout;
    /** Предел областей достигнут: кнопки гаснут и объясняют почему. */
    limitReached?: boolean;
    /** Предел областей: число в подсказке. */
    limit?: number;
    /** Добавление области рядом с этой вкладкой. */
    onAdd?: (direction: PaneDirection) => void;
  }

  let { layout, limitReached = false, limit = 0, onAdd }: Props = $props();

  /** Кнопки по направлениям: подпись и иконка зависят от раскладки. */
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

  /** Подсказка кнопки: при достигнутом пределе объясняет причину. */
  function titleFor(label: string): string {
    return limitReached ? t('app.project.pane.limitReached', { count: limit }) : label;
  }
</script>

<!--
  Группа кнопок, а не две отдельные: они делают одно дело — добавляют область
  рядом с вкладкой, — и читаются одним блоком. Кнопки стоят вплотную, без зазора
  и без собственного скругления: форму задаёт сама группа (скругление и обрезка
  по краю), поэтому половинки не выглядят двумя плашками рядом, а одна сплошная
  поверхность делится на два действия. Высота группы приведена к кнопкам строки
  (`h-7`), поэтому она не выше меню оформления рядом.
-->
<ActionGroup
  ariaLabel={t('app.project.pane.addGroup')}
  testId="open-books-pane-buttons"
  class="h-7 gap-0 overflow-hidden p-0 pointer-coarse:h-11"
>
  {#each directions as item (item.direction)}
    <Button
      variant="ghost"
      size="icon"
      class="size-7 rounded-none [&_svg]:size-[0.875em] pointer-coarse:size-11"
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
