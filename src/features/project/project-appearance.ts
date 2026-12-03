/** Оформление проекта в списке и панели: подпись, иконка и цвет.
 *
 * Проект оформляется так же, как библиотека и вкладка: пользовательское
 * название перекрывает имя проекта, иконка стоит перед названием, а цвет
 * показывается небольшим знаком — на кнопке меню списка и на шапке панели.
 * Модуль уточняет общий вид сущности (`entity-appearance`) именами проекта,
 * чтобы области не заводили собственных наборов иконок и цветов.
 */

import {
  ENTITY_COLORS,
  ENTITY_COLOR_SWATCHES,
  ENTITY_ICONS,
  entityColorMark,
  entityPanelStyle,
  normalizeEntityColor,
  normalizeEntityIcon,
  optionalEntityText,
  type EntityColor,
  type EntityIcon,
} from '../../shared/entity-appearance';

/** Допустимая проекту иконка: подмножество набора иконок дизайн-системы. */
export type ProjectIcon = EntityIcon;

/** Цвет оформления проекта: общая палитра выбора цвета. */
export type ProjectColor = EntityColor;

/** Идентификаторы допустимых иконок проекта. */
export const PROJECT_ICONS = ENTITY_ICONS;

/** Идентификаторы допустимых цветов проекта. */
export const PROJECT_COLORS = ENTITY_COLORS;

/** Образцы цветов проекта: насыщенные акценты общей палитры. */
export const PROJECT_COLOR_SWATCHES = ENTITY_COLOR_SWATCHES;

/** Приведение значения к допустимой иконке проекта; неизвестное — «не задано». */
export function normalizeProjectIcon(value: unknown): ProjectIcon | undefined {
  return normalizeEntityIcon(value);
}

/** Приведение значения к известному цвету проекта; неизвестное — «не задано». */
export function normalizeProjectColor(value: unknown): ProjectColor | undefined {
  return normalizeEntityColor(value);
}

/** Необязательный текст оформления: пустая строка читается как «не задано». */
export function optionalProjectText(value: unknown): string | undefined {
  return optionalEntityText(value);
}

/** Пара «заливка и подпись» знака проекта; отсутствует без цвета. */
export function projectColorMark(color: ProjectColor | undefined) {
  return entityColorMark(color);
}

/** Стиль панели проекта: заливка шапки и пара чернил в переменных строки. */
export function projectPanelStyle(color: ProjectColor | undefined): string {
  return entityPanelStyle(color);
}
