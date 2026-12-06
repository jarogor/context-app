<script lang="ts" module>
  /** Состояние сущности, которое показывает точка. */
  export type StatusTone = 'active' | 'idle' | 'unavailable';
</script>

<script lang="ts">
  import { cn } from '../utils';

  /**
   * Точка состояния сущности: проект, библиотека, набор.
   *
   * Один вид на всё приложение: зелёная — выбрана сейчас, серая — доступна, но
   * не выбрана, красная — недоступна (каталог не найден). Метка читается
   * цветом, а смысл остаётся в доступном имени: цвет — не единственный носитель
   * состояния.
   */
  interface Props {
    /** Состояние сущности. */
    tone: StatusTone;
    /** Доступное имя состояния: что именно означает цвет. */
    label: string;
    /** Метка для тестов. */
    testId?: string;
    /** Дополнительные классы. */
    class?: string;
  }

  let { tone, label, testId, class: className = '' }: Props = $props();

  /** Цвет точки по состоянию: успех, нейтраль, ошибка. */
  const toneClasses: Record<StatusTone, string> = {
    active: 'bg-[var(--success)]',
    idle: 'bg-[var(--muted-foreground)]',
    unavailable: 'bg-[var(--destructive)]',
  };
</script>

<span
  class={cn('size-2.5 shrink-0 rounded-full', toneClasses[tone], className)}
  role="img"
  aria-label={label}
  title={label}
  data-testid={testId}
  data-tone={tone}
></span>
