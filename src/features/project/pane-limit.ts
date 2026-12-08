/** Предел числа областей в раскладке проекта.
 *
 * Значение живёт в секции настроек приложения (`window.pane_limit`) и читается
 * ядром. Оно ограничивает, на сколько областей пользователь может разделить
 * проект: при исчерпании предела кнопки добавления на вкладках гаснут.
 *
 * Модуль чист от Svelte: оболочка читает предел на бутстрапе и обновляет его по
 * событию `settings:changed` без перезапуска.
 */

import { invokeCommand } from '../../shared/app-bridge';
import { GENERAL_SETTINGS_SECTION } from '../appearance/theme';
import { DEFAULT_PANE_LIMIT, normalizePaneLimit } from './project';

/** Ключ значения предела областей в секции настроек приложения. */
export const PANE_LIMIT_SETTING_KEY = 'window.pane_limit';

/** Чтение предела областей из ядра; значение нормализуется (2–10). */
export async function loadPaneLimit(): Promise<number> {
  const value = await invokeCommand('window_pane_limit', {});
  return normalizePaneLimit(value);
}

/** Извлечение предела из события `settings:changed`.
 *
 * Возвращает число только для секции приложения и только когда значение в
 * событии присутствует; иначе — `null`, чтобы оболочка не меняла предел зря.
 */
export function paneLimitFromSettingsEvent(payload: unknown): number | null {
  if (typeof payload !== 'object' || payload === null) {
    return null;
  }
  const event = payload as { section?: unknown; values?: Record<string, unknown> };
  if (event.section !== GENERAL_SETTINGS_SECTION) {
    return null;
  }
  const value = event.values?.[PANE_LIMIT_SETTING_KEY];
  return value === undefined ? null : normalizePaneLimit(value);
}

export { DEFAULT_PANE_LIMIT };
