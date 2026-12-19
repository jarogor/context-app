/** Показ окна приложения после первой отрисовки интерфейса.
 *
 * Окно создаётся скрытым (`visible: false`), чтобы белый кадр webview не успел
 * мелькнуть до отрисовки интерфейса на нужной теме. Фронтенд показывает окно
 * после первого кадра; ошибка показа не критична — окно может быть уже видимым.
 */

import { invokeCommand } from './app-bridge';

/** Показ главного окна приложения.
 *
 * `theme` — применённая сторона темы (`light`/`dark`) или `system`. По ней
 * ставится фон окна: он должен совпасть с уже отрисованным экраном загрузки,
 * иначе при показе окна на миг мелькнёт чужая сторона темы (например, тёмный фон
 * при выбранной светлой теме на тёмной системе).
 */
export async function showAppWindow(theme?: string): Promise<void> {
  try {
    await invokeCommand('show_window', { theme: theme ?? null });
  } catch {
    // Окно может быть уже показано ядром; отсутствие показа не ломает интерфейс.
  }
}

/** Цвет фона интерфейса в виде `#rrggbb`; `null` — значение не прочиталось. */
export function readAppBackground(): string | null {
  if (typeof document === 'undefined') {
    return null;
  }
  // Вычисленный цвет корня разрешается темой Skeleton в rgb(); токен-переменная
  // может остаться выражением `light-dark()`, поэтому берём итоговый цвет.
  const value = getComputedStyle(document.documentElement).backgroundColor.trim();
  const rgb = value.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?/);
  if (rgb) {
    if (rgb[4] !== undefined && Number(rgb[4]) === 0) {
      return null;
    }
    return (
      '#' +
      [rgb[1], rgb[2], rgb[3]]
        .map((part) => Number.parseInt(part, 10).toString(16).padStart(2, '0'))
        .join('')
    );
  }
  return /^#[0-9a-f]{6}$/i.test(value) ? value : null;
}

/** Установка фона окна цветом интерфейса.
 *
 * Фон окна виден в полосе, которая появляется, пока webview перерисовывает
 * содержимое после изменения размера. Без синхронизации полоса показывала фон
 * окна по умолчанию — тёмный на светлой теме. Ошибка не критична: интерфейс
 * остаётся рабочим, полоса просто останется прежней.
 */
export async function syncWindowBackground(): Promise<void> {
  const color = readAppBackground();
  if (!color) {
    return;
  }
  try {
    await invokeCommand('window_background_set', { color });
  } catch {
    // Фон окна — оформление, а не поведение: сбой не мешает работе.
  }
}
