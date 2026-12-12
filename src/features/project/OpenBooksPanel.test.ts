import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import OpenBooksPanel from './OpenBooksPanel.svelte';
import type { ProjectTab } from './project';
import { dismissTopLayer, resetDismissLayers } from '../hotkeys/dismiss-layer';

vi.mock('../reader/reader', () => ({
  openBookFile: vi.fn(),
}));

import { openBookFile } from '../reader/reader';

const openExternal = vi.mocked(openBookFile);

beforeEach(() => {
  openExternal.mockReset();
});

afterEach(() => {
  resetDismissLayers();
  vi.unstubAllGlobals();
});

/** Вкладка с заданным оформлением. */
function tab(id: string, overrides: Partial<ProjectTab> = {}): ProjectTab {
  return {
    id,
    path: `/lib/${id}.epub`,
    title: `Книга ${id}`,
    format: 'epub',
    zoom: 100,
    position: 0,
    mode: 'scroll',
    ...overrides,
  };
}

/** Обработчики панели с заглушками по умолчанию. */
function handlers() {
  return {
    openTabsLimit: 50,
    onSelect: vi.fn<(id: string) => void>(),
    onClose: vi.fn<(id: string) => void>(),
    onDuplicate: vi.fn<(id: string) => void>(),
    onReorder: vi.fn<(id: string, toIndex: number) => void>(),
    onEditAppearance: vi.fn(),
    onAddBook: vi.fn(),
    onAddFile: vi.fn(),
  };
}

