import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import LibrarySwitcher from './LibrarySwitcher.svelte';
import { invokeCommand, listenEvent } from '../../shared/app-bridge';
import type { LibraryHistoryEntry } from './library-history';

vi.mock('../../shared/app-bridge', () => ({
  invokeCommand: vi.fn(),
  listenEvent: vi.fn(async () => () => {}),
}));

const invoke = vi.mocked(invokeCommand);
const listen = vi.mocked(listenEvent);

/** Запись истории библиотек. */
function entry(overrides: Partial<LibraryHistoryEntry> = {}): LibraryHistoryEntry {
  return {
    path: '/lib/demo',
    provider: 'books-source',
    providerName: 'books-source',
    addedAtMillis: 1_700_000_000_000,
    available: true,
    bookCount: 3,
    ...overrides,
  };
}

/** Пропсы окна библиотек. */
function railProps(overrides: Record<string, unknown> = {}) {
  return {
    open: true,
    entries: [entry(), entry({ path: '/lib/other', bookCount: 7, addedAtMillis: 2 })],
    activePath: '/lib/demo',
    onOpen: vi.fn(),
    onAdd: vi.fn(),
    onChanged: vi.fn(),
    onReleased: vi.fn(),
    ...overrides,
  };
}

beforeEach(() => {
  invoke.mockReset();
  listen.mockReset();
  listen.mockImplementation(async () => () => {});
  invoke.mockResolvedValue(null);
});

