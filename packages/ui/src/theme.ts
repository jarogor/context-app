export type ThemePreference = 'light' | 'dark' | 'system';

export type ResolvedTheme = 'light' | 'dark';

export type UnsubscribeTheme = () => void;

export const APP_THEME = 'mist';

export function isThemePreference(value: unknown): value is ThemePreference {
  return value === 'light' || value === 'dark' || value === 'system';
}

export function normalizeThemePreference(value: unknown): ThemePreference {
  return isThemePreference(value) ? value : 'system';
}

export function resolveTheme(preference: ThemePreference, prefersDark: boolean): ResolvedTheme {
  if (preference === 'system') {
    return prefersDark ? 'dark' : 'light';
  }
  return preference;
}

export function oppositeTheme(theme: ResolvedTheme): ResolvedTheme {
  return theme === 'dark' ? 'light' : 'dark';
}

export function applyTheme(
  preference: ThemePreference,
  root: HTMLElement = document.documentElement,
  media: MediaQueryList = window.matchMedia('(prefers-color-scheme: dark)'),
): UnsubscribeTheme {
  const apply = () => {
    const resolved = resolveTheme(preference, media.matches);
    root.dataset.mode = resolved;
    root.dataset.theme = APP_THEME;
  };
  apply();
  if (preference !== 'system') {
    return () => {};
  }
  if (typeof media.addEventListener === 'function') {
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }
  media.addListener(apply);
  return () => media.removeListener(apply);
}
