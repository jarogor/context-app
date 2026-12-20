import { fireEvent, render, screen, within, waitFor } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import NotesLibraryPage from './NotesLibraryPage.svelte';
import {
  bindNoteSetBook,
  completeNoteSetImport,
  exportNoteSet,
  normalizeSet,
  pickBookFile,
  prepareNoteSetImport,
  type NoteSetImport,
} from '../notes/notes';
import { bookChoices } from '../library/library';

vi.mock('../notes/notes', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../notes/notes')>();
  return {
    ...actual,
    exportNoteSet: vi.fn(async () => null),
    prepareNoteSetImport: vi.fn(async () => null),
    pickBookFile: vi.fn(async () => null),
    completeNoteSetImport: vi.fn(async () => null),
    bindNoteSetBook: vi.fn(async () => null),
  };
});

vi.mock('../library/library', () => ({
  bookChoices: vi.fn(async () => []),
}));

const prepare = vi.mocked(prepareNoteSetImport);
const complete = vi.mocked(completeNoteSetImport);
const exportSet = vi.mocked(exportNoteSet);
const pickFile = vi.mocked(pickBookFile);
const bindBook = vi.mocked(bindNoteSetBook);
const choices = vi.mocked(bookChoices);

beforeEach(() => {
  prepare.mockReset().mockResolvedValue(null);
  complete
    .mockReset()
    .mockResolvedValue(normalizeSet({ id: 'ns-mock', book_key: '/lib/a.epub', name: 'Набор' }));
  exportSet.mockReset().mockResolvedValue(null);
  pickFile.mockReset().mockResolvedValue(null);
  bindBook
    .mockReset()
    .mockResolvedValue(
      normalizeSet({ id: 'ns-9', book_key: '/lib/Книга.epub', name: 'Поделились' }),
    );
  choices.mockReset().mockResolvedValue([]);
});

/** Набор реестра из сырого ответа плагина. */
function set(raw: Record<string, unknown>) {
  return normalizeSet(raw);
}

