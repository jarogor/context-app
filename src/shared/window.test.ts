import { describe, expect, it, vi, beforeEach } from 'vitest';

import { readAppBackground, syncWindowBackground } from './window';
import { invokeCommand } from './app-bridge';

vi.mock('./app-bridge', () => ({ invokeCommand: vi.fn(async () => null) }));

const invoke = vi.mocked(invokeCommand);

describe('фон окна приложения', () => {
  beforeEach(() => {
    invoke.mockReset();
    invoke.mockResolvedValue(null);
  });

  it('читает фон интерфейса из корня документа', () => {
    document.documentElement.style.setProperty('--background', '#eae5de');

    expect(readAppBackground()).toBe('#eae5de');

    document.documentElement.style.removeProperty('--background');
  });

  it('не отдаёт вычисленное значение вместо hex-цвета', () => {
    // Токен объявлен обычным hex, но палитра может задать его через `color-mix`:
    // тогда точного цвета нет, и окно менять нечем.
    document.documentElement.style.setProperty(
      '--background',
      'color-mix(in oklab, black 5%, white)',
    );

    expect(readAppBackground()).toBeNull();

    document.documentElement.style.removeProperty('--background');
  });

  it('ставит прочитанный фон окну', async () => {
    document.documentElement.style.setProperty('--background', '#1b1815');

    await syncWindowBackground();

    expect(invoke).toHaveBeenCalledWith('window_background_set', { color: '#1b1815' });

    document.documentElement.style.removeProperty('--background');
  });

  it('не трогает окно, когда фон не прочитался', async () => {
    document.documentElement.style.removeProperty('--background');

    await syncWindowBackground();

    expect(invoke).not.toHaveBeenCalled();
  });
});