describe('панель открытых книг: оформление', () => {
  it('показывает имя, иконку, цвет и описание', () => {
    render(OpenBooksPanel, {
      props: {
        tabs: [
          tab('t1', {
            name: 'Черновик',
            description: 'сравнение глав',
            icon: 'star',
            color: 'blue',
          }),
        ],
        activeTabId: 't1',
        ...handlers(),
      },
    });

    expect(screen.getByText('Черновик')).toBeTruthy();
    expect(screen.getByTestId('open-books-item-description').textContent).toContain(
      'сравнение глав',
    );
    // Цвет вкладки показывает кнопка меню: строка списка нейтральна, как и на
    // полосе вкладок, где цвет живёт только на номере.
    const menu = screen.getByLabelText('Оформление вкладки');
    expect(menu.getAttribute('style') ?? '').toContain('var(--accent-fill-blue');
    expect(screen.getByTestId('open-books-item').getAttribute('style')).toBeNull();
    // Иконка вкладки стоит в строке рядом с названием.
    expect(screen.getByTestId('open-books-item').querySelector('svg')).toBeTruthy();
  });

  it('показывает путь к файлу книги', () => {
    render(OpenBooksPanel, {
      props: { tabs: [tab('t1')], activeTabId: 't1', ...handlers() },
    });

    const path = screen.getByTestId('open-books-item-path');
    expect(path.textContent).toContain('/lib/t1.epub');
    expect(path.closest('[title]')?.getAttribute('title')).toBe('/lib/t1.epub');
  });

  it('отделяет метку формата и путь от строки над ними', () => {
    render(OpenBooksPanel, {
      props: {
        tabs: [tab('t1', { name: 'Черновик', description: 'сравнение глав' })],
        activeTabId: 't1',
        ...handlers(),
      },
    });

    const meta = screen.getByTestId('open-books-item-meta');
    // Дефект: у служебного ряда было только нижнее поле, и метка формата с
    // путём прилипали к названию и описанию. Верхний зазор отделяет ряд от
    // любого содержимого над ним.
    expect(meta.className).toContain('pt-1');
    // Снизу поле тише: ряд последний в строке, и полное поле вместе с полем
    // карточки давало лишний низ.
    expect(meta.className).toContain('pb-0.5');
  });

  it('показывает формат книги вместо иконки каталога у пути', () => {
    render(OpenBooksPanel, {
      props: {
        tabs: [tab('t1'), tab('t2', { format: 'fb2' }), tab('t3', { format: 'pdf' })],
        activeTabId: 't1',
        ...handlers(),
      },
    });

    const badges = screen
      .getAllByTestId('open-books-item-path-badge')
      .map((element) => element.textContent?.trim());
    expect(badges).toEqual(['EPUB', 'FB2', 'PDF']);
  });

  it('не показывает метку у вкладки без формата', () => {
    render(OpenBooksPanel, {
      props: { tabs: [tab('t1', { format: '' })], activeTabId: 't1', ...handlers() },
    });

    expect(screen.queryByTestId('open-books-item-path-badge')).toBeNull();
  });

  it('называет книгу первой строкой, а своё имя — второй', () => {
    render(OpenBooksPanel, {
      props: { tabs: [tab('t1', { name: 'Черновик' })], activeTabId: 't1', ...handlers() },
    });

    // Книга остаётся там, где её ожидает пользователь: первой строкой вкладки.
    expect(screen.getByTestId('open-books-item-book').textContent).toBe('Книга t1');
    // Своё имя встаёт ниже и не вытесняет книгу.
    expect(screen.getByTestId('open-books-item-name').textContent).toBe('Черновик');
    const meta = screen.getByTestId('open-books-item-meta');
    expect(meta.textContent).not.toContain('Книга t1');
    expect(meta.textContent).toContain('/lib/t1.epub');
  });

  it('не показывает второй строки, когда вкладка не переименована', () => {
    render(OpenBooksPanel, {
      props: { tabs: [tab('t1')], activeTabId: 't1', ...handlers() },
    });

    expect(screen.getByTestId('open-books-item-book').textContent).toBe('Книга t1');
    expect(screen.queryByTestId('open-books-item-name')).toBeNull();
  });

  it('оставляет прежний вид пункта без оформления', () => {
    render(OpenBooksPanel, {
      props: { tabs: [tab('t1')], activeTabId: 't1', ...handlers() },
    });

    expect(screen.getByText('Книга t1')).toBeTruthy();
    expect(screen.queryByTestId('open-books-item-description')).toBeNull();
    expect(screen.getByTestId('open-books-item').getAttribute('style')).toBeNull();
  });

  it('отмечает активную вкладку и не несёт отдельной кнопки закрытия', () => {
    render(OpenBooksPanel, {
      props: { tabs: [tab('t1'), tab('t2')], activeTabId: 't2', ...handlers() },
    });

    const items = screen.getAllByTestId('open-books-item');
    expect(items[0].getAttribute('data-active')).toBe('false');
    expect(items[1].getAttribute('data-active')).toBe('true');
    // Отдельная кнопка закрытия убрана: закрытие — пункт меню оформления.
    expect(screen.queryByLabelText('Закрыть вкладку')).toBeNull();
  });

  it('оформляет пункт как строку заметок: фоны без обводок', () => {
    render(OpenBooksPanel, {
      props: { tabs: [tab('t1'), tab('t2')], activeTabId: 't2', ...handlers() },
    });

    const items = screen.getAllByTestId('open-books-item');
    // Каждая строка на своей поверхности, поэтому список читается списком, а
    // не пустым фоном: активная — поверхность содержимого, неактивная —
    // промежуточная ступень, отделённая и от полосы, и от активной.
    expect(items[0].className).toContain('bg-[var(--tab-inactive-surface)]');
    expect(items[0].className).toContain('text-[var(--tab-inactive-foreground)]');
    expect(items[0].className).not.toContain('bg-[var(--tab-active-surface)]');
    expect(items[1].className).toContain('bg-[var(--tab-active-surface)]');
    expect(items[1].className).toContain('text-[var(--tab-active-foreground)]');
    for (const item of items) {
      expect(item.className).not.toContain('border');
    }
  });

  it('отвечает на наведение обводкой внутрь, а не сменой фона', () => {
    render(OpenBooksPanel, {
      props: { tabs: [tab('t1'), tab('t2')], activeTabId: 't1', ...handlers() },
    });

    // Неактивная строка — та, что отзывается на курсор: у выбранной вкладки
    // обводка не нужна, она и так стоит на своей поверхности.
    const row = screen.getAllByTestId('open-books-item')[1];
    // Фон строки под курсором не меняется: смена заливки вспыхивала плашкой и
    // спорила с выбранной вкладкой. Отзывается тусклая обводка.
    expect(row.className).not.toContain('hover:bg-');
    expect(row.className).toContain('hover:outline-1');
    expect(row.className).toContain('hover:-outline-offset-1');
    expect(row.className).toContain('hover:outline-[var(--tab-hover-line)]');
  });

  it('оставляет строку одинаковой у цветной и нецветной вкладки', () => {
    render(OpenBooksPanel, {
      props: {
        tabs: [tab('t1', { color: 'blue' }), tab('t2', { color: 'blue' })],
        activeTabId: 't1',
        ...handlers(),
      },
    });

    const items = screen.getAllByTestId('open-books-item');
    // Цвет вкладки на фон строки не влияет: активная на поверхности
    // содержимого, неактивная — на промежуточной ступени, как у строк без цвета.
    expect(items[0].className).toContain('bg-[var(--tab-active-surface)]');
    expect(items[0].className).not.toContain('bg-[var(--item-fill-active)]');
    expect(items[1].className).toContain('bg-[var(--tab-inactive-surface)]');
    expect(items[1].className).not.toContain('bg-[var(--tab-active-surface)]');
    expect(items[1].className).toContain('text-[var(--tab-inactive-foreground)]');
    for (const item of items) {
      expect(item.className).not.toContain('border');
    }
  });

  it('красит номер и кнопку меню цветной вкладки', () => {
    render(OpenBooksPanel, {
      props: {
        tabs: [tab('t1', { color: 'blue' })],
        activeTabId: 't1',
        ...handlers(),
      },
    });

    // В списке номер нейтрален: цвет вкладки живёт только на полосе.
    const number = screen.getByTestId('open-books-item-number');
    expect(number.className).not.toContain('bg-[var(--item-mark-fill)]');
    const menu = screen.getByLabelText('Оформление вкладки');
    expect(menu.getAttribute('style')).toContain('var(--accent-fill-blue');
  });
});

