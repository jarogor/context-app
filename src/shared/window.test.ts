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

  it('читает вычисленный фон интерфейса из корня документа', () => {
    document.documentElement.style.backgroundColor = '#eae5de';

    expect(readAppBackground()).toBe('#eae5de');

    document.documentElement.style.removeProperty('background-color');
  });

  it('понимает вычисленный цвет в формате rgb()', () => {
    document.documentElement.style.backgroundColor = 'rgb(41, 50, 71)';

    expect(readAppBackground()).toBe('#293247');

    document.documentElement.style.removeProperty('background-color');
  });

  it('ставит прочитанный фон окну', async () => {
    document.documentElement.style.backgroundColor = '#1b1815';

    await syncWindowBackground();

    expect(invoke).toHaveBeenCalledWith('window_background_set', { color: '#1b1815' });

    document.documentElement.style.removeProperty('background-color');
  });

  it('не трогает окно, когда фон не прочитался', async () => {
    document.documentElement.style.removeProperty('background-color');

    await syncWindowBackground();

    expect(invoke).not.toHaveBeenCalled();
  });
});
