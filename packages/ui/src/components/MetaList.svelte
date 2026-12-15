<script lang="ts" module>
  import type { IconName } from './Icon.svelte';

  /** Элемент метаинформации пункта списка: иконка/подпись и значение. */
  export interface MetaItem {
    /** Иконка перед значением; заменяет подпись, когда дата одна. */
    icon?: IconName;
    /** Короткая метка перед значением вместо иконки (например, формат файла). */
    badge?: string;
    /** Подпись-контекст (например, «Изменён»); нужна, когда дат несколько. */
    label?: string;
    /** Подпись после значения (например, «отсутствует» у пути). */
    labelAfter?: string;
    /** Значение метаинформации. */
    value: string;
    /**
     * Начать элемент с новой строки в раскладке `row`.
     *
     * Нужен там, где значения разного смысла стоят рядом: дата и проект
     * читаются вместе, а книга — отдельной строкой.
     */
    breakBefore?: boolean;
    /** Выделить значение (например, «текущее»). */
    strong?: boolean;
    /** Показать значение моноширинным шрифтом как целое (путь к файлу). */
    mono?: boolean;
    /**
     * Служебное значение-ориентир: мельче обычного и моноширинное, без
     * подложки. Путь к файлу нужен, чтобы узнать книгу, но не должен
     * перетягивать внимание с названия.
     */
    hint?: boolean;
    /** Подсказка; по умолчанию совпадает со значением. */
    title?: string;
    /** Метка значения для тестов. */
    testId?: string;
    /** Тон значения: обычный или предупреждающий (например, отсутствующий путь). */
    tone?: 'danger';
  }
</script>

<script lang="ts">
  import Icon from './Icon.svelte';
  import FormatBadge from './FormatBadge.svelte';
  import { cn } from '../utils';

  interface Props {
    /** Элементы метаинформации в порядке показа. */
    items: MetaItem[];
    /**
     * Раскладка элементов.
     *
     * `row` (по умолчанию) — одной строкой с переносом, как служебная подпись
     * строки. `column` — каждый элемент своей строкой: там, где значений
     * несколько и они разного смысла (дата, проект, книга), строка сливала бы
     * их в одно предложение.
     */
    direction?: 'row' | 'column';
    /** Дополнительные классы. */
    class?: string;
  }

  let { items, direction = 'row', class: className = '' }: Props = $props();
</script>

<div
  class={cn(
    'flex w-full role-caption text-[var(--meta-ink,var(--muted-foreground))]',
    direction === 'column'
      ? 'flex-col items-start gap-y-1'
      : 'flex-wrap items-center gap-x-3 gap-y-1',
    className,
  )}
>
  {#each items as item, index (index)}
    {#if item.breakBefore && direction === 'row'}
      <span class="basis-full" aria-hidden="true"></span>
    {/if}
    <span
      class="inline-flex min-w-0 items-center gap-1"
      title={item.title ?? item.value}
      aria-label={item.icon || item.label ? `${item.label ?? ''} ${item.value}`.trim() : undefined}
    >
      {#if item.icon}
        <Icon name={item.icon} class="h-3.5 w-3.5" />
      {/if}
      {#if item.badge}
        <!-- Метка вместо иконки: короткое служебное значение (формат файла).
             Подложка метки выводится из подписи, а не из поверхности темы: на
             цветной заливке светлая подложка со светлой подписью не читалась.
             Вид метки — общий компонент системы, тот же, что в строке книги. -->
        <FormatBadge label={item.badge} testId={`${item.testId ?? 'meta'}-badge`} />
      {/if}
      {#if item.label}
        <span class="shrink-0">{item.label}</span>
      {/if}
      <span
        class={cn(
          'min-w-0 truncate',
          item.strong ? 'font-medium text-[var(--meta-strong-ink,var(--foreground))]' : '',
          item.tone === 'danger' ? 'text-[var(--destructive)]' : '',
          item.hint ? 'font-mono text-[0.85em] opacity-80' : '',
          item.mono
            ? 'rounded-[calc(var(--radius)*0.5)] bg-[var(--code-surface)] px-1 font-mono text-[0.95em]'
            : '',
        )}
        data-testid={item.testId}
      >
        {item.value}
      </span>
      {#if item.labelAfter}
        <span class="shrink-0">{item.labelAfter}</span>
      {/if}
    </span>
  {/each}
</div>
