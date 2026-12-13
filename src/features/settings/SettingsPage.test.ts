import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { describe, expect, it, vi, beforeEach } from 'vitest';

import SettingsPage from './SettingsPage.svelte';
import { invokeCommand, listenEvent } from '../../shared/app-bridge';

vi.mock('../../shared/app-bridge', () => ({
  invokeCommand: vi.fn(),
  listenEvent: vi.fn(async () => () => {}),
}));

const invoke = vi.mocked(invokeCommand);
const listen = vi.mocked(listenEvent);

/** Обработчик события `settings:changed`, подписанный страницей. */
let onSettingsChanged: ((payload: unknown) => void) | undefined;

/** Публикация события `settings:changed` для подписанной страницы. */
async function emitSettingsChanged(section: string): Promise<void> {
  await waitFor(() => {
    expect(onSettingsChanged).toBeTypeOf('function');
  });
  onSettingsChanged?.({ section, values: {} });
  // Даём странице завершить реакцию на событие.
  await Promise.resolve();
  await Promise.resolve();
}

/** Ответ плагина настроек с одной секцией. */
function uiResponse(nodes: unknown[]) {
  return {
    version: 1,
    spaces: [
      {
        space: 'settings.section',
        id: 'app.general',
        title: 'Общие',
        description: 'Общие параметры',
        nodes,
      },
    ],
  };
}

beforeEach(() => {
  invoke.mockReset();
  onSettingsChanged = undefined;
  listen.mockImplementation(async (event, handler) => {
    if (event === 'settings:changed') {
      onSettingsChanged = handler as (payload: unknown) => void;
    }
    return () => {};
  });
});