describe('панель открытых книг: поиск', () => {
  it('фильтрует по имени, названию книги и описанию', async () => {
    render(OpenBooksPanel, {
      props: {
        tabs: [
          tab('t1', { name: 'Черновик' }),
          tab('t2'),
          tab('t3', { description: 'глубокий анализ' }),
        ],
        activeTabId: 't1',
        ...handlers(),
      },
    });
    const query = screen.getByLabelText('Поиск по вкладкам');

    await fireEvent.input(query, { target: { value: 'черновик' } });
    expect(screen.queryByText('Книга t2')).toBeNull();
    expect(screen.getByText('Черновик')).toBeTruthy();

    await fireEvent.input(query, { target: { value: 't2' } });
    expect(screen.getByText('Книга t2')).toBeTruthy();
    expect(screen.queryByText('Черновик')).toBeNull();

    await fireEvent.input(query, { target: { value: 'анализ' } });
    expect(screen.getByText('Книга t3')).toBeTruthy();
    expect(screen.queryByText('Книга t2')).toBeNull();
  });

  it('показывает пустое состояние поиска, не меняя состав вкладок', async () => {
    const tabs = [tab('t1'), tab('t2')];
    render(OpenBooksPanel, { props: { tabs, activeTabId: 't1', ...handlers() } });

    await fireEvent.input(screen.getByLabelText('Поиск по вкладкам'), {
      target: { value: 'нет такого' },
    });

    expect(screen.getByTestId('open-books-search-empty')).toBeTruthy();
    expect(tabs).toHaveLength(2);
  });
});

