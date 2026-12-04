import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import ProjectsPage from './ProjectsPage.svelte';
import type { ProjectAppearancePatch } from './project-registry';
import { NARROW_MAX_WIDTH, PHONE_MAX_WIDTH } from '../../shared/breakpoints';

vi.mock('../../shared/app-bridge', () => ({
  invokeCommand: vi.fn(async () => null),
  listenEvent: vi.fn(async () => () => {}),
  openDialog: vi.fn(async () => null),
}));

/** Обработчики экрана с заглушками по умолчанию. */
function handlers() {
  return {
    onCreate: vi.fn<(name: string) => void>(),
    onOpen: vi.fn<(id: string) => void>(),
    onRename: vi.fn<(id: string, name: string) => void>(),
    onRemove: vi.fn<(id: string) => void>(),
    onAppearance: vi.fn<(id: string, patch: ProjectAppearancePatch) => void>(),
  };
}

describe('экран списка проектов', () => {
  it('показывает проекты и сведения текущего в панели справа', () => {
    render(ProjectsPage, {
      props: {
        projects: [
          { id: 'ws-1', name: 'Первое' },
          { id: 'ws-2', name: 'Второе' },
        ],
        currentId: 'ws-2',
        ...handlers(),
      },
    });

    expect(screen.getAllByTestId('project-item')).toHaveLength(2);
    // Метки «Текущее» больше нет: открытый проект показан панелью справа.
    expect(screen.queryByTestId('project-current')).toBeNull();
    const panel = screen.getByTestId('project-panel');
    expect(panel.textContent).toContain('Второе');
    expect(screen.getByTestId('project-panel-open')).toBeTruthy();
  });

  it('выбор строки показывает сведения проекта, а не открывает его', async () => {
    const base = handlers();
    render(ProjectsPage, {
      props: {
        projects: [
          { id: 'ws-1', name: 'Первое' },
          { id: 'ws-2', name: 'Второе' },
        ],
        currentId: 'ws-2',
        ...base,
      },
    });

    const first = screen
      .getAllByTestId('project-item')
      .find((item) => item.textContent?.includes('Первое')) as HTMLElement;
    await fireEvent.click(first.querySelector('[data-testid="project-open"]') as HTMLElement);

    // Выбор только показывает сведения: вкладки открывает действие панели.
    expect(base.onOpen).not.toHaveBeenCalled();
    expect(screen.getByTestId('project-panel').textContent).toContain('Первое');

    await fireEvent.click(screen.getByTestId('project-panel-open'));
    expect(base.onOpen).toHaveBeenCalledWith('ws-1');
  });

  it('показывает дату создания проекта', () => {
    render(ProjectsPage, {
      props: {
        projects: [
          {
            id: 'ws-1',
            name: 'Первое',
            createdAtMillis: 1_700_000_000_000,
            openedAtMillis: 1_700_000_000_000,
          },
        ],
        currentId: null,
        ...handlers(),
      },
    });

    expect(screen.getByTestId('project-meta').textContent).toContain('2023');
  });

  it('показывает подсказку при пустом списке', () => {
    render(ProjectsPage, { props: { projects: [], currentId: null, ...handlers() } });

    expect(screen.getByTestId('projects-empty')).toBeTruthy();
  });

  it('фильтрует проекты по имени', async () => {
    render(ProjectsPage, {
      props: {
        projects: [
          { id: 'ws-1', name: 'Первое' },
          { id: 'ws-2', name: 'Второе' },
        ],
        currentId: null,
        ...handlers(),
      },
    });

    await fireEvent.input(screen.getByPlaceholderText('Поиск проекта'), {
      target: { value: 'втор' },
    });

    expect(screen.getAllByTestId('project-item')).toHaveLength(1);
    expect(screen.getByTestId('project-name').textContent).toContain('Второе');
  });

  it('показывает книги и вкладки рядом, в одном блоке', () => {
    render(ProjectsPage, {
      props: {
        projects: [
          {
            id: 'ws-1',
            name: 'Первое',
            // Одна книга открыта двумя вкладками: книг две, вкладок три.
            bookPaths: ['/lib/a.epub', '/lib/b.epub', '/lib/a.epub'],
          },
        ],
        currentId: null,
        ...handlers(),
      },
    });

    const meta = screen.getByTestId('project-meta').textContent ?? '';
    // Русское склонение: 2 книги, 3 вкладки (формы 2–4).
    expect(meta).toContain('2 книги');
    expect(meta).toContain('3 вкладки');
  });

  it('не падает, когда одна книга открыта в нескольких вкладках проекта', () => {
    // Превью обложек ключуется путём книги: повтор пути (одна книга в двух
    // вкладках) раньше давал дубликат ключа, падение рендера и вечный экран
    // загрузки. Повторы должны отбрасываться.
    render(ProjectsPage, {
      props: {
        projects: [
          {
            id: 'ws-1',
            name: 'Первое',
            bookCount: 2,
            bookPaths: ['/lib/a.epub', '/lib/a.epub'],
          },
        ],
        currentId: null,
        ...handlers(),
      },
    });

    expect(screen.getByTestId('project-item')).toBeTruthy();
    // Миниатюры вкладок: одна книга в двух вкладках — две миниатюры.
    expect(
      screen.getByTestId('project-covers').querySelectorAll('[data-testid="project-tab-preview"]'),
    ).toHaveLength(2);
  });

  it('показывает «ничего не найдено» при пустом результате поиска', async () => {
    render(ProjectsPage, {
      props: { projects: [{ id: 'ws-1', name: 'Первое' }], currentId: null, ...handlers() },
    });

    await fireEvent.input(screen.getByPlaceholderText('Поиск проекта'), {
      target: { value: 'нет такого' },
    });

    expect(screen.getByTestId('projects-not-found')).toBeTruthy();
  });

  it('создаёт проект из введённого имени', async () => {
    const base = handlers();
    render(ProjectsPage, { props: { projects: [], currentId: null, ...base } });

    // Поле открывается кнопкой создания, а кнопка меняет действие по вводу.
    await fireEvent.click(screen.getByRole('button', { name: 'Создать проект' }));
    const input = await screen.findByPlaceholderText('Новый проект');
    await fireEvent.input(input, { target: { value: 'Новое' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Создать проект' }));

    expect(base.onCreate).toHaveBeenCalledWith('Новое');
  });

  it('с пустым полем кнопка закрывает создание, а не создаёт проект', async () => {
    const base = handlers();
    render(ProjectsPage, { props: { projects: [], currentId: null, ...base } });

    await fireEvent.click(screen.getByRole('button', { name: 'Создать проект' }));
    await expect(await screen.findByPlaceholderText('Новый проект')).toBeTruthy();

    // Пустое поле: кнопка становится закрытием и убирает поле.
    await fireEvent.click(screen.getByLabelText('Отменить создание'));
    expect(base.onCreate).not.toHaveBeenCalled();
    expect(screen.queryByPlaceholderText('Новый проект')).toBeNull();
  });

  it('показывает кнопку создания в одном и том же месте при открытии поля', async () => {
    const base = handlers();
    render(ProjectsPage, { props: { projects: [], currentId: null, ...base } });

    // Кнопка не переезжает: меняется только её действие.
    const before = screen.getByRole('button', { name: 'Создать проект' });
    expect(before.className).toContain('inline-flex');
    await fireEvent.click(before);
    expect(await screen.findByPlaceholderText('Новый проект')).toBeTruthy();
    // На месте кнопки создания — та же иконочная кнопка закрытия.
    expect(screen.getByLabelText('Отменить создание')).toBeTruthy();
  });

  it('на узком окне показывает кнопку создания, а поле — по нажатию', async () => {
    // Поле во всю ширину оттесняло поиск, поэтому на телефоне и планшете
    // оно появляется только по нажатию кнопки.
    const matchMedia = vi.fn((query: string) => ({
      matches: query === NARROW_MAX_WIDTH,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    vi.stubGlobal('matchMedia', matchMedia);

    const base = handlers();
    render(ProjectsPage, { props: { projects: [], currentId: null, ...base } });

    // Поля нет: на его месте только кнопка создания.
    expect(screen.queryByPlaceholderText('Новый проект')).toBeNull();
    await fireEvent.click(screen.getByRole('button', { name: 'Создать проект' }));

    // Нажатие открывает поле, ввод и подтверждение создают проект.
    const input = await screen.findByPlaceholderText('Новый проект');
    await fireEvent.input(input, { target: { value: 'С телефона' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Создать проект' }));
    expect(base.onCreate).toHaveBeenCalledWith('С телефона');

    vi.unstubAllGlobals();
  });

  it('открывает проект кнопкой панели', async () => {
    const base = handlers();
    render(ProjectsPage, {
      props: { projects: [{ id: 'ws-1', name: 'Первое' }], currentId: null, ...base },
    });

    await fireEvent.click(screen.getByTestId('project-open'));
    await fireEvent.click(screen.getByTestId('project-panel-open'));

    expect(base.onOpen).toHaveBeenCalledWith('ws-1');
  });

  it('переименовывает проект через меню действий', async () => {
    const base = handlers();
    render(ProjectsPage, {
      props: { projects: [{ id: 'ws-1', name: 'Старое' }], currentId: null, ...base },
    });

    await fireEvent.pointerDown(screen.getByLabelText(/Действия с проектом/), {
      button: 0,
    });
    await fireEvent.click(await screen.findByRole('menuitem', { name: 'Редактировать название' }));
    const input = (await screen.findByRole('textbox', {
      name: 'Название проекта',
    })) as HTMLInputElement;
    await fireEvent.input(input, { target: { value: 'Новое' } });
    await fireEvent.click(screen.getByLabelText('Сохранить'));

    expect(base.onRename).toHaveBeenCalledWith('ws-1', 'Новое');
  });

  it('удаляет проект через меню действий', async () => {
    const base = handlers();
    render(ProjectsPage, {
      props: { projects: [{ id: 'ws-1', name: 'Первое' }], currentId: null, ...base },
    });

    await fireEvent.pointerDown(screen.getByLabelText(/Действия с проектом/), {
      button: 0,
    });
    await fireEvent.click(screen.getByRole('menuitem', { name: 'Удалить' }));

    expect(base.onRemove).toHaveBeenCalledWith('ws-1');
  });
  it('даёт меню проекта то же оформление, что и библиотеке', async () => {
    const base = handlers();
    render(ProjectsPage, {
      props: {
        projects: [
          {
            id: 'ws-1',
            name: 'Первое',
            description: 'Сравнение глав',
            icon: 'star',
            color: 'blue',
          },
        ],
        currentId: null,
        ...base,
      },
    });

    // Иконка стоит в строке названия, цвет — на кнопке меню.
    const item = screen.getByTestId('project-item');
    expect(item.querySelector('svg')).not.toBeNull();
    const menu = item.querySelector('[aria-label="Действия с проектом"]');
    expect(menu?.getAttribute('style') ?? '').toContain('background-color: var(--accent-fill-blue');

    // Смена цвета из меню уходит в оформление проекта, а не в переименование.
    await fireEvent.pointerDown(menu as HTMLElement, { button: 0 });
    await fireEvent.click(await screen.findByTestId('menu-color-red'));
    expect(base.onAppearance).toHaveBeenCalledWith('ws-1', { color: 'red' });
  });

  it('показывает описание проекта в панели и снимает его сбросом', async () => {
    const base = handlers();
    render(ProjectsPage, {
      props: {
        projects: [{ id: 'ws-1', name: 'Первое', description: 'Сравнение глав' }],
        currentId: 'ws-1',
        ...base,
      },
    });

    expect(screen.getByTestId('project-panel-description').textContent).toContain('Сравнение глав');

    const panel = screen.getByTestId('project-panel');
    await fireEvent.pointerDown(within(panel).getByLabelText('Действия с проектом'), {
      button: 0,
    });
    await fireEvent.click(await screen.findByRole('menuitem', { name: 'Сбросить оформление' }));
    expect(base.onAppearance).toHaveBeenCalledWith('ws-1', {
      description: undefined,
      icon: undefined,
      color: undefined,
    });
  });
});

describe('полоса управления проектов', () => {
  it('ставит создание слева от поиска, порядок и режим — справа', () => {
    render(ProjectsPage, {
      props: {
        projects: [{ id: 'ws-1', name: 'Первое' }],
        currentId: null,
        ...handlers(),
      },
    });

    const controls = screen.getByTestId('projects-controls');
    // Создание — первая кнопка полосы, левее поля поиска.
    const create = screen.getByRole('button', { name: 'Создать проект' });
    const search = controls.querySelector('[data-search-field]') as HTMLElement;
    const sort = screen.getByTestId('projects-sort');
    const view = screen.getByRole('group', { name: 'Режим показа' });
    expect(controls.firstElementChild?.contains(create)).toBe(true);
    expect(search).toBeTruthy();
    expect(sort).toBeTruthy();
    expect(view).toBeTruthy();
    // Порядок и режим стоят после поиска.
    expect(
      controls.compareDocumentPosition(search) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    // Кнопка создания — только с иконкой: подписи внутри нет, название
    // остаётся в aria-label и подсказке.
    expect(create.textContent?.trim()).toBe('');
    expect(create.querySelector('svg')).not.toBeNull();
    expect(create.getAttribute('aria-label')).toBe('Создать проект');
    // Кнопка не акцентная: создание проекта не должно бросаться в глаза.
    expect(create.className).toContain('bg-[var(--control-surface)]');
    expect(create.className).not.toContain('bg-primary');
  });

  it('кнопка создания не переезжает при появлении поля имени', async () => {
    render(ProjectsPage, {
      props: {
        projects: [{ id: 'ws-1', name: 'Первое' }],
        currentId: null,
        ...handlers(),
      },
    });

    const create = screen.getByRole('button', { name: 'Создать проект' });
    await fireEvent.click(create);

    // На месте кнопки — та же иконочная кнопка закрытия.
    expect(screen.getByLabelText('Отменить создание')).toBeTruthy();
    expect(screen.getByPlaceholderText('Новый проект')).toBeTruthy();
  });
});

describe('режимы показа проектов', () => {
  it('по умолчанию показывает плитку, а список — по переключателю', async () => {
    localStorage.clear();
    render(ProjectsPage, {
      props: {
        projects: [
          { id: 'ws-1', name: 'Первое' },
          { id: 'ws-2', name: 'Второе' },
        ],
        currentId: null,
        ...handlers(),
      },
    });

    // По умолчанию — плитка.
    expect(screen.getByTestId('projects-grid')).toBeTruthy();

    await fireEvent.click(screen.getByRole('button', { name: 'Список' }));

    // Список — те же проекты, но строками общего списка.
    expect(screen.queryByTestId('projects-grid')).toBeNull();
    expect(screen.getAllByTestId('project-item')).toHaveLength(2);
    expect(screen.getAllByTestId('project-open')).toHaveLength(2);
    expect(screen.getAllByTestId('project-name')).toHaveLength(2);
  });

  it('в списочном режиме показывает дату, книги и вкладки строкой', async () => {
    localStorage.clear();
    render(ProjectsPage, {
      props: {
        projects: [
          {
            id: 'ws-1',
            name: 'Первое',
            createdAtMillis: 1_700_000_000_000,
            openedAtMillis: 1_700_000_000_000,
            bookPaths: ['/lib/a.epub', '/lib/a.epub'],
          },
        ],
        currentId: null,
        ...handlers(),
      },
    });
    await fireEvent.click(screen.getByRole('button', { name: 'Список' }));

    const meta = screen.getByTestId('project-meta');
    expect(meta.textContent).toContain('2023');
    expect(screen.getByTestId('project-book-count').textContent).toContain('1 книга');
    expect(screen.getByTestId('project-tab-count').textContent).toContain('2 вкладки');
  });
});

describe('порядок проектов', () => {
  it('по умолчанию ставит свежие сверху, а по алфавиту — по имени', async () => {
    localStorage.clear();
    render(ProjectsPage, {
      props: {
        projects: [
          { id: 'ws-1', name: 'Бета', createdAtMillis: 1_000, openedAtMillis: 1_000 },
          { id: 'ws-2', name: 'Альфа', createdAtMillis: 3_000, openedAtMillis: 3_000 },
        ],
        currentId: null,
        ...handlers(),
      },
    });

    const names = () =>
      screen.getAllByTestId('project-name').map((element) => element.textContent?.trim() ?? '');
    // Свежее созданный проект — первым.
    expect(names()).toEqual(['Альфа', 'Бета']);

    await fireEvent.pointerDown(screen.getByRole('combobox', { name: 'Порядок проектов' }), {
      button: 0,
    });
    await fireEvent.pointerUp(screen.getByRole('option', { name: 'По алфавиту' }));

    await waitFor(() => expect(names()).toEqual(['Альфа', 'Бета']));
  });

  it('переключает сторону порядка кнопкой рядом с полем', async () => {
    localStorage.clear();
    render(ProjectsPage, {
      props: {
        projects: [
          { id: 'ws-1', name: 'Альфа', createdAtMillis: 1_000, openedAtMillis: 1_000 },
          { id: 'ws-2', name: 'Бета', createdAtMillis: 3_000, openedAtMillis: 3_000 },
        ],
        currentId: null,
        ...handlers(),
      },
    });

    const names = () =>
      screen.getAllByTestId('project-name').map((element) => element.textContent?.trim() ?? '');
    expect(names()).toEqual(['Бета', 'Альфа']);

    await fireEvent.click(screen.getByTestId('projects-sort-direction'));

    await waitFor(() => expect(names()).toEqual(['Альфа', 'Бета']));
  });
});

describe('полоса управления на узком окне', () => {
  /** Подмена медиазапросов: узкое окно и смартфон. */
  function mockWidths(narrow: boolean, phone: boolean) {
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => {
      const matches =
        query === NARROW_MAX_WIDTH ? narrow : query === PHONE_MAX_WIDTH ? phone : false;
      return {
        matches,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      } as unknown as MediaQueryList;
    });
  }

  it('на маленьком планшете переключатель вида остаётся', () => {
    // Дефект: вид скрывался вместе с «узким окном» до 1024px, и на планшете
    // переключить плитку и список было нельзя.
    mockWidths(true, false);
    render(ProjectsPage, {
      props: {
        projects: [{ id: 'ws-1', name: 'Первое' }],
        currentId: null,
        ...handlers(),
      },
    });

    expect(screen.getByRole('group', { name: 'Режим показа' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Список' })).toBeTruthy();
  });

  it('на смартфоне переключатель вида скрыт: виды одинаковы', () => {
    mockWidths(true, true);
    render(ProjectsPage, {
      props: {
        projects: [{ id: 'ws-1', name: 'Первое' }],
        currentId: null,
        ...handlers(),
      },
    });

    expect(screen.queryByRole('group', { name: 'Режим показа' })).toBeNull();
  });

  it('правая группа занимает строку целиком и прижата к правому краю', () => {
    mockWidths(true, true);
    render(ProjectsPage, {
      props: {
        projects: [{ id: 'ws-1', name: 'Первое' }],
        currentId: null,
        ...handlers(),
      },
    });

    // На узком окне группа занимает всю ширину полосы, но содержимое прижато
    // вправо: переключатель вида не уезжает влево и не обрезается.
    const group = screen.getByTestId('project-composer');
    expect(group.className).toContain('w-full');
    expect(group.className).toContain('justify-end');
    expect(group.className).toContain('tablet:ml-auto');
  });
});