describe('страница настроек из декларации', () => {
  it('рисует секцию из дерева ui-schema плагина', async () => {
    invoke.mockResolvedValue(
      uiResponse([
        {
          type: 'Checkbox',
          props: { name: 'flag', label: 'Флаг секции', checked: true },
        },
      ]),
    );

    render(SettingsPage, {});

    await waitFor(() => {
      expect(screen.getByText('Общие')).toBeTruthy();
    });
    expect(screen.getByRole('checkbox')).toBeTruthy();
    expect(screen.getByText('Флаг секции')).toBeTruthy();
  });

  it('показывает пустое состояние без деклараций', async () => {
    invoke.mockResolvedValue({ version: 1, spaces: [] });

    render(SettingsPage, {});

    await waitFor(() => {
      expect(screen.getByText('Нет зарегистрированных настроек')).toBeTruthy();
    });
  });

  it('сообщает о несовместимой версии схемы', async () => {
    invoke.mockResolvedValue({ version: 999, spaces: [] });

    render(SettingsPage, {});

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('Несовместимая версия');
    });
  });

  it('рисует декларации, загруженные на бутстрапе, без обращения к плагину', () => {
    render(SettingsPage, {
      initialDeclarations: [
        {
          declaration: {
            space: 'settings.section',
            id: 'app.general',
            title: 'Общие',
            nodes: [{ type: 'Checkbox', props: { name: 'flag', label: 'Флаг', checked: true } }],
          },
          diagnostics: [],
        },
      ],
      initialError: '',
    });

    expect(screen.getByText('Общие')).toBeTruthy();
    expect(invoke).not.toHaveBeenCalled();
  });

  it('сообщает, что правок нет', () => {
    const onDirtyChange = vi.fn();
    render(SettingsPage, {
      initialDeclarations: [
        {
          declaration: {
            space: 'settings.section',
            id: 'app.general',
            title: 'Общие',
            nodes: [{ type: 'Checkbox', props: { name: 'flag', label: 'Флаг', checked: false } }],
          },
          diagnostics: [],
        },
      ],
      initialError: '',
      onDirtyChange,
    });

    // Кнопкой сохранения владеет шапка раздела: страница сообщает только, есть
    // ли что сохранять, и без правок это «нет».
    expect(onDirtyChange).toHaveBeenLastCalledWith(false);
  });

  it('сообщает о правке и о возврате к исходному', async () => {
    const onDirtyChange = vi.fn();
    render(SettingsPage, {
      initialDeclarations: [
        {
          declaration: {
            space: 'settings.section',
            id: 'app.general',
            title: 'Общие',
            nodes: [{ type: 'Checkbox', props: { name: 'flag', label: 'Флаг', checked: false } }],
          },
          diagnostics: [],
        },
      ],
      initialError: '',
      onDirtyChange,
    });

    const checkbox = screen.getByRole('checkbox');

    await fireEvent.click(checkbox);
    expect(onDirtyChange).toHaveBeenLastCalledWith(true);

    await fireEvent.click(checkbox);
    expect(onDirtyChange).toHaveBeenLastCalledWith(false);
  });

  it('подсвечивает изменённое поле и снимает подсветку при возврате к исходному', async () => {
    render(SettingsPage, {
      initialDeclarations: [
        {
          declaration: {
            space: 'settings.section',
            id: 'app.general',
            title: 'Общие',
            nodes: [{ type: 'Checkbox', props: { name: 'flag', label: 'Флаг', checked: false } }],
          },
          diagnostics: [],
        },
      ],
      initialError: '',
    });

    const label = () => screen.getByText('Флаг').closest('label');
    expect(label()?.getAttribute('data-changed')).toBe('false');

    const checkbox = screen.getByRole('checkbox');
    await fireEvent.click(checkbox);
    expect(label()?.getAttribute('data-changed')).toBe('true');
    expect(label()?.className).toContain('text-[var(--primary)]');

    await fireEvent.click(checkbox);
    expect(label()?.getAttribute('data-changed')).toBe('false');
    expect(label()?.className).not.toContain('text-[var(--primary)]');
  });

  it('сохраняет все секции одной операцией и сообщает, что правок не осталось', async () => {
    const declaration = {
      space: 'settings.section',
      id: 'app.general',
      title: 'Общие',
      nodes: [{ type: 'Checkbox', props: { name: 'flag', label: 'Флаг', checked: false } }],
    };
    invoke.mockResolvedValue({
      version: 1,
      spaces: [
        {
          ...declaration,
          nodes: [{ type: 'Checkbox', props: { name: 'flag', label: 'Флаг', checked: true } }],
        },
      ],
    });

    const onDirtyChange = vi.fn();
    const { component } = render(SettingsPage, {
      initialDeclarations: [{ declaration, diagnostics: [] }],
      initialError: '',
      onDirtyChange,
    });

    await fireEvent.click(screen.getByRole('checkbox'));
    expect(onDirtyChange).toHaveBeenLastCalledWith(true);

    // Сохраняет страница, а не кнопка: кнопка стоит в шапке раздела.
    component.save();

    await waitFor(() => {
      expect(invoke).toHaveBeenCalledWith('invoke_base_plugin_operation', {
        capability: 'settings.store@1',
        operation: 'save',
        payload: { sections: [{ section: 'app.general', values: { flag: true } }] },
      });
    });
    await waitFor(() => {
      expect(onDirtyChange).toHaveBeenLastCalledWith(false);
    });
  });

  it('не перезагружает декларации по событию своего сохранения', async () => {
    // Дефект: после сохранения страница получала событие settings:changed и
    // заново загружала весь интерфейс настроек, хотя ответ на сохранение уже
    // содержал актуальные декларации. Повторная загрузка задерживала отклик,
    // и закрытие раздела срабатывало с запозданием.
    const declaration = {
      space: 'settings.section',
      id: 'app.general',
      title: 'Общие',
      nodes: [{ type: 'Checkbox', props: { name: 'flag', label: 'Флаг', checked: false } }],
    };
    invoke.mockResolvedValue({
      version: 1,
      spaces: [
        {
          ...declaration,
          nodes: [{ type: 'Checkbox', props: { name: 'flag', label: 'Флаг', checked: true } }],
        },
      ],
    });

    const { component } = render(SettingsPage, {
      initialDeclarations: [{ declaration, diagnostics: [] }],
      initialError: '',
    });

    await fireEvent.click(screen.getByRole('checkbox'));
    component.save();

    await waitFor(() => {
      expect(invoke).toHaveBeenCalledWith(
        'invoke_base_plugin_operation',
        expect.objectContaining({ operation: 'save' }),
      );
    });
    const afterSave = invoke.mock.calls.length;

    // Событие о той же секции, что только что сохранена, не должно тянуть за
    // собой повторную загрузку интерфейса.
    await emitSettingsChanged('app.general');
    expect(invoke.mock.calls.length).toBe(afterSave);
  });

  it('не откатывает правку к ответу сохранения и не перерисовывает дерево', async () => {
    // Дефект: ответ на сохранение подменял декларации целиком, и `UiRenderer`
    // пересобирал контролы из ответа — страница перерисовывалась в момент, когда
    // пользователь закрывает раздел (при большом числе настроек это заметная
    // пауза), а значение контрола возвращалось к тому, что пришло в ответе.
    const declaration = {
      space: 'settings.section',
      id: 'app.general',
      title: 'Общие',
      nodes: [{ type: 'Checkbox', props: { name: 'flag', label: 'Флаг', checked: false } }],
    };
    // Ответ приходит со **старым** значением: правка пользователя не должна
    // откатиться, а дерево — пересобраться.
    invoke.mockResolvedValue({
      version: 1,
      spaces: [
        {
          ...declaration,
          nodes: [{ type: 'Checkbox', props: { name: 'flag', label: 'Флаг', checked: false } }],
        },
      ],
    });

    const onDirtyChange = vi.fn();
    const { component } = render(SettingsPage, {
      initialDeclarations: [{ declaration, diagnostics: [] }],
      initialError: '',
      onDirtyChange,
    });

    await fireEvent.click(screen.getByRole('checkbox'));
    expect(onDirtyChange).toHaveBeenLastCalledWith(true);
    component.save();

    await waitFor(() => {
      expect(invoke).toHaveBeenCalledWith(
        'invoke_base_plugin_operation',
        expect.objectContaining({ operation: 'save' }),
      );
    });
    await waitFor(() => {
      expect(onDirtyChange).toHaveBeenLastCalledWith(false);
    });
    // Правка на месте: ответ сохранения не переписал контрол.
    expect(screen.getByRole('checkbox').getAttribute('aria-checked')).toBe('true');
  });

  it('показывает только перечисленные секции', async () => {
    // Раздел «Система» собирает техническую секцию приложения, а «Общие» — все
    // остальные: фильтр задаёт страница, а не плагин.
    invoke.mockResolvedValue({
      version: 1,
      spaces: [
        {
          space: 'settings.section',
          id: 'app.general',
          title: 'Общие',
          nodes: [{ type: 'Text', props: { text: 'общее' } }],
        },
        {
          space: 'settings.section',
          id: 'app.system',
          title: 'Система',
          nodes: [{ type: 'Text', props: { text: 'техническое' } }],
        },
      ],
    });

    render(SettingsPage, { only: ['app.system'] });

    await waitFor(() => expect(screen.getByText('техническое')).toBeTruthy());
    expect(screen.queryByText('общее')).toBeNull();
  });

  it('не рисует своей кнопки сохранения и не заводит прокрутки', async () => {
    invoke.mockResolvedValue(
      uiResponse([{ type: 'Checkbox', props: { name: 'flag', label: 'Флаг', checked: false } }]),
    );

    const { container } = render(SettingsPage);

    await waitFor(() => expect(screen.getByText('Флаг')).toBeTruthy());
    // Кнопка сохранения стоит в шапке раздела, а не панелью у низа страницы.
    expect(container.querySelector('[data-testid="settings-footer"]')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Сохранить' })).toBeNull();
    // Прокрутку даёт страница-хозяин: второй полосы быть не должно.
    expect(container.querySelector('[data-testid="settings-sections"]')).toBeNull();
  });
});
