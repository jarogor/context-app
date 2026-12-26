import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyAppReaderTheme,
  applyAppTheme,
  loadReaderTheme,
  loadThemePreference,
  readerThemeFromSettingsEvent,
  themeFromSettingsEvent,
  INTERFACE_SETTINGS_SECTION,
} from './theme';
import { invokeCommand } from '../../shared/app-bridge';

vi.mock('../../shared/app-bridge', () => ({
  invokeCommand: vi.fn(),
}));

const invoke = vi.mocked(invokeCommand);

beforeEach(() => {
  invoke.mockReset();
});

/** Поддельный список медиа-запросов с управляемой подпиской. */
function fakeMedia(
  initialDark: boolean,
): MediaQueryList & { emit: (matches: boolean) => void; readonly size: number } {
  const listeners = new Set<() => void>();
  const media = {
    matches: initialDark,
    addEventListener: (_type: string, listener: () => void) => {
      listeners.add(listener);
    },
    removeEventListener: (_type: string, listener: () => void) => {
      listeners.delete(listener);
    },
    emit(matches: boolean) {
      media.matches = matches;
      for (const listener of listeners) {
        listener();
      }
    },
    get size() {
      return listeners.size;
    },
  };
  return media as unknown as MediaQueryList & {
    emit: (matches: boolean) => void;
    readonly size: number;
  };
}

describe('loadThemePreference', () => {
  it('возвращает сохранённое предпочтение', async () => {
    invoke.mockResolvedValue('dark');

    await expect(loadThemePreference()).resolves.toBe('dark');
    expect(invoke).toHaveBeenCalledWith('theme_preference', {});
  });

  it('приводит неизвестное значение к system', async () => {
    invoke.mockResolvedValue('sepia');

    await expect(loadThemePreference()).resolves.toBe('system');
  });
});

describe('loadReaderTheme', () => {
  it('возвращает сохранённую тему области чтения', async () => {
    invoke.mockResolvedValue('dark');

    await expect(loadReaderTheme()).resolves.toBe('dark');
    expect(invoke).toHaveBeenCalledWith('reader_theme', {});
  });

  it('приводит неизвестное значение к светлой теме', async () => {
    invoke.mockResolvedValue('sepia');

    await expect(loadReaderTheme()).resolves.toBe('light');
  });
});

describe('applyAppReaderTheme', () => {
  it('выставляет data-reader-theme', () => {
    const root = { dataset: {} } as unknown as HTMLElement;

    applyAppReaderTheme('dark', root);

    expect(root.dataset.readerTheme).toBe('dark');
  });

  it('неизвестную тему заменяет светлой', () => {
    const root = { dataset: {} } as unknown as HTMLElement;

    applyAppReaderTheme('неизвестно', root);

    expect(root.dataset.readerTheme).toBe('light');
  });
});

describe('applyAppTheme', () => {
  it('выставляет data-mode и тему daisyUI для явной темы', () => {
    const root = { dataset: {} } as unknown as HTMLElement;

    applyAppTheme('dark', root, fakeMedia(false));

    expect(root.dataset.mode).toBe('dark');
    expect(root.dataset.theme).toBe('dracula');
  });

  it('разрешает system по теме ОС и следит за ней', () => {
    const root = { dataset: {} } as unknown as HTMLElement;
    const media = fakeMedia(false);

    const unsubscribe = applyAppTheme('system', root, media);
    expect(root.dataset.mode).toBe('light');
    expect(media.size).toBe(1);

    media.emit(true);
    expect(root.dataset.mode).toBe('dark');

    unsubscribe();
    expect(media.size).toBe(0);
  });

  it('неизвестное предпочтение трактуется как system', () => {
    const root = { dataset: {} } as unknown as HTMLElement;

    applyAppTheme('неизвестно', root, fakeMedia(true));

    expect(root.dataset.mode).toBe('dark');
  });
});

describe('themeFromSettingsEvent', () => {
  it('извлекает тему из события секции приложения', () => {
    const value = themeFromSettingsEvent({
      section: INTERFACE_SETTINGS_SECTION,
      values: { 'appearance.theme': 'light' },
    });

    expect(value).toBe('light');
  });

  it('игнорирует события других секций', () => {
    const value = themeFromSettingsEvent({
      section: 'books-source.catalog',
      values: { 'appearance.theme': 'dark' },
    });

    expect(value).toBeNull();
  });

  it('возвращает null, если значение темы отсутствует', () => {
    expect(themeFromSettingsEvent({ section: INTERFACE_SETTINGS_SECTION, values: {} })).toBeNull();
    expect(themeFromSettingsEvent(null)).toBeNull();
  });
});

describe('readerThemeFromSettingsEvent', () => {
  it('извлекает тему области чтения из события секции приложения', () => {
    const value = readerThemeFromSettingsEvent({
      section: INTERFACE_SETTINGS_SECTION,
      values: { 'reader.theme': 'dark' },
    });

    expect(value).toBe('dark');
  });

  it('игнорирует события других секций', () => {
    const value = readerThemeFromSettingsEvent({
      section: 'books-source.catalog',
      values: { 'reader.theme': 'dark' },
    });

    expect(value).toBeNull();
  });

  it('возвращает null, если значение темы области чтения отсутствует', () => {
    expect(
      readerThemeFromSettingsEvent({ section: INTERFACE_SETTINGS_SECTION, values: {} }),
    ).toBeNull();
    expect(readerThemeFromSettingsEvent(null)).toBeNull();
  });
});
