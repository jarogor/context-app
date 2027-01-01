<script lang="ts">
 import { cn } from '../utils';

 interface Props {
 value?: string;
 placeholder?: string;
 id?: string;
 disabled?: boolean;
 ariaLabel?: string;
 rows?: number;
 class?: string;
 oninput?: (event: Event & { currentTarget: HTMLTextAreaElement }) => void;
 onkeydown?: (event: KeyboardEvent) => void;
 element?: HTMLTextAreaElement;
 }

 let {
 value = $bindable(''),
 placeholder = '',
 id,
 disabled = false,
 ariaLabel,
 rows,
 class: className = '',
 oninput,
 onkeydown,
 element = $bindable(),
 }: Props = $props();
</script>

<textarea
 bind:this={element}
 {id}
 {placeholder}
 {disabled}
 {rows}
 aria-label={ariaLabel}
 bind:value
 {oninput}
 {onkeydown}
 spellcheck="false"
 class={cn(
 'textarea w-full bg-base-100 border border-line-strong',
 className,
 )}
></textarea>
