<script lang="ts" module>
 import type { IconName } from './Icon.svelte';
</script>

<script lang="ts">
 import { t } from '@context/i18n';
 import Icon from './Icon.svelte';
 import { cn } from '../utils';

 interface Props {
 value?: string;
 type?: string;
 placeholder?: string;
 ariaLabel?: string;
 id?: string;
 icon?: IconName;
 disabled?: boolean;
 class?: string;
 style?: string;
 clearable?: boolean;
 element?: HTMLInputElement;
 oninput?: (event: Event & { currentTarget: HTMLInputElement }) => void;
 onkeydown?: (event: KeyboardEvent) => void;
 onblur?: () => void;
 }

 let {
 value = $bindable(''),
 type = 'text',
 placeholder = '',
 ariaLabel,
 id,
 icon,
 disabled = false,
 class: className = '',
 style,
 clearable = false,
 element = $bindable(),
 oninput,
 onkeydown,
 onblur,
 }: Props = $props();

 function clear() {
 value = '';
 oninput?.({ currentTarget: { value: ''} } as unknown as Event & {
 currentTarget: HTMLInputElement;
 });
 }

 const fieldClass =
 'input w-full min-w-0 border-base-content/15 bg-base-100 pointer-coarse:text-base';
</script>

{#if icon}
 <div class={cn('relative', className)}>
 <Icon
 name={icon}
 class="text-base-content/70 pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2"
 />
 <input
 bind:this={element}
 {id}
 {type}
 {placeholder}
 {disabled}
 aria-label={ariaLabel}
 bind:value
 {oninput}
 {onkeydown}
 {onblur}
 class={cn(fieldClass, clearable && value ? 'pr-10 pl-10': 'pl-9')}
 {style}
 />
 {#if clearable && value}
 <button
 type="button"
 aria-label={t('app.search.clear')}
 title={t('app.search.clearTitle')}
 class="text-base-content/70 hover:text-base-content absolute top-1/2 right-2 flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-field hover:bg-base-content/10"
 onclick={clear}
 >
 <Icon name="close" class="h-3.5 w-3.5" />
 </button>
 {/if}
 </div>
{:else}
 <div class="relative">
 <input
 bind:this={element}
 {id}
 {type}
 {placeholder}
 {disabled}
 aria-label={ariaLabel}
 bind:value
 {oninput}
 {onkeydown}
 {onblur}
 class={cn(fieldClass, className, clearable && value && 'pr-10')}
 {style}
 />
 {#if clearable && value}
 <button
 type="button"
 aria-label={t('app.search.clear')}
 title={t('app.search.clearTitle')}
 class="text-base-content/70 hover:text-base-content absolute top-1/2 right-2 flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-field hover:bg-base-content/10"
 onclick={clear}
 >
 <Icon name="close" class="h-3.5 w-3.5" />
 </button>
 {/if}
 </div>
{/if}
