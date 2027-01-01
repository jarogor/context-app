<script lang="ts">
 import { t } from '@context/i18n';
 import { cn } from '../utils';
 import Icon from './Icon.svelte';

 interface Props {
 value?: string;
 placeholder?: string;
 ariaLabel?: string;
 shown?: number;
 total?: number;
 showCounter?: boolean;
 counterTestId?: string;
 clearable?: boolean;
 disabled?: boolean;
 element?: HTMLInputElement;
 oninput?: (event: Event & { currentTarget: HTMLInputElement }) => void;
 onkeydown?: (event: KeyboardEvent) => void;
 class?: string;
 }

 let {
 value = $bindable(''),
 placeholder = '',
 ariaLabel = '',
 shown,
 total,
 showCounter = shown !== undefined && total !== undefined,
 counterTestId,
 clearable = false,
 disabled = false,
 element = $bindable(),
 oninput,
 onkeydown,
 class: className = '',
 }: Props = $props();

 const counterLabel = $derived(
 shown !== undefined && total !== undefined ? t('app.search.filter', { shown, total }) : '',
 );

 function clear() {
 value = '';
 oninput?.({ currentTarget: { value: ''} } as unknown as Event & {
 currentTarget: HTMLInputElement;
 });
 }
</script>

<div
 class={cn(
 'input flex w-full min-w-0 items-center gap-2 border-base-content/15 bg-base-100',
 disabled && 'cursor-not-allowed opacity-50',
 className,
 )}
 data-search-field
>
 <Icon name="search" class="text-base-content/70 h-4 w-4 shrink-0" />
 <input
 bind:this={element}
 type="text"
 {placeholder}
 {disabled}
 aria-label={ariaLabel}
 bind:value
 {oninput}
 {onkeydown}
 class="min-w-0 flex-1 bg-transparent py-1 text-sm pointer-coarse:text-base"
 />
 {#if showCounter && counterLabel}
 <span
 class="role-caption shrink-0 whitespace-nowrap text-base-content/70 tabular-nums"
 data-testid={counterTestId}
 >
 {counterLabel}
 </span>
 {/if}
 {#if clearable && value}
 <button
 type="button"
 aria-label={t('app.search.clear')}
 title={t('app.search.clearTitle')}
 class="text-base-content/70 hover:text-base-content flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-field hover:bg-base-content/10"
 onclick={clear}
 >
 <Icon name="close" class="h-3.5 w-3.5" />
 </button>
 {/if}
</div>
