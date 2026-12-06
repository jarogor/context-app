/** Состояние сущности в свойствах и списках.
 *
 * Три состояния, а не флаг «открыт»: активное (выбрано сейчас), доступное
 * (есть, но не выбрано) и недоступное (каталог или файл не найден). Одно
 * перечисление на проекты и библиотеки, чтобы метка читалась одинаково.
 */
export type EntityStatus = 'active' | 'available' | 'unavailable';

/** Вариант значка состояния: успех, нейтраль, опасность.
 *
 * Метка остаётся подписью с цветом, а не точкой: текст говорит состояние
 * словами, цвет только усиливает его.
 */
export function entityStatusVariant(status: EntityStatus): 'success' | 'muted' | 'danger' {
  if (status === 'active') {
    return 'success';
  }
  if (status === 'unavailable') {
    return 'danger';
  }
  return 'muted';
}