describe('библиотека заметок', () => {
  it('показывает пустое состояние без наборов', () => {
    render(NotesLibraryPage, { props: { sets: [] } });
    expect(screen.getByTestId('notes-library-empty').textContent).toContain('пока нет');
  });

  it('ставит краткую сводку после поиска, без повтора числа наборов', () => {
    render(NotesLibraryPage, {
      props: {
        sets: [
          set({ id: 'ns-1', book_key: '/a.pdf', name: 'Основные', notes: [{ id: 'n1' }] }),
          set({ id: 'ns-2', book_key: '/b.pdf', name: 'Дополнительные', notes: [{ id: 'n2' }] }),
        ],
      },
    });
    // Счётчик найденного — внутри поля поиска, сводка — следующей строкой
    // после него: она про весь реестр, а не про найденное. Наборов в сводке
    // нет: их число уже показывает поле поиска.
    const search = screen.getByTestId('notes-filter-counter').closest('[data-search-field]');
    const summary = screen.getByTestId('notes-summary');
    expect(summary.textContent).toBe('2 заметки · 2 книги');
    expect(search).toBeTruthy();
    expect(search?.contains(summary)).toBe(false);
    expect(
      search!.compareDocumentPosition(summary) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('не рисует собственной шапки: раздел называет верхняя панель', () => {
    render(NotesLibraryPage, {
      props: { sets: [set({ id: 'ns-1', book_key: '/a.pdf', name: 'Основные' })] },
    });
    // Шапка страницы дублировала название раздела в верхней панели.
    expect(screen.queryByTestId('page-header')).toBeNull();
  });

  it('справа показывает кнопку импорта', async () => {
    render(NotesLibraryPage, {
      props: {
        sets: [set({ id: 'ns-1', book_key: '/a.pdf', name: 'Основные' })],
      },
    });
    const button = screen.getByRole('button', { name: 'Импорт' });
    expect(button.getAttribute('title')).toBe('Импортировать набор заметок из файла');
    // Кнопка только с иконкой: подписи внутри нет.
    expect(button.textContent?.trim()).toBe('');
    expect(button.querySelector('svg')).not.toBeNull();
    await fireEvent.click(button);
    expect(prepare).toHaveBeenCalledTimes(1);
  });

  it('кнопка импорта не акцентная: она не главное действие раздела', () => {
    // Импорт стоит рядом с поиском и не должен бросаться в глаза: заливка
    // обычной кнопки (`secondary`), а не акцентная `primary`.
    render(NotesLibraryPage, { props: { sets: [] } });
    const button = screen.getByRole('button', { name: 'Импорт' });
    expect(button.className).toContain('bg-root-bg-light dark:bg-surface-600');
    expect(button.className).not.toContain('bg-primary');
  });

  it('принимает набор сразу, без вопроса о книге', async () => {
    const pending: NoteSetImport = {
      path: '/tmp/Чужая книга.notes.json',
      name: 'Поделились',
      noteCount: 1,
      book: { name: 'Чужая книга.epub', title: 'Чужая книга' },
    };
    prepare.mockResolvedValue(pending);

    render(NotesLibraryPage, { props: { sets: [] } });
    await fireEvent.click(screen.getByRole('button', { name: 'Импорт' }));

    await waitFor(() => expect(complete).toHaveBeenCalledTimes(1));
    // Набор принимается без книги: её можно указать позже.
    expect(complete.mock.calls[0][0]).toEqual(pending);
    expect(choices).not.toHaveBeenCalled();
  });

  it('помечает набор без книги и не открывает для него панель проекта', async () => {
    const onOpenSet = vi.fn();
    render(NotesLibraryPage, {
      props: {
        sets: [
          set({
            id: 'ns-1',
            book_key: '',
            book_title: 'Чужая книга',
            name: 'Поделились',
            notes: [{ id: 'n1', quote: 'цитата' }],
          }),
        ],
        projects: [{ id: 'ws-1', name: 'Проект' }],
        onOpenSet,
      },
    });

    // Надпись о книге выделена: набор без книги не открыть, пока её не указали.
    const noBook = screen.getByTestId('notes-library-no-book');
    expect(noBook.textContent).toBe('Книга не указана');
    expect(noBook.className).toContain('font-medium');
    expect(noBook.parentElement?.getAttribute('title')).toBe(
      'Набор без книги: укажите книгу в меню набора',
    );

    // Строка раскрывает заметки — они принадлежат набору, а не книге.
    const row = screen.getByTestId('notes-library-set-toggle');
    expect(row).toHaveProperty('disabled', false);
    await fireEvent.click(row);
    expect(screen.getByTestId('notes-library-notes')).toBeTruthy();
    // Мест открытия у такого набора нет: вместо списка — что сделать.
    const panel = screen.getByTestId('notes-set-panel');
    expect(panel.querySelector('[data-testid="notes-set-no-book"]')).toBeTruthy();
    expect(panel.querySelector('[data-testid="notes-set-project-item"]')).toBeNull();
    expect(onOpenSet).not.toHaveBeenCalled();
  });

  it('раскрывает заметки набора без книги: их видно и можно искать', async () => {
    render(NotesLibraryPage, {
      props: {
        sets: [
          set({
            id: 'ns-1',
            book_key: '',
            name: 'Поделились',
            notes: [{ id: 'n1', quote: 'цитата из файла' }],
          }),
        ],
      },
    });

    await fireEvent.click(screen.getByTestId('notes-library-set-toggle'));
    expect(screen.getByTestId('notes-item').textContent).toContain('цитата из файла');
  });

  it('привязывает набор к книге, выбранной в диалоге', async () => {
    choices.mockResolvedValue([
      { key: '/lib/Чужая книга.epub', name: 'Чужая книга.epub', title: 'Чужая книга' },
    ]);
    render(NotesLibraryPage, {
      props: {
        sets: [set({ id: 'ns-1', book_key: '', book_title: 'Чужая книга', name: 'Поделились' })],
      },
    });

    // Книгу указывают в панели набора: это действие над выбранным набором.
    await fireEvent.click(screen.getByTestId('notes-library-set-toggle'));
    await fireEvent.click(screen.getByTestId('notes-set-bind'));

    const book = await screen.findByTestId('bind-book-item');
    await fireEvent.click(book);

    expect(bindBook).toHaveBeenCalledTimes(1);
    expect(bindBook.mock.calls[0][0]).toBe('ns-1');
    expect(bindBook.mock.calls[0][1]).toEqual({
      key: '/lib/Чужая книга.epub',
      title: 'Чужая книга',
    });
  });

  it('привязывает набор к книге, файл которой указан вручную', async () => {
    pickFile.mockResolvedValue({ key: '/моя/книга.epub', title: '' });
    render(NotesLibraryPage, {
      props: { sets: [set({ id: 'ns-1', book_key: '', name: 'Поделились' })] },
    });

    await fireEvent.click(screen.getByTestId('notes-library-set-toggle'));
    await fireEvent.click(screen.getByTestId('notes-set-bind'));
    await fireEvent.click(await screen.findByRole('button', { name: /Указать файл книги/ }));

    expect(bindBook.mock.calls[0][1]).toEqual({ key: '/моя/книга.epub', title: '' });
  });

  it('у привязанного набора предлагает указать другую книгу', async () => {
    render(NotesLibraryPage, {
      props: { sets: [set({ id: 'ns-1', book_key: '/a.pdf', name: 'Основные' })] },
    });

    await fireEvent.click(screen.getByTestId('notes-library-set-toggle'));
    expect(screen.getByTestId('notes-set-bind').textContent).toContain('Указать другую книгу');
  });

  it('экспортирует набор из панели вместе с именем файла книги', async () => {
    render(NotesLibraryPage, {
      props: {
        sets: [set({ id: 'ns-1', book_key: '/a.pdf', name: 'Основные' })],
      },
    });
    await fireEvent.click(screen.getByTestId('notes-library-set-toggle'));
    await fireEvent.click(screen.getByTestId('notes-set-export'));
    expect(exportSet).toHaveBeenCalledTimes(1);
    expect(exportSet).toHaveBeenCalledWith('ns-1', 'a.pdf');
  });

  it('сообщает об ошибке импорта всплывающим сообщением', async () => {
    prepare.mockRejectedValue(new Error('файл набора заметок не читается'));
    render(NotesLibraryPage, {
      props: {
        sets: [set({ id: 'ns-1', book_key: '/a.pdf', name: 'Основные' })],
      },
    });
    await fireEvent.click(screen.getByRole('button', { name: 'Импорт' }));
    const toast = await screen.findByRole('alert');
    expect(toast.textContent).toContain('файл набора заметок не читается');
  });

  it('показывает набор, а книгу — полным путём моноширинным', () => {
    render(NotesLibraryPage, {
      props: {
        sets: [set({ id: 'ns-1', book_key: '/lib/Книга A.pdf', name: 'Основные' })],
      },
    });
    expect(screen.getByTestId('notes-library-set-name').textContent).toBe('Основные');
    const book = screen.getByTestId('notes-library-book');
    expect(book.textContent).toContain('Книга A.pdf');
    expect(book.className).toContain('font-mono');
    // Пометки «не записано» больше нет.
    expect(screen.queryByTestId('notes-library-project')).toBeNull();
  });

  it('выводит последний проект открытия из истории', () => {
    render(NotesLibraryPage, {
      props: {
        sets: [set({ id: 'ns-1', book_key: '/a.pdf', name: 'A' })],
        projects: [
          { id: 'ws-1', name: 'Первое' },
          { id: 'ws-2', name: 'Второе' },
        ],
        projectHistory: { 'ns-1': ['ws-2', 'ws-1'] },
      },
    });
    expect(screen.getByTestId('notes-library-project').textContent).toBe('Второе');
  });

  it('ставит дату и проект одной строкой, книгу — отдельной', () => {
    render(NotesLibraryPage, {
      props: {
        sets: [
          set({
            id: 'ns-1',
            book_key: '/a.pdf',
            name: 'A',
            notes: [
              {
                id: 'n1',
                created_at_millis: 1_700_000_000_000,
                updated_at_millis: 1_700_000_000_000,
              },
            ],
          }),
        ],
        projects: [{ id: 'ws-1', name: 'Первое' }],
        projectHistory: { 'ns-1': ['ws-1'] },
      },
    });
    const meta = screen.getByTestId('notes-library-set-meta');
    const project = screen.getByTestId('notes-library-project');
    const book = screen.getByTestId('notes-library-book');
    // Перенос строки стоит после проекта и перед книгой: дата и проект
    // читаются вместе, книга начинает свою строку.
    const lineBreak = meta.querySelector('.basis-full');
    expect(lineBreak).toBeTruthy();
    expect(
      lineBreak!.compareDocumentPosition(project) & Node.DOCUMENT_POSITION_PRECEDING,
    ).toBeTruthy();
    expect(
      lineBreak!.compareDocumentPosition(book) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('раскрывает и сворачивает заметки нажатием по строке набора', async () => {
    render(NotesLibraryPage, {
      props: {
        sets: [
          set({
            id: 'ns-1',
            book_key: '/a.pdf',
            name: 'Основные',
            notes: [{ id: 'n1', quote: 'цитата' }],
          }),
        ],
      },
    });

    expect(screen.queryByTestId('notes-library-notes')).toBeNull();
    await fireEvent.click(screen.getByTestId('notes-library-set-toggle'));
    expect(within(screen.getByTestId('notes-library-set')).getByTestId('notes-item')).toBeTruthy();

    // Повторное нажатие по выбранной строке сворачивает заметки.
    await fireEvent.click(screen.getByTestId('notes-library-set-toggle'));
    expect(screen.queryByTestId('notes-library-notes')).toBeNull();
  });

  it('открывает панель выбора и показывает два списка проектов', async () => {
    render(NotesLibraryPage, {
      props: {
        sets: [set({ id: 'ns-1', book_key: '/lib/book.epub', name: 'A' })],
        projects: [
          { id: 'ws-1', name: 'Первое' },
          { id: 'ws-2', name: 'Второе' },
          { id: 'ws-3', name: 'Третье' },
        ],
        projectHistory: { 'ns-1': ['ws-2'] },
      },
    });

    expect(screen.queryByTestId('notes-set-panel')).toBeNull();
    fireEvent.click(screen.getByTestId('notes-library-set-toggle'));

    const panel = screen.getByTestId('notes-set-panel');
    expect(within(panel).getByTestId('notes-set-book').textContent).toContain('book.epub');
    // Где открывалось — первым, затем остальные за дополнительным шагом.
    expect(within(panel).getByText('Последнее открытие:')).toBeTruthy();
    expect(within(panel).getByTestId('notes-set-history-item').textContent).toContain('Второе');
    expect(within(panel).queryByTestId('notes-set-project-item')).toBeNull();
    await fireEvent.click(within(panel).getByTestId('notes-set-others-toggle'));
    const others = within(panel).getAllByTestId('notes-set-project-item');
    expect(others.map((item) => item.textContent?.trim())).toEqual(['Первое', 'Третье']);
    // Форма создания не показывается по умолчанию.
    expect(within(panel).queryByPlaceholderText('Новый проект')).toBeNull();
  });

  it('скрывает проекты, которых уже нет на устройстве', () => {
    render(NotesLibraryPage, {
      props: {
        sets: [set({ id: 'ns-1', book_key: '/a.pdf', name: 'A' })],
        projects: [{ id: 'ws-1', name: 'Первое' }],
        projectHistory: { 'ns-1': ['ws-gone', 'ws-1'] },
      },
    });
    fireEvent.click(screen.getByTestId('notes-library-set-toggle'));
    const panel = screen.getByTestId('notes-set-panel');
    expect(within(panel).getAllByTestId('notes-set-history-item')).toHaveLength(1);
    expect(within(panel).getByTestId('notes-set-history-item').textContent).toContain('Первое');
    expect(within(panel).queryAllByTestId('notes-set-project-item')).toHaveLength(0);
  });

  it('отдаёт интент открытия набора в выбранном проекте', async () => {
    const onOpenSet = vi.fn();
    render(NotesLibraryPage, {
      props: {
        sets: [set({ id: 'ns-1', book_key: '/a.pdf', name: 'A' })],
        projects: [{ id: 'ws-1', name: 'Первое' }],
        onOpenSet,
      },
    });
    fireEvent.click(screen.getByTestId('notes-library-set-toggle'));
    await fireEvent.click(screen.getByTestId('notes-set-others-toggle'));
    await fireEvent.click(screen.getByTestId('notes-set-project-item'));
    expect(onOpenSet).toHaveBeenCalledTimes(1);
    expect(onOpenSet.mock.calls[0][1]).toBe('ws-1');
  });

  it('заметки набора только читаются: нажатие по строке открывает набор целиком', async () => {
    const onOpenSet = vi.fn();
    render(NotesLibraryPage, {
      props: {
        sets: [
          set({
            id: 'ns-1',
            book_key: '/a.pdf',
            name: 'A',
            notes: [{ id: 'n1', quote: 'цитата' }],
          }),
        ],
        projects: [{ id: 'ws-1', name: 'Первое' }],
        onOpenSet,
      },
    });

    await fireEvent.click(screen.getByTestId('notes-library-set-toggle'));
    // Заметка в раскрытом наборе — не кнопка: она не обещает перехода.
    const entry = screen.getByTestId('notes-item');
    expect(entry.querySelector('[data-testid="notes-item-link"]')).toBeNull();
    expect(entry.getAttribute('data-selected')).toBe('false');

    await fireEvent.click(screen.getByTestId('notes-set-others-toggle'));
    await fireEvent.click(screen.getByTestId('notes-set-project-item'));
    expect(onOpenSet).toHaveBeenCalledTimes(1);
    expect(onOpenSet.mock.calls[0][1]).toBe('ws-1');
  });

  it('показывает форму создания только по кнопке и создаёт проект', async () => {
    const onCreateProject = vi.fn();
    render(NotesLibraryPage, {
      props: {
        sets: [set({ id: 'ns-1', book_key: '/a.pdf', name: 'A' })],
        projects: [{ id: 'ws-1', name: 'Первое' }],
        onCreateProject,
      },
    });
    fireEvent.click(screen.getByTestId('notes-library-set-toggle'));
    expect(screen.queryByPlaceholderText('Новый проект')).toBeNull();

    await fireEvent.click(screen.getByTestId('notes-set-create-project'));
    await fireEvent.input(screen.getByPlaceholderText('Новый проект'), {
      target: { value: 'Новое' },
    });
    await fireEvent.click(screen.getByLabelText('Создать'));
    expect(onCreateProject).toHaveBeenCalledTimes(1);
    expect(onCreateProject.mock.calls[0][1]).toBe('Новое');
  });

  it('фильтрует проекты поиском панели', async () => {
    render(NotesLibraryPage, {
      props: {
        sets: [set({ id: 'ns-1', book_key: '/a.pdf', name: 'A' })],
        projects: [
          { id: 'ws-1', name: 'Альфа' },
          { id: 'ws-2', name: 'Бета' },
        ],
      },
    });
    fireEvent.click(screen.getByTestId('notes-library-set-toggle'));
    await fireEvent.click(screen.getByTestId('notes-set-others-toggle'));
    await fireEvent.input(screen.getByPlaceholderText('Поиск проекта'), {
      target: { value: 'бета' },
    });
    const items = screen.getAllByTestId('notes-set-project-item');
    expect(items).toHaveLength(1);
    expect(items[0].textContent).toContain('Бета');
  });

  it('после закрытия панели на узком окне список остаётся на месте', async () => {
    // Дефект: закрытие сбрасывало только выбранный набор, а панель оставалась
    // «открытой». На узком окне она накладная и закрывает список, поэтому
    // страница оказывалась пустой: шапка и меню, а между ними ничего.
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: query.includes('63.99rem'),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      onchange: null,
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
    try {
      render(NotesLibraryPage, {
        props: {
          sets: [set({ id: 'ns-1', book_key: '/a.pdf', name: 'A' })],
          projects: [{ id: 'ws-1', name: 'Первое' }],
        },
      });
      await fireEvent.click(screen.getByTestId('notes-library-set-toggle'));
      expect(screen.getByTestId('notes-set-panel')).toBeTruthy();
      await fireEvent.click(screen.getByTestId('side-panel-close'));
      expect(screen.queryByTestId('notes-set-panel')).toBeNull();
      // Список наборов виден, а не спрятан под панелью.
      expect(screen.getByTestId('notes-library-set')).toBeTruthy();
      await waitFor(() =>
        expect(screen.getByTestId('page-content').className).not.toContain('invisible'),
      );
    } finally {
      window.matchMedia = original;
    }
  });

  it('стрелка раскрытия без подложки и цвета: меняется только направление', async () => {
    render(NotesLibraryPage, {
      props: { sets: [set({ id: 'ns-1', book_key: '/a.pdf', name: 'A' })] },
    });
    const arrow = () =>
      screen.getByTestId('notes-library-set-toggle').querySelector('svg') as SVGElement;
    const closedShape = arrow().innerHTML;
    // Стрелка — не кнопка и не плашка: от диктора она скрыта, своей подложки и
    // акцентного цвета у неё нет.
    expect(arrow().getAttribute('aria-hidden')).toBe('true');
    expect(arrow().className.baseVal ?? '').not.toContain('text-primary-700-300');
    expect(arrow().closest('[aria-hidden="true"] > span')).toBeNull();

    await fireEvent.click(screen.getByTestId('notes-library-set-toggle'));
    // Раскрытый набор — другая стрелка: направление вниз вместо вправо.
    expect(arrow().innerHTML).not.toBe(closedShape);
    expect(arrow().className.baseVal ?? '').not.toContain('rotate');
  });

  it('раскрытие — продолжение карточки, а заметки лежат на отдельной врезке с прокруткой', async () => {
    render(NotesLibraryPage, {
      props: {
        sets: [
          set({
            id: 'ns-1',
            book_key: '/a.pdf',
            name: 'A',
            notes: [{ id: 'n1', quote: 'цитата' }],
          }),
        ],
      },
    });
    await fireEvent.click(screen.getByTestId('notes-library-set-toggle'));
    const section = screen.getByTestId('notes-library-set');
    const notes = screen.getByTestId('notes-library-notes');
    // Раскрывается сам элемент списка: раскрытие — его продолжение, а не блок
    // внутри ещё одного внешнего блока.
    expect(notes.parentElement).toBe(section);
    // Рамка раскрытого набора держит одинаковый отступ со всех сторон: при
    // прокрутке список обрезается внутри рамки, а не по её краю.
    expect(notes.className).toContain('bg-surface-100 dark:bg-surface-700');
    expect(notes.className).toContain('p-3');
    const scroller = notes.firstElementChild as HTMLElement;
    expect(scroller.className).toContain('notes-scroll');
    expect(scroller.className).toContain('overflow-y-auto');
    expect(scroller.className).toContain('max-h-[');
    // Сама заметка внутри — отдельная карточка с собственным фоном.
    const entry = within(notes).getByTestId('notes-item');
    expect(entry.className).toContain('bg-root-bg-light dark:bg-surface-800');
    const list = screen.getByTestId('notes-library-notes').querySelector('ul') as HTMLElement;
    expect(list.className).not.toContain('bg-[');
  });

  it('наборы — отдельные карточки, а не строки одной таблицы', () => {
    render(NotesLibraryPage, {
      props: {
        sets: [
          set({ id: 'ns-1', book_key: '/a.pdf', name: 'A' }),
          set({ id: 'ns-2', book_key: '/b.pdf', name: 'B' }),
        ],
      },
    });
    const rows = screen.getAllByTestId('notes-library-set');
    const list = rows[0].parentElement as HTMLElement;
    expect(list.className).not.toContain('overflow-hidden');
    expect(list.className).not.toContain('bg-surface-100 dark:bg-surface-800');
    expect(list.className).not.toContain('rounded');
    expect(list.className).not.toContain('bg-[');
    for (const row of rows) {
      expect(row.className).toContain('rounded-[var(--radius)]');
      expect(row.className).toContain('bg-root-bg-light dark:bg-surface-800');
    }
  });

  it('выбранный набор — самая светлая ступень, неактивный — карточка с наведением', async () => {
    render(NotesLibraryPage, {
      props: {
        sets: [
          set({ id: 'ns-1', book_key: '/a.pdf', name: 'A' }),
          set({ id: 'ns-2', book_key: '/b.pdf', name: 'B' }),
        ],
      },
    });
    const toggle = (index: number) =>
      screen.getAllByTestId('notes-library-set-toggle')[index] as HTMLElement;
    expect(toggle(0).className).toContain('hover:bg-surface-100 dark:hover:bg-surface-700');
    expect(toggle(0).className).not.toContain('--row-fill');

    await fireEvent.click(toggle(0));
    expect(screen.getAllByTestId('notes-library-set')[0].className).toContain(
      'bg-surface-100 dark:bg-surface-700',
    );
    expect(toggle(0).className).not.toContain('surface-selected');
    expect(screen.getAllByTestId('notes-library-set')[0].getAttribute('data-selected')).toBe(
      'true',
    );
  });

  it('закрывает панель и оставляет реестр', async () => {
    render(NotesLibraryPage, {
      props: {
        sets: [set({ id: 'ns-1', book_key: '/a.pdf', name: 'A' })],
        projects: [{ id: 'ws-1', name: 'Первое' }],
      },
    });
    fireEvent.click(screen.getByTestId('notes-library-set-toggle'));
    expect(screen.getByTestId('notes-set-panel')).toBeTruthy();
    await fireEvent.click(screen.getByTestId('side-panel-close'));
    expect(screen.queryByTestId('notes-set-panel')).toBeNull();
    expect(screen.getByTestId('notes-library')).toBeTruthy();
  });

  it('сообщает об ошибке загрузки', () => {
    render(NotesLibraryPage, { props: { sets: [], error: 'сбой' } });
    expect(screen.getByTestId('notes-library-error').textContent).toContain('сбой');
  });
});

describe('полоса управления реестра заметок', () => {
  it('ставит импорт слева от поиска, порядок — справа', () => {
    render(NotesLibraryPage, {
      props: { sets: [set({ id: 'ns-1', book_key: '/a.pdf', name: 'A' })] },
    });

    const importButton = screen.getByRole('button', { name: 'Импорт' });
    const search = screen.getByTestId('notes-filter-counter').closest('[data-search-field]');
    const sort = screen.getByTestId('notes-library-sort');
    expect(importButton).toBeTruthy();
    expect(search).toBeTruthy();
    expect(sort).toBeTruthy();
    // Импорт стоит левее поля поиска.
    expect(
      importButton.compareDocumentPosition(search as Node) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('упорядочивает наборы по дате изменения и по алфавиту', async () => {
    localStorage.clear();
    render(NotesLibraryPage, {
      props: {
        sets: [
          set({ id: 'ns-1', book_key: '/a.pdf', name: 'Бета', created_at_millis: 1_000 }),
          set({ id: 'ns-2', book_key: '/b.pdf', name: 'Альфа', created_at_millis: 3_000 }),
        ],
      },
    });

    const names = () =>
      screen.getAllByTestId('notes-library-set-name').map((element) => element.textContent?.trim());
    // По умолчанию — по дате изменения, свежие сверху.
    expect(names()).toEqual(['Альфа', 'Бета']);

    await fireEvent.pointerDown(screen.getByRole('combobox', { name: 'Порядок наборов' }), {
      button: 0,
    });
    await fireEvent.pointerUp(screen.getByRole('option', { name: 'По алфавиту' }));
    await waitFor(() => expect(names()).toEqual(['Альфа', 'Бета']));

    // Кнопка направления разворачивает порядок.
    await fireEvent.click(screen.getByTestId('notes-library-sort-direction'));
    await waitFor(() => expect(names()).toEqual(['Бета', 'Альфа']));
  });
});