describe('панель открытых книг: правка оформления по пунктам меню', () => {
  it('выбор цвета вызывает правку только цвета', async () => {
    const base = handlers();
    render(OpenBooksPanel, {
      props: { tabs: [tab('t1', { color: 'red' })], activeTabId: 't1', ...base },
    });

    await fireEvent.click(screen.getByLabelText('Оформление вкладки'));
    await fireEvent.click(await screen.findByLabelText('синий'));

    expect(base.onEditAppearance).toHaveBeenCalledWith('t1', { color: 'blue' });
  });

  it('выбор иконки вызывает правку только иконки', async () => {
    const base = handlers();
    render(OpenBooksPanel, {
      props: { tabs: [tab('t1')], activeTabId: 't1', ...base },
    });

    await fireEvent.click(screen.getByLabelText('Оформление вкладки'));
    await fireEvent.click(await screen.findByTestId('menu-icon-star'));

    expect(base.onEditAppearance).toHaveBeenCalledWith('t1', { icon: 'star' });
  });

  it('правка названия сохраняет только имя', async () => {
    const base = handlers();
    render(OpenBooksPanel, {
      props: { tabs: [tab('t1')], activeTabId: 't1', ...base },
    });

    await fireEvent.click(screen.getByLabelText('Оформление вкладки'));
    await fireEvent.click(await screen.findByRole('menuitem', { name: 'Добавить название' }));
    await fireEvent.input(screen.getByLabelText('Название вкладки'), {
      target: { value: 'Черновик' },
    });
    await fireEvent.click(screen.getByLabelText('Сохранить'));

    expect(base.onEditAppearance).toHaveBeenCalledWith('t1', { name: 'Черновик' });
    expect(screen.queryByLabelText('Название вкладки')).toBeNull();
  });

  it('правка описания сохраняет только описание', async () => {
    const base = handlers();
    render(OpenBooksPanel, {
      props: { tabs: [tab('t1', { name: 'Имя' })], activeTabId: 't1', ...base },
    });

    await fireEvent.click(screen.getByLabelText('Оформление вкладки'));
    await fireEvent.click(await screen.findByRole('menuitem', { name: 'Добавить описание' }));
    await fireEvent.input(screen.getByLabelText('Описание вкладки'), {
      target: { value: 'сравнение глав' },
    });
    await fireEvent.click(screen.getByLabelText('Сохранить'));

    expect(base.onEditAppearance).toHaveBeenCalledWith('t1', { description: 'сравнение глав' });
  });

  it('отмена правки не сохраняет и не мешает открыть её снова', async () => {
    const base = handlers();
    render(OpenBooksPanel, {
      props: { tabs: [tab('t1', { name: 'Имя' })], activeTabId: 't1', ...base },
    });

    await fireEvent.click(screen.getByLabelText('Оформление вкладки'));
    // Имя уже задано, поэтому пункт предлагает редактирование, а не добавление.
    await fireEvent.click(await screen.findByRole('menuitem', { name: 'Редактировать название' }));
    await fireEvent.input(screen.getByLabelText('Название вкладки'), {
      target: { value: 'X' },
    });
    await fireEvent.click(screen.getByLabelText('Отмена'));
    expect(base.onEditAppearance).not.toHaveBeenCalled();

    await fireEvent.click(screen.getByLabelText('Оформление вкладки'));
    await fireEvent.click(await screen.findByRole('menuitem', { name: 'Редактировать название' }));
    expect((screen.getByLabelText('Название вкладки') as HTMLInputElement).value).toBe('Имя');
  });

  it('удаление значения кнопкой формы снимает свойство', async () => {
    const base = handlers();
    render(OpenBooksPanel, {
      props: { tabs: [tab('t1', { name: 'Имя' })], activeTabId: 't1', ...base },
    });

    await fireEvent.click(screen.getByLabelText('Оформление вкладки'));
    await fireEvent.click(await screen.findByRole('menuitem', { name: 'Редактировать название' }));
    await fireEvent.click(screen.getByLabelText('Удалить название'));

    expect(base.onEditAppearance).toHaveBeenCalledWith('t1', { name: undefined });
  });

  it('сброс оформления очищает все поля вкладки', async () => {
    const base = handlers();
    render(OpenBooksPanel, {
      props: {
        tabs: [
          tab('t1', {
            name: 'Имя',
            description: 'Описание',
            icon: 'star',
            color: 'blue',
          }),
        ],
        activeTabId: 't1',
        ...base,
      },
    });

    await fireEvent.click(screen.getByLabelText('Оформление вкладки'));
    await fireEvent.click(await screen.findByRole('menuitem', { name: 'Сбросить все изменения' }));

    expect(base.onEditAppearance).toHaveBeenCalledWith('t1', {
      name: undefined,
      description: undefined,
      icon: undefined,
      color: undefined,
    });
  });

  it('закрытие вкладки доступно пунктом контекстного меню', async () => {
    const base = handlers();
    render(OpenBooksPanel, {
      props: { tabs: [tab('t1')], activeTabId: 't1', ...base },
    });

    await fireEvent.click(screen.getByLabelText('Оформление вкладки'));
    await fireEvent.click(await screen.findByRole('menuitem', { name: 'Закрыть вкладку' }));

    expect(base.onClose).toHaveBeenCalledWith('t1');
    expect(base.onEditAppearance).not.toHaveBeenCalled();
  });

  it('дублирование вкладки доступно пунктом контекстного меню', async () => {
    const base = handlers();
    render(OpenBooksPanel, {
      props: { tabs: [tab('t1')], activeTabId: 't1', ...base },
    });

    await fireEvent.click(screen.getByLabelText('Оформление вкладки'));
    await fireEvent.click(await screen.findByRole('menuitem', { name: 'Дублировать вкладку' }));

    expect(base.onDuplicate).toHaveBeenCalledWith('t1');
    expect(base.onClose).not.toHaveBeenCalled();
    expect(base.onEditAppearance).not.toHaveBeenCalled();
  });

  it('копирует полный путь книги пунктом контекстного меню', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const base = handlers();
    render(OpenBooksPanel, {
      props: { tabs: [tab('t1', { path: '/lib/deep/book.epub' })], activeTabId: 't1', ...base },
    });

    await fireEvent.click(screen.getByLabelText('Оформление вкладки'));
    await fireEvent.click(await screen.findByRole('menuitem', { name: 'Скопировать путь' }));

    // Копируется полный адрес, а не подпись строки или её середина.
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('/lib/deep/book.epub'));
    // Копирование ничего не меняет во вкладке.
    expect(base.onClose).not.toHaveBeenCalled();
    expect(base.onEditAppearance).not.toHaveBeenCalled();
  });
});

