/** Цвета оформления сущностей: вкладки, библиотеки и другие объекты интерфейса.
 *
 * Один набор идентификаторов и образцов на всё приложение: палитра выбора
 * цвета, заливка и обводка берутся отсюда, поэтому цветная вкладка и цветная
 * карточка выглядят одинаково. Модуль чист от Svelte и DOM: только данные и
 * вычисление CSS-значений.
 *
 * Сила цвета задаётся не местом, а именованной ступенью (`tint`, `soft`,
 * `active`). Так новая область выбирает роль цвета, а не подбирает проценты по
 * месту, и оттенки остаются согласованными во всём интерфейсе.
 */

/** Идентификаторы цветов оформления, общие для всех областей. */
export const ACCENT_COLORS = ['yellow', 'green', 'blue', 'red', 'purple'] as const;

/** Идентификатор цвета оформления. */
export type AccentColor = (typeof ACCENT_COLORS)[number];

/** Образцы выбора цвета: ступень 500 установленной темы Skeleton `hamlindigo`.
 *
 * Один набор на все области выбора: образец — узнаваемая ступень своего тона.
 */
export const ACCENT_COLOR_SWATCHES: Record<AccentColor, string> = {
  yellow: '#d9a943',
  green: '#4c937d',
  blue: '#6197a3',
  red: '#a36075',
  purple: '#a7bef3',
};

/** Ступень силы цвета в заливке объекта. */
export type AccentStrength = 'tint' | 'soft' | 'active';

/** Готовые цвета заливки по ступеням и стороне темы (ступени темы Skeleton). */
export const ACCENT_FILL_COLORS: Record<
  'light' | 'dark',
  Record<AccentColor, Record<AccentStrength, string>>
> = {
  light: {
    yellow: { tint: '#f6edd8', soft: '#e9d2a0', active: '#d9a943' },
    green: { tint: '#def0ec', soft: '#9fccc0', active: '#4c937d' },
    blue: { tint: '#e5eff0', soft: '#b1ccd2', active: '#6197a3' },
    red: { tint: '#fceaef', soft: '#d6b5be', active: '#a36075' },
    purple: { tint: '#ebf0fe', soft: '#d1dcf8', active: '#a7bef3' },
  },
  dark: {
    yellow: { tint: '#634b0f', soft: '#927126', active: '#d9a943' },
    green: { tint: '#1a4135', soft: '#306152', active: '#4c937d' },
    blue: { tint: '#2b4247', soft: '#42636b', active: '#6197a3' },
    red: { tint: '#472731', soft: '#6a404c', active: '#a36075' },
    purple: { tint: '#4a546b', soft: '#6e7ea3', active: '#a7bef3' },
  },
};

/** Готовые цвета подписи на заливке (ступени темы Skeleton). */
export const ACCENT_INK_COLORS: Record<
  'light' | 'dark',
  Record<AccentColor, Record<AccentStrength, string>>
> = {
  light: {
    yellow: { tint: '#634b0f', soft: '#634b0f', active: '#000000' },
    green: { tint: '#1a4135', soft: '#1a4135', active: '#000000' },
    blue: { tint: '#2b4247', soft: '#2b4247', active: '#000000' },
    red: { tint: '#472731', soft: '#472731', active: '#ffffff' },
    purple: { tint: '#4a546b', soft: '#4a546b', active: '#000000' },
  },
  dark: {
    yellow: { tint: '#e8eaf1', soft: '#e8eaf1', active: '#000000' },
    green: { tint: '#e8eaf1', soft: '#e8eaf1', active: '#000000' },
    blue: { tint: '#e8eaf1', soft: '#e8eaf1', active: '#000000' },
    red: { tint: '#e8eaf1', soft: '#e8eaf1', active: '#ffffff' },
    purple: { tint: '#e8eaf1', soft: '#e8eaf1', active: '#000000' },
  },
};

/** Доля цвета в цветной обводке, в процентах. */
const ACCENT_LINE_PERCENT = 28;

