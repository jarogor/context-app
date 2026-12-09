/** Вид вкладки проекта.
 *
 * Панель вкладок (верхняя строка) и панель открытых книг показывают вкладку
 * одинаково: одну и ту же подпись и иконку, а пользовательский цвет — только
 * меткой номера. Модуль держит чистые функции этого вида, чтобы два места не
 * расходились, и не зависит от Svelte и DOM.
 *
 * Цвет берётся из общего реестра дизайн-системы: тот же цвет получает
 * библиотека и любая другая сущность с оформлением.
 */

import { accentMark, type AccentMarkStyle } from '@context/ui';
import type { TabColor, ProjectTab } from './project';

/** Разделитель имени вкладки и названия книги: `Имя · Книга`.
 *
 * Имя и книга стоят рядом, но это разные вещи: точка-разделитель показывает,
 * что слева — имя, которое дал пользователь, а справа — книга, которую открыли.
 */
export const TAB_NAME_SEPARATOR = ' · ';

/** Эффективная подпись вкладки: пользовательское имя перекрывает название книги.
 *
 * Незаданное имя оставляет название книги — оформление дополняет вид, а не
 * заменяет его.
 */
export function tabLabel(tab: Pick<ProjectTab, 'name' | 'title'>): string {
  return tab.name?.trim() || tab.title;
}

/** Подпись полосы вкладки одной строкой: своё имя, разделитель, книга.
 *
 * Полоса — одна строка по построению: вторая строка ломала высоту шапки, и
 * вкладки разной высоты разъезжались. Имя идёт первым — его дал пользователь и
 * по нему вкладку узнают; книга стоит после разделителя.
 */
export function tabStripLabel(tab: Pick<ProjectTab, 'name' | 'title'>): string {
  const name = tabCustomName(tab);
  const book = tabBookTitle(tab);
  if (name && book) {
    return `${name}${TAB_NAME_SEPARATOR}${book}`;
  }
  return book || name;
}

/** Название книги для строки вкладки. */
export function tabBookTitle(tab: Pick<ProjectTab, 'title'>): string {
  return tab.title?.trim() ?? '';
}

/** Заданное пользователем имя вкладки; пустая строка, если имени нет.
 *
 * Имя совпадает с названием книги — это не отдельная подпись, а тот же текст:
 * показывать его второй строкой незачем.
 */
export function tabCustomName(tab: Pick<ProjectTab, 'name' | 'title'>): string {
  const name = tab.name?.trim() ?? '';
  return name && name !== tabBookTitle(tab) ? name : '';
}

/** Короткая метка формата книги: `EPUB`, `FB2`, `PDF`, `DJVU`.
 *
 * Формат показывается так же, как на странице книги — заглавными буквами.
 * Пустой или отсутствующий формат даёт `undefined`: пустая метка не должна
 * занимать место в строке.
 */
export function tabFormatLabel(tab: { format?: string }): string | undefined {
  const format = tab.format?.trim();
  return format ? format.toUpperCase() : undefined;
}

/** Метка вкладки в полосе: цвет и интенсивность зависят от активности.
 *
 * Активная вкладка несёт плотный цвет, неактивная — тот же цвет, но тише:
 * цветные номера у неактивных вкладок не должны резать глаз среди спокойной
 * полосы. У вкладки без пользовательского цвета метки нет: номер читается
 * приглушённой подписью.
 */
export function tabColorMark(
  color: TabColor | undefined,
  options: { active?: boolean } = {},
): AccentMarkStyle | undefined {
  return accentMark(color, { strength: options.active ? 'soft' : 'tint' });
}

/** Подсказка вкладки: пользовательское имя и название книги.
 *
 * Вкладка может быть переименована, поэтому подсказка **всегда** называет книгу:
 * иначе по имени вкладки нельзя понять, какая это книга. Имя и книга стоят в
 * одной строке через тот же разделитель, что на полосе: `Имя · Книга`.
 */
export function tabTooltip(tab: Pick<ProjectTab, 'name' | 'title'>): string {
  const name = tabCustomName(tab);
  const book = tabBookTitle(tab);
  if (name && book) {
    return `${name}${TAB_NAME_SEPARATOR}${book}`;
  }
  return book || name;
}