describe('панель открытых книг: открытие книги в другой программе', () => {
  it('открывает файл вкладки системным приложением', async () => {
    // Книга открывается тем файлом, что лежит во вкладке: проект и
    // вкладка при этом не меняются.
    render(OpenBooksPanel, {
      props: {
        ...handlers(),
        tabs: [tab('t1', { path: '/lib/book.pdf' })],
        activeTabId: 't1',
      },
    });

    await fireEvent.click(screen.getByLabelText('Оформление вкладки'));
    await fireEvent.click(
      await screen.findByRole('menuitem', { name: 'Открыть в другой программе' }),
    );

    await waitFor(() => expect(openExternal).toHaveBeenCalledWith('/lib/book.pdf'));
  });

  it('не закрывает и не дублирует вкладку при внешнем открытии', async () => {
    const base = handlers();
    render(OpenBooksPanel, {
      props: { ...base, tabs: [tab('t1')], activeTabId: 't1' },
    });

    await fireEvent.click(screen.getByLabelText('Оформление вкладки'));
    await fireEvent.click(
      await screen.findByRole('menuitem', { name: 'Открыть в другой программе' }),
    );

    await waitFor(() => expect(openExternal).toHaveBeenCalled());
    expect(base.onClose).not.toHaveBeenCalled();
    expect(base.onDuplicate).not.toHaveBeenCalled();
    expect(base.onEditAppearance).not.toHaveBeenCalled();
  });
});

