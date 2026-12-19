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

/** Семейства ступеней темы Skeleton для пользовательских цветов. */
const ACCENT_FAMILIES: Record<AccentColor, string> = {
  yellow: 'warning',
  green: 'success',
  blue: 'secondary',
  red: 'error',
  purple: 'tertiary',
};

/** Образцы выбора цвета: ступени 500 установленной темы Skeleton. */
export const ACCENT_COLOR_SWATCHES: Record<AccentColor, string> = {
  yellow: 'var(--color-warning-500)',
  green: 'var(--color-success-500)',
  blue: 'var(--color-secondary-500)',
  red: 'var(--color-error-500)',
  purple: 'var(--color-tertiary-500)',
};

/** Ступень силы цвета в заливке объекта. */
export type AccentStrength = 'tint' | 'soft' | 'active';

/** Готовые цвета заливки по ступеням и стороне темы (парные ступени Skeleton). */
export const ACCENT_FILL_COLORS: Record<
  'light' | 'dark',
  Record<AccentColor, Record<AccentStrength, string>>
> = Object.fromEntries(
  (['light', 'dark'] as const).map((side) => [
    side,
    Object.fromEntries(
      ACCENT_COLORS.map((color) => {
        const family = ACCENT_FAMILIES[color];
        return [
          color,
          {
            tint: `var(--color-${family}-50-950)`,
            soft: `var(--color-${family}-200-800)`,
            active: `var(--color-${family}-500)`,
          },
        ];
      }),
    ),
  ]),
) as Record<'light' | 'dark', Record<AccentColor, Record<AccentStrength, string>>>;

/** Готовые цвета подписи на заливке (ступени и контраст Skeleton). */
export const ACCENT_INK_COLORS: Record<
  'light' | 'dark',
  Record<AccentColor, Record<AccentStrength, string>>
> = Object.fromEntries(
  (['light', 'dark'] as const).map((side) => [
    side,
    Object.fromEntries(
      ACCENT_COLORS.map((color) => {
        const family = ACCENT_FAMILIES[color];
        const contrast =
          color === 'red' ? `var(--color-${family}-contrast-500)` : 'var(--color-surface-950-50)';
        return [
          color,
          {
            tint: `var(--color-${family}-50-950)`,
            soft: `var(--color-${family}-200-800)`,
            active: contrast,
          },
        ];
      }),
    ),
  ]),
) as Record<'light' | 'dark', Record<AccentColor, Record<AccentStrength, string>>>;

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
  return ACCENT_FILL_COLORS.light[color][strength];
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
  return ACCENT_INK_COLORS.light[color][strength];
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
    fill: ACCENT_FILL_COLORS.light[color][strength],
    ink: ACCENT_INK_COLORS.light[color][strength],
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
  const base = options.base ?? 'var(--color-surface-300-700)';
  const percent = options.strong === false ? ACCENT_LINE_WEAK_PERCENT : ACCENT_LINE_PERCENT;
  return `color-mix(in oklab, ${ACCENT_COLOR_SWATCHES[color]} ${percent}%, ${base})`;
}
