import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi, beforeEach } from 'vitest';

import SettingsPage from './SettingsPage.svelte';
import { invokeCommand } from '../../shared/app-bridge';

vi.mock('../../shared/app-bridge', () => ({
  invokeCommand: vi.fn(),
  listenEvent: vi.fn(async () => () => {}),
}));

const invoke = vi.mocked(invokeCommand);

function uiResponse(checked: boolean) {
  return {
    version: 1,
    spaces: [
      {
        space: 'settings.section',
        id: 'app.general',
        title: 'Общие',
        nodes: [{ type: 'Checkbox', props: { name: 'flag', label: 'Флаг', checked } }],
      },
    ],
  };
}

const declaration = {
  space: 'settings.section',
  id: 'app.general',
  title: 'Общие',
  nodes: [{ type: 'Checkbox', props: { name: 'flag', label: 'Флаг', checked: false } }],
};

beforeEach(() => {
  invoke.mockReset();
});

describe('сохранение настроек не держит интерфейс', () => {
  it('сообщает об окончании правок сразу, не дожидаясь ответа записи', async () => {
    let release: (() => void) | undefined;
    invoke.mockImplementation(
      () =>
        new Promise((resolve) => {
          release = () => resolve(uiResponse(true));
        }),
    );

    const onDirtyChange = vi.fn();
    const { component } = render(SettingsPage, {
      initialDeclarations: [{ declaration, diagnostics: [] }],
      initialError: '',
      onDirtyChange,
    });

    await fireEvent.click(screen.getByRole('checkbox'));
    expect(onDirtyChange).toHaveBeenLastCalledWith(true);

    component.save();

    await vi.waitFor(() => {
      expect(onDirtyChange).toHaveBeenLastCalledWith(false);
    });

    release?.();
  });

  it('возвращает правки, если запись не удалась', async () => {
    invoke.mockRejectedValue(new Error('нет связи'));

    const onDirtyChange = vi.fn();
    const { component } = render(SettingsPage, {
      initialDeclarations: [{ declaration, diagnostics: [] }],
      initialError: '',
      onDirtyChange,
    });

    await fireEvent.click(screen.getByRole('checkbox'));
    component.save();

    await vi.waitFor(() => {
      expect(onDirtyChange).toHaveBeenLastCalledWith(true);
    });
  });
});
