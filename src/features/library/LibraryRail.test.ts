import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import LibraryRail from './LibraryRail.svelte';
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

/** Пропсы панели. */
function railProps(overrides: Record<string, unknown> = {}) {
  return {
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

describe('панель библиотек', () => {
  it('показывает библиотеки с числом книг и счётчиком поиска', async () => {
    render(LibraryRail, { props: railProps() });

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
    render(LibraryRail, { props: railProps({ onOpen }) });

    const row = screen
      .getAllByTestId('library-switcher-item')
      .find((item) => item.textContent?.includes('other')) as HTMLElement;
    await fireEvent.click(within(row).getByTestId('library-open'));

    expect(onOpen).toHaveBeenCalledWith('/lib/other');
  });

  it('кнопка свойств открывает сведения вместо списка, возврат — обратно к списку', async () => {
    render(LibraryRail, { props: railProps() });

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

  it('метка активности одна: точка, а не подпись «загружена»', async () => {
    // Дефект: в свойствах любой доступной библиотеки стояла метка «загружена»,
    // и активную нельзя было отличить от остальных. Метка — точка состояния, как
    // у проектов: активна, не активна, недоступна.
    render(LibraryRail, {
      props: railProps({
        entries: [entry(), entry({ path: '/lib/other', bookCount: 7, available: false })],
      }),
    });

    await fireEvent.click(screen.getAllByTestId('library-properties-open')[0]);
    const activeDot = screen
      .getByTestId('library-card-status')
      .querySelector('[data-testid="card-status"]');
    expect(activeDot?.getAttribute('data-tone')).toBe('active');
    expect(screen.queryByText('загружена')).toBeNull();

    await fireEvent.click(screen.getByTestId('library-details-back'));
    await fireEvent.click(screen.getAllByTestId('library-properties-open')[1]);
    const missingDot = screen
      .getByTestId('library-card-status')
      .querySelector('[data-testid="card-status"]');
    expect(missingDot?.getAttribute('data-tone')).toBe('unavailable');
  });

  it('показывает прогресс индексации открываемой библиотеки', async () => {
    /** Обработчик события прогресса. */
    let onProgress: ((value: unknown) => void) | undefined;
    listen.mockImplementation(async (event, handler) => {
      if (event === 'library-index-progress') {
        onProgress = handler as (value: unknown) => void;
      }
      return () => {};
    });
    render(LibraryRail, { props: railProps({ openingPath: '/lib/other' }) });

    await waitFor(() => expect(onProgress).toBeTruthy());
    onProgress?.({ done: 3, total: 10, percent: 30 });

    await waitFor(() =>
      expect(screen.getByTestId('library-index-progress').textContent).toContain(
        'Обработано 3 из 10',
      ),
    );
  });

  it('сохраняет название библиотеки из формы оформления', async () => {
    const onChanged = vi.fn();
    render(LibraryRail, { props: railProps({ onChanged }) });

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

  it('сообщает об освобождении активной библиотеки при её удалении', async () => {
    const onReleased = vi.fn();
    const onChanged = vi.fn();
    invoke.mockImplementation(async (command) => {
      if (command === 'library_history_forget') {
        return { released: true };
      }
      return null;
    });
    render(LibraryRail, { props: railProps({ onReleased, onChanged }) });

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
