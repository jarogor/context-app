import { applyLocale, normalizeLocale, setLocale, t, type Locale } from '@context/i18n';
import { invokeCommand } from '../../shared/app-bridge';
import { INTERFACE_SETTINGS_SECTION } from './theme';

export const LANGUAGE_SETTING_KEY = 'appearance.language';

export const BOOT_LOCALE_KEY = 'context.locale';

export function applyAppLocale(value: unknown): Locale {
  const locale = normalizeLocale(value);
  setLocale(locale);
  applyLocale(locale);
  persistBootLocale(locale);
  void applyAppName();
  return locale;
}

async function applyAppName(): Promise<void> {
  const name = t('app.name');
  if (typeof document !== 'undefined') {
    document.title = name;
  }
  try {
    await Promise.all([
      invokeCommand('app_title_set', { title: name }),
      invokeCommand('app_name_set', { name }),
    ]);
  } catch {}
}

export function persistBootLocale(locale: Locale): void {
  try {
    localStorage.setItem(BOOT_LOCALE_KEY, locale);
  } catch {}
}

export function readBootLocale(): Locale | null {
  try {
    const raw = localStorage.getItem(BOOT_LOCALE_KEY);
    return raw ? normalizeLocale(raw) : null;
  } catch {
    return null;
  }
}

export async function loadInterfaceLocale(): Promise<Locale> {
  const value = await invokeCommand('interface_locale', {});
  return normalizeLocale(value);
}

export function localeFromSettingsEvent(payload: unknown): Locale | null {
  if (typeof payload !== 'object' || payload === null) {
    return null;
  }
  const event = payload as { section?: unknown; values?: Record<string, unknown> };
  if (event.section !== INTERFACE_SETTINGS_SECTION) {
    return null;
  }
  const value = event.values?.[LANGUAGE_SETTING_KEY];
  return value === undefined ? null : normalizeLocale(value);
}