describe('панель открытых книг: живой порядок при переносе', () => {
  /** Прямоугольник элемента с заданными границами. */
  function rect(top: number, bottom: number): DOMRect {
    return {
      top,
      bottom,
      left: 0,
      right: 100,
      width: 100,
      height: bottom - top,
      x: 0,
      y: top,
      toJSON: () => ({}),
    } as DOMRect;
  }

  /** Строки списка с искусственными границами: по 40px друг под другом. */
  function mockRows() {
    screen.getByTestId('open-books-list').getBoundingClientRect = () => rect(0, 400);
    screen
      .getAllByTestId('open-books-item')
      .forEach(
        (item, index) => (item.getBoundingClientRect = () => rect(index * 40, index * 40 + 40)),
      );
  }

  /** Нажатие на строку с заданным идентификатором. */
  async function pressRow(id: string) {
    const row = screen.getAllByTestId('open-books-item').find((item) => item.dataset.tabId === id);
    if (!row) {
      throw new Error(`строка ${id} не найдена`);
    }
    const box = row.getBoundingClientRect();
    await fireEvent.pointerDown(row, {
      pointerId: 1,
      button: 0,
      clientX: 10,
      clientY: box.top + 20,
    });
  }

  /** Движение указателя на окно. */
  async function movePointer(y: number) {
    window.dispatchEvent(
      new PointerEvent('pointermove', { pointerId: 1, clientX: 10, clientY: y }),
    );
  }

  /** Порядок вкладок в списке по идентификаторам. */
  function order(): string[] {
    return screen.getAllByTestId('open-books-item').map((item) => item.dataset.tabId ?? '');
  }

  it('показывает будущий порядок и набросок до отпускания указателя', async () => {
    // Дефект: при переносе менялась только обводка, а строки стояли на месте —
    // что получится после отпускания, видно не было.
    const base = handlers();
    render(OpenBooksPanel, {
      props: { ...base, tabs: [tab('t1'), tab('t2'), tab('t3')], activeTabId: 't1' },
    });
    mockRows();

    await pressRow('t1');
    await movePointer(60);

    // Первая вкладка уже стоит на месте второй, а её строка — набросок.
    expect(order()).toEqual(['t2', 't1', 't3']);
    const draft = screen
      .getAllByTestId('open-books-item')
      .find((item) => item.dataset.tabId === 't1');
    expect(draft?.className).toContain('drag-draft');
    expect(draft?.dataset.dragging).toBe('true');
    // Номер показывает будущее место: первая вкладка стала второй.
    const numbers = screen.getAllByTestId('open-books-item-number').map((item) => item.textContent);
    expect(numbers).toEqual(['1', '2', '3']);
    // Порядок в состоянии ещё не менялся: перестановка — по отпусканию.
    expect(base.onReorder).not.toHaveBeenCalled();
  });

  it('рисует набросок одинаково у активной и неактивной вкладки', async () => {
    // Дефект: набросок брал заливку строки, и у выбранной вкладки сетка была
    // контрастнее. Теперь у наброска свой тон, а заливка строки не применяется.
    render(OpenBooksPanel, {
      props: { ...handlers(), tabs: [tab('t1'), tab('t2')], activeTabId: 't1' },
    });
    mockRows();

    // Переносим неактивную вторую вкладку на место активной первой.
    await pressRow('t2');
    await movePointer(20);

    const draft = screen
      .getAllByTestId('open-books-item')
      .find((item) => item.dataset.tabId === 't2');
    expect(draft?.className).toContain('drag-draft');
    // Заливка активной и неактивной строки у наброска не применяется.
    expect(draft?.className).not.toContain('bg-[var(--tab-active-surface)]');
    expect(draft?.className).not.toContain('bg-[var(--tab-inactive-surface)]');

    dismissTopLayer();
  });

  it('по отпусканию фиксирует показанный порядок', async () => {
    const base = handlers();
    render(OpenBooksPanel, {
      props: { ...base, tabs: [tab('t1'), tab('t2'), tab('t3')], activeTabId: 't1' },
    });
    mockRows();

    await pressRow('t1');
    await movePointer(60);
    await fireEvent.pointerUp(window, { pointerId: 1, clientX: 10, clientY: 60 });

    expect(base.onReorder).toHaveBeenCalledWith('t1', 1);
    // Наброска больше нет.
    expect(
      screen.getByText('Книга t1').closest('[data-testid="open-books-item"]')?.className,
    ).not.toContain('drag-draft');
  });

  it('по Escape возвращает исходный порядок и ничего не переставляет', async () => {
    const base = handlers();
    render(OpenBooksPanel, {
      props: { ...base, tabs: [tab('t1'), tab('t2'), tab('t3')], activeTabId: 't1' },
    });
    mockRows();

    await pressRow('t1');
    await movePointer(60);
    expect(order()).toEqual(['t2', 't1', 't3']);

    expect(dismissTopLayer()).toBe(true);
    await fireEvent.pointerUp(window, { pointerId: 1, clientX: 10, clientY: 60 });

    // Порядок вернулся, перестановки не было, отпускание ничего не выбрало.
    expect(order()).toEqual(['t1', 't2', 't3']);
    expect(base.onReorder).not.toHaveBeenCalled();
    expect(base.onSelect).not.toHaveBeenCalled();
  });
});

