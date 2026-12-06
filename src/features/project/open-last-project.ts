/** Открывать ли последний проект при запуске.
 *
 * Значение живёт в секции настроек приложения (`window.open_last_project`) и
 * читается ядром. По умолчанию выключено: проект — это место работы, и
 * пользователь выбирает его сам, а не получает сразу последний открытый.
 *
 * Модуль чист от Svelte: оболочка читает значение на бутстрапе и передаёт его
 * нормализации реестра. Переключение применяется при следующем запуске, поэтому
 * событие `settings:changed` здесь не слушается.
 */

import { invokeCommand } from '../../shared/app-bridge';

/** Значение по умолчанию: последний проект не открывается. */
export const DEFAULT_OPEN_LAST_PROJECT = false;

/** Приведение значения настройки к флагу. */
export function normalizeOpenLastProject(value: unknown): boolean {
  return value === true;
}

/** Чтение настройки из ядра; ошибка даёт значение по умолчанию. */
export async function loadOpenLastProject(): Promise<boolean> {
  try {
    return normalizeOpenLastProject(await invokeCommand('window_open_last_project', {}));
  } catch {
    return DEFAULT_OPEN_LAST_PROJECT;
  }
}
