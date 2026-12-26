<script lang="ts">
 import { Checkbox as CheckboxPrimitive } from 'bits-ui';
 import { cn } from '../utils';

 interface Props {
 /** Состояние флажка. */
 checked?: boolean;
 /** Идентификатор для label. */
 id?: string;
 /** Недоступность. */
 disabled?: boolean;
 /** Дополнительные классы. */
 class?: string;
 /** Обработчик изменения. */
 onchange?: (event: Event & { currentTarget: HTMLInputElement }) => void;
 }

 let {
 checked = $bindable(false),
 id,
 disabled = false,
 class: className = '',
 onchange,
 }: Props = $props();

 /** Передача изменения в совместимом с прежним контрактом виде.
 *
 * Потребители читают значение как `event.currentTarget.checked`, поэтому
 * примитив Bits UI (колбэк `onCheckedChange`) оборачивается в объект-событие.
 */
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
