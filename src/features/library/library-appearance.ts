/** Оформление библиотеки в списке и панели: подпись, иконка и цвет.
 *
 * Оформление библиотеки повторяет вид вкладки проекта: пользовательское
 * название перекрывает имя папки, иконка стоит перед названием, а цвет
 * показывается небольшим знаком — на кнопке меню списка и на шапке панели.
 * Модуль уточняет общий вид сущности (`entity-appearance`) именами библиотеки,
 * чтобы области не заводили собственных наборов иконок и цветов.
 *
 * Цвета берутся из общего реестра дизайн-системы: тот же цвет получает значок
 * библиотеки и вкладки, поэтому «синяя» библиотека и «синяя» вкладка выглядят
 * одинаково.
 */

import {
  ENTITY_COLORS,
  ENTITY_COLOR_SWATCHES,
  ENTITY_ICONS,
  entityColorMark,
  normalizeEntityColor,
  normalizeEntityIcon,
  optionalEntityText,
  type EntityColor,
  type EntityIcon,
} from '../../shared/entity-appearance';

/** Допустимая библиотеке иконка: подмножество набора иконок дизайн-системы.
 *
 * Набор общий с вкладками и проектами: оформление выбирается одними и теми же
 * образцами, поэтому списки иконок не расходятся.
 */
export type LibraryIcon = EntityIcon;

/** Цвет оформления библиотеки: общая палитра выбора цвета. */
export type LibraryColor = EntityColor;

/** Идентификаторы допустимых иконок библиотеки. */
export const LIBRARY_ICONS = ENTITY_ICONS;

/** Идентификаторы допустимых цветов библиотеки. */
export const LIBRARY_COLORS = ENTITY_COLORS;

/** Образцы цветов библиотеки: насыщенные акценты общей палитры. */
export const LIBRARY_COLOR_SWATCHES = ENTITY_COLOR_SWATCHES;

/** Приведение значения к допустимой иконке библиотеки; неизвестное — «не задано». */
export function normalizeLibraryIcon(value: unknown): LibraryIcon | undefined {
  return normalizeEntityIcon(value);
}

/** Приведение значения к известному цвету библиотеки; неизвестное — «не задано». */
export function normalizeLibraryColor(value: unknown): LibraryColor | undefined {
  return normalizeEntityColor(value);
}

/** Необязательный текст оформления: пустая строка читается как «не задано». */
export function optionalLibraryText(value: unknown): string | undefined {
  return optionalEntityText(value);
}

/** Пара «заливка и подпись» знака библиотеки; отсутствует без цвета. */
export function libraryColorMark(color: LibraryColor | undefined) {
  return entityColorMark(color);
}