/** Доля цвета в слабой обводке, в процентах.
 *
 * Слабая обводка нужна невыбранному объекту: он уже отличается заливкой, и
 * яркий контур делал бы его заметнее выбранного.
 */
const ACCENT_LINE_WEAK_PERCENT = 14;

/** CSS-фон с цветом объекта по ступени; отсутствует без цвета.
 *
 * Значение готовое и своё у каждой стороны темы, поэтому объект остаётся собой
 * на любой палитре: цвет не подмешивает фон и не глохнет рядом с ним.
 * Сторону выбирает токен палитры, объявленный в `tokens.css`.
 */
export function accentFill(
  color: AccentColor | undefined,
  options: { strength?: AccentStrength } = {},
): string | undefined {
  if (!color) {
    return undefined;
  }
  const strength = options.strength ?? 'tint';
  return `var(--accent-fill-${color}-${strength}, ${ACCENT_FILL_COLORS.light[color][strength]})`;
}

/** CSS-цвет подписи на заливке объекта; отсутствует без цвета.
 *
 * Значение готовое, своё для каждого цвета и ступени: подпись должна читаться
 * на самой заливке, а не подчиняться стороне темы.
 */
export function accentText(
  color: AccentColor | undefined,
  options: { strength?: AccentStrength } = {},
): string | undefined {
  if (!color) {
    return undefined;
  }
  const strength = options.strength ?? 'tint';
  return `var(--accent-ink-${color}-${strength}, ${ACCENT_INK_COLORS.light[color][strength]})`;
}

/** Готовая пара «заливка и подпись» для небольшой цветной метки.
 *
 * Метка — номер вкладки или кнопка меню — это плашка, а не окрашенный текст:
 * текст малого кегля требует контраста 4.5, и подобрать его можно только у
 * тёмных, приглушённых оттенков, где жёлтый становится коричневым. Плашка берёт
 * цвет заливки и его собственную подпись, поэтому цвет остаётся собой во всех
 * восьми наборах и читается сразу.
 */
export interface AccentMarkStyle {
  /** Фон плашки. */
  fill: string;
  /** Цвет подписи на плашке. */
  ink: string;
}

/** Пара «заливка и подпись» метки по цвету и силе; отсутствует без цвета.
 *
 * Метка — небольшая цветная плашка: она берёт готовую пару заливки и подписи,
 * поэтому цвет остаётся собой, а текст на плашке читается. Сила задаёт разницу
 * между состояниями: активный элемент несёт плотную ступень, неактивный —
 * тихую, и цветной знак не режет глаз среди спокойных соседей.
 */
export function accentMark(
  color: AccentColor | undefined,
  options: { strength?: AccentStrength } = {},
): AccentMarkStyle | undefined {
  if (!color) {
    return undefined;
  }
  const strength = options.strength ?? 'soft';
  return {
    fill: `var(--accent-fill-${color}-${strength}, ${ACCENT_FILL_COLORS.light[color][strength]})`,
    ink: `var(--accent-ink-${color}-${strength}, ${ACCENT_INK_COLORS.light[color][strength]})`,
  };
}

/** CSS-цвет обводки объекта с примесью его цвета; отсутствует без цвета.
 *
 * Обводка не равна заливке: она смешивается с общей линией темы, поэтому
 * цветной контур заметен, но не превращается в яркую рамку. `strong` — обводка
 * выбранного объекта; невыбранный получает слабую, чтобы не спорить с выбором.
 */
export function accentLine(
  color: AccentColor | undefined,
  options: { base?: string; strong?: boolean } = {},
): string | undefined {
  if (!color) {
    return undefined;
  }
  const base = options.base ?? 'var(--muted)';
  const percent = options.strong === false ? ACCENT_LINE_WEAK_PERCENT : ACCENT_LINE_PERCENT;
  return `color-mix(in oklab, ${ACCENT_COLOR_SWATCHES[color]} ${percent}%, ${base})`;
}
