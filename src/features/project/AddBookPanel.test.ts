import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AddBookPanel from './AddBookPanel.svelte';
import { searchBookChoices } from '../library/library';

vi.mock('../library/library', () => ({
  searchBookChoices: vi.fn(),
}));

vi.mock('../hotkeys/dismiss-layer', () => ({
  pushDismissLayer: vi.fn(() => () => {}),
}));

const search = vi.mocked(searchBookChoices);

/** Обработчики панели с заглушками. */
function handlers() {
  return {
    open: true,
    openPaths: {},
    tabCount: 1,
    openTabsLimit: 50,
    onAdd: vi.fn(),
    onOpenLibrary: vi.fn(),
    onAddFile: vi.fn(),
    onClose: vi.fn(),
  };
}

/** Ответ каталога с одной книгой. */
function oneBook() {
  return {
    choices: [
      {
        key: '/lib/demo-1.epub',
        name: 'demo-1.epub',
        title: 'Демо-книга',
        authors: 'Тестовый автор',
        format: 'epub',
      },
    ],
    total: 1,
  };
}

describe('панель добавления книги', () => {
  beforeEach(() => {
    search.mockReset();
    search.mockResolvedValue(oneBook());
  });

  it('показывает книги активной библиотеки сразу при открытии', async () => {
    render(AddBookPanel, { props: handlers() });

    await waitFor(() => expect(screen.getByTestId('add-book-item')).toBeTruthy());
    expect(screen.getByTestId('add-book-title').textContent).toContain('Демо-книга');
    expect(search).toHaveBeenCalledWith({ query: '', limit: 8 });
  });

  it('добавляет книгу вкладкой с путём, названием и форматом', async () => {
    const props = handlers();
    render(AddBookPanel, { props });

    await waitFor(() => expect(screen.getByTestId('add-book-add')).toBeTruthy());
    await fireEvent.click(screen.getByTestId('add-book-add'));

    expect(props.onAdd).toHaveBeenCalledWith({
      path: '/lib/demo-1.epub',
      title: 'Демо-книга',
      format: 'epub',
    });
  });

  it('поиск уходит в источник с задержкой и ограничением выдачи', async () => {
    render(AddBookPanel, { props: handlers() });
    await waitFor(() => expect(search).toHaveBeenCalledTimes(1));

    const field = screen.getByLabelText('Название или автор') as HTMLInputElement;
    await fireEvent.input(field, { target: { value: 'Демо' } });

    await waitFor(() =>
      expect(search).toHaveBeenCalledWith({ query: 'Демо', limit: 8 }),
    );
    // Набор текста не порождает запрос на каждую букву.
    expect(search).toHaveBeenCalledTimes(2);
  });

  it('помечает книгу, уже открытую вкладкой, но не запрещает добавить её снова', async () => {
    const props = { ...handlers(), openPaths: { '/lib/demo-1.epub': 2 } };
    render(AddBookPanel, { props });

    await waitFor(() => expect(screen.getByTestId('add-book-open-number')).toBeTruthy());
    expect(screen.getByTestId('add-book-open-number').textContent).toContain('№2');
    expect((screen.getByTestId('add-book-add') as HTMLButtonElement).disabled).toBe(false);
  });

  it('при достигнутом лимите вкладок добавление заблокировано', async () => {
    render(AddBookPanel, {
      props: { ...handlers(), tabCount: 50, openTabsLimit: 50 },
    });

    await waitFor(() => expect(screen.getByTestId('add-book-limit')).toBeTruthy());
    expect((screen.getByTestId('add-book-add') as HTMLButtonElement).disabled).toBe(true);
  });

  it('при ошибке каталога показывает сообщение, а не пустой список', async () => {
    search.mockRejectedValue(new Error('нет индекса'));
    render(AddBookPanel, { props: handlers() });

    await waitFor(() => expect(screen.getByTestId('add-book-error')).toBeTruthy());
    expect(screen.queryByTestId('add-book-empty')).toBeNull();
  });

  it('без загруженной библиотеки объясняет пустоту', async () => {
    search.mockResolvedValue({ choices: [], total: 0 });
    render(AddBookPanel, { props: handlers() });

    await waitFor(() => expect(screen.getByTestId('add-book-empty')).toBeTruthy());
    expect(screen.getByTestId('add-book-empty').textContent).toContain(
      'Библиотека ещё не загружена',
    );
  });

  it('выход в каталог библиотеки — отдельной кнопкой', async () => {
    const props = handlers();
    render(AddBookPanel, { props });

    await fireEvent.click(screen.getByText('Открыть библиотеку и выбрать…'));
    expect(props.onOpenLibrary).toHaveBeenCalled();
  });
});
