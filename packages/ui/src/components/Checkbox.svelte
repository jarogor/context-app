<script lang="ts">
 import { Checkbox as CheckboxPrimitive } from 'bits-ui';
 import { cn } from '../utils';

 interface Props {
 checked?: boolean;
 id?: string;
 disabled?: boolean;
 class?: string;
 onchange?: (event: Event & { currentTarget: HTMLInputElement }) => void;
 }

 let {
 checked = $bindable(false),
 id,
 disabled = false,
 class: className = '',
 onchange,
 }: Props = $props();

 function handleChange(value: boolean) {
 onchange?.({
 currentTarget: { checked: value },
 } as unknown as Event & { currentTarget: HTMLInputElement });
 }
</script>

<CheckboxPrimitive.Root
 bind:checked
 {id}
 {disabled}
 onCheckedChange={handleChange}
 class={cn(
 'checkbox checkbox-primary',
 className,
 )}
>
 {#snippet children(_)}
 <span class="sr-only"></span>
 {/snippet}
</CheckboxPrimitive.Root>