describe('панель открытых книг: активная вкладка остаётся видимой', () => {
  /** Прямоугольник элемента с заданными границами. */
  function rect(top: number, bottom: number): DOMRect {
    return {
      top,
      bottom,
      left: 0,
      right: 100,
      width: 100,
      height: bottom - top,
      x: 0,
      y: top,
      toJSON: () => ({}),
    } as DOMRect;
  }

  /** Список и его строки с искусственными границами: высота списка 100px. */
  function mockGeometry() {
    const list = screen.getByTestId('open-books-list');
    list.getBoundingClientRect = () => rect(0, 100);
    const items = screen.getAllByTestId('open-books-item');
    // Каждая строка высотой 40px идёт подряд: первая — 0–40, вторая — 40–80,
    // третья — 80–120 (частично видна), четвёртая — 120–160 (не видна).
    items.forEach((item, index) => {
      item.getBoundingClientRect = () => rect(index * 40, index * 40 + 40);
    });
    return { list, items };
  }

  it('прокручивает список к вкладке, выбранной снаружи панели', async () => {
    // Дефект: вкладку переключали в полосе сверху, а список панели оставался
    // на прежнем месте, и выбранной вкладки не было видно.
    const { rerender } = render(OpenBooksPanel, {
      props: {
        tabs: [tab('t1'), tab('t2'), tab('t3'), tab('t4')],
        activeTabId: 't1',
        ...handlers(),
      },
    });
    const { list } = mockGeometry();

    await rerender({
      tabs: [tab('t1'), tab('t2'), tab('t3'), tab('t4')],
      activeTabId: 't4',
      ...handlers(),
    });

    // Четвёртая строка кончается на 160px при высоте списка 100px.
    expect(list.scrollTop).toBe(60);
  });

  it('не двигает список, если выбранная вкладка уже видна', async () => {
    const { rerender } = render(OpenBooksPanel, {
      props: {
        tabs: [tab('t1'), tab('t2'), tab('t3'), tab('t4')],
        activeTabId: 't1',
        ...handlers(),
      },
    });
    const { list } = mockGeometry();
    list.scrollTop = 40;

    await rerender({
      tabs: [tab('t1'), tab('t2'), tab('t3'), tab('t4')],
      activeTabId: 't2',
      ...handlers(),
    });

    // Вторая строка (40–80) целиком внутри видимой части 40–140.
    expect(list.scrollTop).toBe(40);
  });

  it('не ищет вкладку, скрытую поиском', async () => {
    const { rerender } = render(OpenBooksPanel, {
      props: {
        tabs: [tab('t1'), tab('t2'), tab('t3'), tab('t4')],
        activeTabId: 't1',
        ...handlers(),
      },
    });
    const { list } = mockGeometry();
    await fireEvent.input(screen.getByLabelText('Поиск по вкладкам'), {
      target: { value: 't1' },
    });

    await rerender({
      tabs: [tab('t1'), tab('t2'), tab('t3'), tab('t4')],
      activeTabId: 't4',
      ...handlers(),
    });

    // Четвёртой строки в отфильтрованном списке нет — прокручивать не к чему.
    expect(list.scrollTop).toBe(0);
  });
});

describe('панель открытых книг: лимит открытых вкладок', () => {
  it('оставляет пункт дублирования доступным ниже лимита', async () => {
    render(OpenBooksPanel, {
      props: { ...handlers(), tabs: [tab('t1')], activeTabId: 't1', openTabsLimit: 5 },
    });

    await fireEvent.click(screen.getByLabelText('Оформление вкладки'));
    const duplicate = await screen.findByRole('menuitem', { name: 'Дублировать вкладку' });
    expect(duplicate.getAttribute('aria-disabled')).not.toBe('true');
    expect(duplicate.getAttribute('data-disabled')).toBeNull();
  });

  it('делает пункт дублирования недоступным при достижении лимита', async () => {
    render(OpenBooksPanel, {
      props: {
        ...handlers(),
        tabs: [tab('t1'), tab('t2')],
        activeTabId: 't1',
        openTabsLimit: 2,
      },
    });

    await fireEvent.click(screen.getAllByLabelText('Оформление вкладки')[0]);
    const duplicate = await screen.findByRole('menuitem', { name: 'Дублировать вкладку' });
    expect(duplicate.getAttribute('aria-disabled')).toBe('true');
    expect(duplicate.getAttribute('data-disabled')).not.toBeNull();
  });

  it('подсвечивает триггер меню при превышении лимита и снимает подсветку в пределе', async () => {
    const { rerender } = render(OpenBooksPanel, {
      props: {
        ...handlers(),
        tabs: [tab('t1'), tab('t2'), tab('t3')],
        activeTabId: 't1',
        openTabsLimit: 3,
      },
    });

    expect(screen.getAllByLabelText('Оформление вкладки')[0].className).not.toContain(
      'text-destructive',
    );

    await rerender({
      ...handlers(),
      tabs: [tab('t1'), tab('t2'), tab('t3')],
      activeTabId: 't1',
      openTabsLimit: 2,
    });

    const overTriggers = screen.getAllByLabelText('Оформление вкладки');
    expect(overTriggers[0].className).toContain('text-destructive');
    expect(overTriggers[0].getAttribute('title')).toBe('Превышен лимит открытых вкладок');

    await rerender({
      ...handlers(),
      tabs: [tab('t1'), tab('t2')],
      activeTabId: 't1',
      openTabsLimit: 2,
    });

    expect(screen.getAllByLabelText('Оформление вкладки')[0].className).not.toContain(
      'text-destructive',
    );
  });
});
