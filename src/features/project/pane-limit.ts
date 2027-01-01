import { invokeCommand } from '../../shared/app-bridge';
import { GENERAL_SETTINGS_SECTION } from '../appearance/theme';
import { DEFAULT_PANE_LIMIT, normalizePaneLimit } from './project';

export const PANE_LIMIT_SETTING_KEY = 'window.pane_limit';

export async function loadPaneLimit(): Promise<number> {
  const value = await invokeCommand('window_pane_limit', {});
  return normalizePaneLimit(value);
}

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
