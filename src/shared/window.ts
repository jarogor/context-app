import { invokeCommand } from './app-bridge';

export async function showAppWindow(theme?: string): Promise<void> {
  try {
    await invokeCommand('show_window', { theme: theme ?? null });
  } catch {}
}

export function readAppBackground(): string | null {
  if (typeof document === 'undefined') {
    return null;
  }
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

export async function syncWindowBackground(): Promise<void> {
  const color = readAppBackground();
  if (!color) {
    return;
  }
  try {
    await invokeCommand('window_background_set', { color });
  } catch {}
}
