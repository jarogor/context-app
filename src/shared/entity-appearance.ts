/** Оформление пользовательских сущностей: подпись, иконка и цвет.
 *
 * Библиотека, проект и вкладка оформляются одинаково: пользовательское название
 * перекрывает служебное имя, иконка стоит перед названием, а цвет показывается
 * значком — на кнопке меню списка и на шапке панели. Модуль держит чистые
 * функции общего вида и не зависит от Svelte и DOM, чтобы три области не
 * расходились.
 */

import {
  ACCENT_COLORS,
  ACCENT_COLOR_SWATCHES,
  accentFill,
  accentMark,
  accentText,
  TAB_ICON_NAMES,
} from '@context/ui';
import type { AccentMarkStyle, AccentStrength } from '@context/ui';
import type { AccentColor } from '@context/ui';

/** Иконка оформления сущности: подмножество набора иконок дизайн-системы. */
export type EntityIcon = (typeof TAB_ICON_NAMES)[number];

/** Цвет оформления сущности: общая палитра выбора цвета. */
export type EntityColor = AccentColor;

/** Идентификаторы допустимых иконок. */
export const ENTITY_ICONS = TAB_ICON_NAMES;

/** Идентификаторы допустимых цветов. */
export const ENTITY_COLORS = ACCENT_COLORS;

/** Образцы цветов: насыщенные акценты общей палитры. */
export const ENTITY_COLOR_SWATCHES = ACCENT_COLOR_SWATCHES;

/** Приведение значения к допустимой иконке; неизвестное — «не задано». */
export function normalizeEntityIcon(value: unknown): EntityIcon | undefined {
  const candidate = String(value ?? '').trim();
  return (ENTITY_ICONS as readonly string[]).includes(candidate)
    ? (candidate as EntityIcon)
    : undefined;
}

/** Приведение значения к известному цвету; неизвестное — «не задано». */
export function normalizeEntityColor(value: unknown): EntityColor | undefined {
  const candidate = String(value ?? '').trim();
  return (ENTITY_COLORS as readonly string[]).includes(candidate)
    ? (candidate as EntityColor)
    : undefined;
}

/** Необязательный текст оформления: пустая строка читается как «не задано». */
export function optionalEntityText(value: unknown): string | undefined {
  const text = String(value ?? '').trim();
  return text ? text : undefined;
}

/** Пара «заливка и подпись» знака сущности; отсутствует без цвета.
 *
 * Строка списка не заливается цветом: одинаковые строки должны выглядеть
 * одинаково, иначе выбранная теряется среди цветных. Цвет остаётся на небольшом
 * знаке — кнопке меню строки и шапке панели.
 */
export function entityColorMark(color: EntityColor | undefined): AccentMarkStyle | undefined {
  return accentMark(color);
}

/** CSS-фон шапки панели; отсутствует, если цвет не задан.
 *
 * Панель показывает одну сущность и стоит отдельно от списка, поэтому её шапка
 * заливается цветом: заливка не мешает узнаванию списка, а подпись и значок
 * берут свою пару чернил. Ступени те же, что у карточки вкладки: тихая и плотная.
 */
export function entityColorFill(
  color: EntityColor | undefined,
  options: { strength?: AccentStrength; selected?: boolean } = {},
): string | undefined {
  return accentFill(color, {
    strength: options.strength ?? (options.selected ? 'active' : 'tint'),
  });
}

/** CSS-цвет подписи на заливке сущности; отсутствует без цвета. */
export function entityColorText(
  color: EntityColor | undefined,
  options: { strength?: AccentStrength } = {},
): string | undefined {
  return accentText(color, options);
}

/** Стиль шапки панели: заливка, наведение и пара чернил в переменных строки.
 *
 * Переменные те же, что у `ListRow`: фон выбранной строки, наведения и цвет
 * подписи на своей заливке. Пустая строка — оформления нет.
 */
export function entityPanelStyle(color: EntityColor | undefined): string {
  if (!color) {
    return '';
  }
  const fill = entityColorFill(color);
  const selected = entityColorFill(color, { selected: true });
  const hover = entityColorFill(color, { strength: 'soft' });
  const ink = entityColorText(color, { strength: 'tint' });
  const inkSelected = entityColorText(color, { strength: 'active' });
  // Наведение заливается другой ступенью, поэтому и подпись берётся для неё:
  // чернила выбранной заливки на тихой не читаются — тёмные на тёмной ступени
  // тёмной стороны и светлые на светлой ступени светлой.
  const inkHover = entityColorText(color, { strength: 'soft' });
  return `--row-fill: ${fill}; --row-fill-selected: ${selected}; --row-fill-hover: ${hover}; --row-ink: ${ink}; --row-ink-selected: ${inkSelected}; --row-ink-hover: ${inkHover}; --meta-ink: ${ink}; --meta-strong-ink: ${ink};`;
}