describe('окно библиотек', () => {
  it('показывает библиотеки с числом книг и счётчиком поиска', async () => {
    render(LibrarySwitcher, { props: railProps() });

    expect(screen.getAllByTestId('library-switcher-item')).toHaveLength(2);
    expect(screen.getByText('3 книги')).toBeTruthy();
    expect(screen.getByTestId('libraries-filter-counter').textContent).toContain('2 из 2');

    await fireEvent.input(screen.getByPlaceholderText('Поиск библиотеки'), {
      target: { value: 'other' },
    });

    expect(screen.getAllByTestId('library-switcher-item')).toHaveLength(1);
    expect(screen.getByTestId('libraries-filter-counter').textContent).toContain('1 из 2');
  });

  it('выбор строки открывает библиотеку по пути', async () => {
    const onOpen = vi.fn();
    render(LibrarySwitcher, { props: railProps({ onOpen }) });

    const row = screen
      .getAllByTestId('library-switcher-item')
      .find((item) => item.textContent?.includes('other')) as HTMLElement;
    await fireEvent.click(within(row).getByTestId('library-open'));

    expect(onOpen).toHaveBeenCalledWith('/lib/other');
  });

  it('закрывает окно выбором открытой библиотеки', async () => {
    // Дефект: окно оставалось открытым после выбора, и его приходилось
    // закрывать вручную. Выбор уже открытой библиотеки — ответ, ради которого
    // окно открывали.
    render(LibrarySwitcher, { props: railProps() });

    const row = screen
      .getAllByTestId('library-switcher-item')
      .find((item) => item.textContent?.includes('demo')) as HTMLElement;
    await fireEvent.click(within(row).getByTestId('library-open'));

    await waitFor(() => expect(screen.queryByTestId('library-switcher-list')).toBeNull());
  });

  it('оставляет окно открытым, пока библиотека не открылась', () => {
    // Дефект: окно закрывалось сразу после нажатия, и ошибка открытия
    // оказывалась без места. Пока открытие не состоялось, список остаётся.
    const onOpen = vi.fn();
    render(LibrarySwitcher, { props: railProps({ onOpen }) });

    const row = screen
      .getAllByTestId('library-switcher-item')
      .find((item) => item.textContent?.includes('other')) as HTMLElement;
    void fireEvent.click(within(row).getByTestId('library-open'));

    expect(onOpen).toHaveBeenCalledWith('/lib/other');
    expect(screen.getByTestId('library-switcher-list')).toBeTruthy();
  });

  it('обязательное окно не закрывается без выбранной библиотеки', async () => {
    // Дефект: пустой раздел ничего не показывает, и закрытое окно оставило бы
    // человека ни с чем.
    render(LibrarySwitcher, { props: railProps({ open: true, activePath: null, required: true }) });

    expect(screen.queryByTestId('library-switcher-close')).toBeNull();
  });

  it('открывает свойства текущей библиотеки сразу, без списка', async () => {
    // Кнопка свойств рядом с названием в шапке ведёт прямо в свойства.
    const { component } = render(LibrarySwitcher, {
      props: railProps({ open: false }),
    });
    component.showDetails();

    await waitFor(() => expect(screen.getByTestId('library-card').textContent).toContain('demo'));
  });

  it('кнопка свойств открывает сведения вместо списка, возврат — обратно к списку', async () => {
    render(LibrarySwitcher, { props: railProps() });

    const row = screen
      .getAllByTestId('library-switcher-item')
      .find((item) => item.textContent?.includes('other')) as HTMLElement;
    await fireEvent.click(within(row).getByTestId('library-properties-open'));

    // Список заменён свойствами той же панели.
    expect(screen.queryByTestId('library-switcher-list')).toBeNull();
    expect(screen.getByTestId('library-card').textContent).toContain('other');
    expect(screen.getByTestId('library-card-path').textContent).toContain('/lib/other');
    expect(screen.getByTestId('library-card-books').textContent).toContain('7');

    await fireEvent.click(screen.getByTestId('library-details-back'));

    expect(screen.getByTestId('library-switcher-list')).toBeTruthy();
    expect(screen.queryByTestId('library-card')).toBeNull();
  });

  it('метка состояния одна: подпись с цветом, три состояния', async () => {
    // Дефект: у доступной библиотеки стояла подпись «загружена», и активную
    // нельзя было отличить от остальных. Метка называет состояние словом:
    // активно, доступно, недоступно — одинаково у проекта и библиотеки.
    render(LibrarySwitcher, {
      props: railProps({
        entries: [entry(), entry({ path: '/lib/other', bookCount: 7, available: false })],
      }),
    });

    await fireEvent.click(screen.getAllByTestId('library-properties-open')[0]);
    expect(screen.getByTestId('card-status-label').textContent).toContain('активно');
    expect(screen.queryByText('загружена')).toBeNull();

    await fireEvent.click(screen.getByTestId('library-details-back'));
    await fireEvent.click(screen.getAllByTestId('library-properties-open')[1]);
    expect(screen.getByTestId('card-status-label').textContent).toContain('недоступно');
  });

  it('показывает прогресс индексации внутри открываемого пункта', async () => {
    /** Обработчик события прогресса. */
    let onProgress: ((value: unknown) => void) | undefined;
    listen.mockImplementation(async (event, handler) => {
      if (event === 'library-index-progress') {
        onProgress = handler as (value: unknown) => void;
      }
      return () => {};
    });
    render(LibrarySwitcher, { props: railProps({ openingPath: '/lib/other' }) });

    await waitFor(() => expect(onProgress).toBeTruthy());
    onProgress?.({ done: 3, total: 10, percent: 30 });

    await waitFor(() => {
      const item = screen
        .getAllByTestId('library-switcher-item')
        .find((node) => node.textContent?.includes('other')) as HTMLElement;
      expect(item.getAttribute('data-progress')).toBe('true');
      const fill = within(item).getByTestId('library-progress-fill');
      expect(fill.style.width).toBe('30%');
    });
    // Отдельной полосы прогресса над списком больше нет.
    expect(screen.queryByTestId('library-index-progress')).toBeNull();
  });

  it('сохраняет название библиотеки из формы оформления', async () => {
    const onChanged = vi.fn();
    render(LibrarySwitcher, { props: railProps({ onChanged }) });

    await fireEvent.click(screen.getAllByTestId('library-properties-open')[0]);
    await fireEvent.click(screen.getByLabelText('Действия с библиотекой'));
    await fireEvent.click(await screen.findByRole('menuitem', { name: 'Добавить название' }));
    await fireEvent.input(
      within(screen.getByTestId('library-appearance-editor')).getByRole('textbox'),
      { target: { value: 'Домашняя' } },
    );
    await fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));

    await waitFor(() =>
      expect(invoke).toHaveBeenCalledWith(
        'library_history_appearance',
        expect.objectContaining({ path: '/lib/demo', name: 'Домашняя' }),
      ),
    );
    expect(onChanged).toHaveBeenCalled();
  });

  it('сбрасывает название и описание отдельными пунктами меню', async () => {
    // Сброс оформления по частям: название снимается одним пунктом, описание —
    // другим, и каждое поле не трогает остальные.
    invoke.mockClear();
    render(LibrarySwitcher, {
      props: railProps({
        entries: [
          entry({ name: 'Домашняя', description: 'Описание', icon: 'star', color: 'blue' }),
        ],
      }),
    });

    await fireEvent.click(screen.getAllByTestId('library-properties-open')[0]);
    await fireEvent.click(screen.getByLabelText('Действия с библиотекой'));
    await fireEvent.click(await screen.findByRole('menuitem', { name: 'Сбросить название' }));

    await waitFor(() =>
      expect(invoke).toHaveBeenCalledWith(
        'library_history_appearance',
        expect.objectContaining({
          path: '/lib/demo',
          name: null,
          description: 'Описание',
          icon: 'star',
          color: 'blue',
        }),
      ),
    );

    // Второй сброс снимает только описание: остальные поля он не трогает.
    await fireEvent.click(screen.getByLabelText('Действия с библиотекой'));
    await fireEvent.click(await screen.findByRole('menuitem', { name: 'Сбросить описание' }));

    await waitFor(() =>
      expect(invoke).toHaveBeenCalledWith(
        'library_history_appearance',
        expect.objectContaining({
          path: '/lib/demo',
          description: null,
          icon: 'star',
          color: 'blue',
        }),
      ),
    );
  });

  it('сбрасывает цвет и иконку кнопками рядом с палитрами', async () => {
    invoke.mockClear();
    render(LibrarySwitcher, {
      props: railProps({
        entries: [
          entry({ name: 'Домашняя', description: 'Описание', icon: 'star', color: 'blue' }),
        ],
      }),
    });

    await fireEvent.click(screen.getAllByTestId('library-properties-open')[0]);
    await fireEvent.click(screen.getByLabelText('Действия с библиотекой'));

    await fireEvent.click(await screen.findByTestId('menu-color-reset'));
    await waitFor(() =>
      expect(invoke).toHaveBeenCalledWith(
        'library_history_appearance',
        expect.objectContaining({
          path: '/lib/demo',
          name: 'Домашняя',
          description: 'Описание',
          icon: 'star',
          color: null,
        }),
      ),
    );

    await fireEvent.click(screen.getByLabelText('Действия с библиотекой'));
    await fireEvent.click(await screen.findByTestId('menu-icon-reset'));
    await waitFor(() =>
      expect(invoke).toHaveBeenCalledWith(
        'library_history_appearance',
        expect.objectContaining({
          path: '/lib/demo',
          name: 'Домашняя',
          description: 'Описание',
          icon: null,
          color: 'blue',
        }),
      ),
    );
  });

  it('не показывает в меню открытие папки: оно стоит кнопкой в свойствах', async () => {
    render(LibrarySwitcher, { props: railProps() });

    await fireEvent.click(screen.getAllByTestId('library-properties-open')[0]);
    await fireEvent.click(screen.getByLabelText('Действия с библиотекой'));

    expect(screen.queryByRole('menuitem', { name: 'Открыть папку' })).toBeNull();
    expect(screen.getByTestId('library-card-folder').textContent).toContain('Открыть папку');
  });

  it('сообщает об освобождении активной библиотеки при её удалении', async () => {
    const onReleased = vi.fn();
    const onChanged = vi.fn();
    invoke.mockImplementation(async (command) => {
      if (command === 'library_history_forget') {
        return { released: true };
      }
      return null;
    });
    render(LibrarySwitcher, { props: railProps({ onReleased, onChanged }) });

    await fireEvent.click(screen.getAllByTestId('library-properties-open')[0]);
    await fireEvent.click(screen.getByLabelText('Действия с библиотекой'));
    await fireEvent.click(await screen.findByRole('menuitem', { name: 'Убрать из списка' }));

    await waitFor(() =>
      expect(invoke).toHaveBeenCalledWith('library_history_forget', {
        path: '/lib/demo',
      }),
    );
    expect(onReleased).toHaveBeenCalledTimes(1);
    expect(onChanged).toHaveBeenCalled();
  });
});
