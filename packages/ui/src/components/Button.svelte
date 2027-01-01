<script lang="ts" module>
  import { type VariantProps, tv } from 'tailwind-variants';

  export const buttonVariants = tv({
    base: 'btn font-medium',
    variants: {
      variant: {
        primary: 'btn-primary',
        selected: 'bg-selected text-base-content hover:bg-selected',
        secondary: 'btn-soft bg-control text-base-content hover:bg-control-hover',
        ghost: 'btn-ghost hover:bg-hover',
        danger: 'btn-error',
        'ghost-danger': 'btn-ghost text-error hover:bg-error/10'
      },
      size: {
        md: '',
        sm: 'btn-sm',
        icon: 'btn-square'
      }
    },
    defaultVariants: {
      variant: 'secondary',
      size: 'md'
    }
  });

  export type ButtonVariant = VariantProps<typeof buttonVariants>['variant'];
</script>

<script lang="ts">
  import type { Snippet } from 'svelte';
  import { cn } from '../utils';

  interface Props {
    variant?: 'primary' | 'selected' | 'secondary' | 'ghost' | 'danger' | 'ghost-danger';
    size?: 'md' | 'sm' | 'icon';
    type?: 'button' | 'submit';
    disabled?: boolean;
    class?: string;
    title?: string;
    ariaLabel?: string;
    testId?: string;
    ariaPressed?: boolean;
    ariaCurrent?: 'page';
    ariaSelected?: boolean;
    role?: string;
    ariaExpanded?: boolean;
    onclick?: (event: MouseEvent) => void;
    children: Snippet;
  }

  let {
    variant = 'secondary',
    size = 'md',
    type = 'button',
    disabled = false,
    class: className = '',
    title,
    ariaLabel,
    testId,
    ariaPressed,
    ariaCurrent,
    ariaSelected,
    role,
    ariaExpanded,
    onclick,
    children
  }: Props = $props();
</script>

<button
  {type}
  {disabled}
  {title}
  aria-label={ariaLabel}
  aria-pressed={ariaPressed}
  aria-current={ariaCurrent}
  aria-selected={ariaSelected}
  {role}
  aria-expanded={ariaExpanded}
  data-testid={testId}
  {onclick}
  class={cn(buttonVariants({ variant, size }), className)}
>
  {@render children()}
</button>
