import {
  applyReaderFont,
  applyReaderTheme,
  applyTheme,
  normalizeReaderFontId,
  normalizeReaderThemeId,
  normalizeThemePreference,
  type ReaderFontId,
  type ReaderThemeId,
  type ThemePreference,
  type UnsubscribeTheme,
} from '@context/ui';
import { invokeCommand } from '../../shared/app-bridge';
import { syncWindowBackground } from '../../shared/window';

export const INTERFACE_SETTINGS_SECTION = 'app.interface';

export const GENERAL_SETTINGS_SECTION = 'app.general';

export const THEME_SETTING_KEY = 'appearance.theme';

export const READER_THEME_SETTING_KEY = 'reader.theme';

export const READER_FONT_SETTING_KEY = 'reader.font';

export async function loadThemePreference(): Promise<ThemePreference> {
  const value = await invokeCommand('theme_preference', {});
  return normalizeThemePreference(value);
}

export async function loadReaderTheme(): Promise<ReaderThemeId> {
  const value = await invokeCommand('reader_theme', {});
  return normalizeReaderThemeId(value);
}

export async function loadReaderFont(): Promise<ReaderFontId> {
  const value = await invokeCommand('reader_font', {});
  return normalizeReaderFontId(value);
}

export const BOOT_APPEARANCE_KEY = 'context.appearance';

export interface BootAppearance {
  theme: ThemePreference;
}

export function readBootAppearance(): BootAppearance | null {
  try {
    const raw = localStorage.getItem(BOOT_APPEARANCE_KEY);
    if (!raw) {
      return null;
    }
    const value = JSON.parse(raw) as { theme?: unknown };
    return {
      theme: normalizeThemePreference(value.theme),
    };
  } catch {
    return null;
  }
}

export function persistBootAppearance(value: BootAppearance): void {
  try {
    localStorage.setItem(BOOT_APPEARANCE_KEY, JSON.stringify({ theme: value.theme }));
  } catch {}
}

export function applyAppTheme(
  preference: unknown,
  root?: HTMLElement,
  media?: MediaQueryList,
): UnsubscribeTheme {
  return applyTheme(normalizeThemePreference(preference), root, media);
}

let currentUnsubscribe: UnsubscribeTheme | null = null;

export function applyAppThemeTracked(preference: unknown): void {
  currentUnsubscribe?.();
  currentUnsubscribe = applyAppTheme(preference);
  void syncWindowBackground();
}

export function applyAppReaderTheme(theme: unknown, root?: HTMLElement): void {
  applyReaderTheme(normalizeReaderThemeId(theme), root);
}

export function applyAppReaderFont(font: unknown, root?: HTMLElement): void {
  applyReaderFont(normalizeReaderFontId(font), root);
}

export function themeFromSettingsEvent(payload: unknown): ThemePreference | null {
  const values = appSettingsValues(payload);
  if (values === null) {
    return null;
  }
  const value = values[THEME_SETTING_KEY];
  return value === undefined ? null : normalizeThemePreference(value);
}

export function readerThemeFromSettingsEvent(payload: unknown): ReaderThemeId | null {
  const values = appSettingsValues(payload);
  if (values === null) {
    return null;
  }
  const value = values[READER_THEME_SETTING_KEY];
  return value === undefined ? null : normalizeReaderThemeId(value);
}

export function readerFontFromSettingsEvent(payload: unknown): ReaderFontId | null {
  const values = appSettingsValues(payload);
  if (values === null) {
    return null;
  }
  const value = values[READER_FONT_SETTING_KEY];
  return value === undefined ? null : normalizeReaderFontId(value);
}

function appSettingsValues(payload: unknown): Record<string, unknown> | null {
  if (typeof payload !== 'object' || payload === null) {
    return null;
  }
  const event = payload as { section?: unknown; values?: Record<string, unknown> };
  if (event.section !== INTERFACE_SETTINGS_SECTION) {
    return null;
  }
  return event.values ?? {};
}
