<script lang="ts" module>
  import { type VariantProps, tv } from 'tailwind-variants';

  export const badgeVariants = tv({
    base: 'badge rounded-full text-xs',
    variants: {
      variant: {
        default: 'badge-primary',
        muted: 'badge-ghost',
        outline: 'badge-outline',
        success: 'badge-success',
        warning: 'badge-warning',
        danger: 'badge-error',
      },
    },
    defaultVariants: {
      variant: 'muted',
    },
  });

  export type BadgeVariant = VariantProps<typeof badgeVariants>['variant'];
</script>

<script lang="ts">
  import type { Snippet } from 'svelte';
  import { cn } from '../utils';

  interface Props {
    variant?: 'default' | 'muted' | 'outline' | 'success' | 'warning' | 'danger';
    class?: string;
    style?: string;
    title?: string;
    testId?: string;
    children: Snippet;
  }

  let {
    variant = 'muted',
    class: className = '',
    style,
    title,
    testId,
    children,
  }: Props = $props();
</script>

<span class={cn(badgeVariants({ variant }), className)} {style} {title} data-testid={testId}>
  {@render children()}
</span>
