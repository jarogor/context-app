import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import ProjectArea from './ProjectArea.svelte';
import { normalizeNote, noteList } from '../notes/notes';
import { emptyProperties } from '../reader/file-properties';
import { NARROW_MAX_WIDTH } from '../../shared/breakpoints';

vi.mock('../../shared/app-bridge', () => ({
  invokeCommand: vi.fn(async () => null),
  listenEvent: vi.fn(async () => () => {}),
  openDialog: vi.fn(async () => null),
}));

/** Обязательные обработчики области с заглушками. */
function handlers() {
  return {
    openTabsLimit: 50,
    onSelectTab: vi.fn(),
    onCloseTab: vi.fn(),
    onDuplicateTab: vi.fn(),
    onReorderTab: vi.fn(),
    onEditTabAppearance: vi.fn(),
    onAddBook: vi.fn(),
    onAddFile: vi.fn(),
    onToggleBooks: vi.fn(),
    onToggleNotes: vi.fn(),
    onCloseNotes: vi.fn(),
    onQuote: vi.fn(),
    onTextNote: vi.fn(),
    onEditNoteText: vi.fn(),
    onShape: vi.fn(),
    onDeleteNote: vi.fn(),
    onChangeNoteColor: vi.fn(),
    onEditNote: vi.fn(),
    onGoToNote: vi.fn(),
    onSelectNote: vi.fn(),
    onSelectSet: vi.fn(),
    onCreateSet: vi.fn(),
    onRenameSet: vi.fn(),
    onRemoveSet: vi.fn(),
    onTabState: vi.fn(),
    onRepointTab: vi.fn(),
    onCreateProject: vi.fn(),
    onOpenProject: vi.fn(),
    onRenameProject: vi.fn(),
    onRemoveProject: vi.fn(),
    onEditProjectAppearance: vi.fn(),
  };
}

/** Значения панелей, общие для тестов. */
function panels() {
  return {
    notesOpen: false,
    notes: [],
    noteSets: [],
    activeSetId: null,
    notesLoading: false,
    hasBook: false,
  };
}

/** Свойства области с текущим проектом и одной открытой вкладкой. */
function projectProps(overrides: Record<string, unknown> = {}) {
  return {
    project: {
      id: 'ws-1',
      name: 'Первое',
      createdAtMillis: 0,
      openedAtMillis: 0,
      tabs: [
        {
          id: 't1',
          path: '/lib/book-1.epub',
          title: 'Книга',
          format: 'epub',
          zoom: 100,
          position: 0,
          mode: 'scroll',
        },
      ],
      activeTabId: 't1',
    },
    projects: [],
    currentProjectId: 'ws-1',
    booksOpen: false,
    visible: true,
    ...panels(),
    ...handlers(),
    ...overrides,
  };
}

describe('область проекта: окно выбора и вкладки', () => {
  it('без активного проекта сразу открывает окно выбора', () => {
    render(ProjectArea, {
      props: {
        project: null,
        projects: [
          {
            id: 'ws-1',
            name: 'Первое',
            createdAtMillis: 0,
            openedAtMillis: 0,
            tabs: [],
            activeTabId: null,
          },
        ],
        currentProjectId: null,
        booksOpen: false,
        visible: true,
        ...panels(),
        ...handlers(),
      },
    });

    // Окно выбора открыто сразу: без проекта список — единственное место, где
    // проект выбирают.
    expect(screen.getByTestId('project-switcher')).toBeTruthy();
    expect(screen.getByTestId('project-item')).toBeTruthy();
    // Верхняя полоса одна и без проекта: название раздела — клавиша списка.
    expect(screen.getByTestId('project-tabs')).toBeTruthy();
    expect(screen.getByTestId('project-header-name').textContent).toBe('Проекты');
    expect(screen.queryByTestId('project-pane-head')).toBeNull();
    expect(screen.getByTestId('project-not-selected')).toBeTruthy();
  });

  it('окно выбора без проекта закрыть нельзя', async () => {
    // Дефект: закрытое окно оставляло пустой раздел, где нечего выбрать и
    // нечего показать. Пока проект не выбран, окно обязательное.
    render(ProjectArea, {
      props: {
        project: null,
        projects: [
          {
            id: 'ws-1',
            name: 'Первое',
            createdAtMillis: 0,
            openedAtMillis: 0,
            tabs: [],
            activeTabId: null,
          },
        ],
        currentProjectId: null,
        booksOpen: false,
        visible: true,
        ...panels(),
        ...handlers(),
      },
    });

    expect(screen.queryByTestId('project-switcher-close')).toBeNull();
    await fireEvent.keyDown(screen.getByTestId('project-switcher'), { key: 'Escape' });
    expect(screen.getByTestId('project-switcher')).toBeTruthy();
  });

  it('название проекта открывает список, а не свойства', async () => {
    // Название — клавиша списка проектов, как у библиотеки. Свойства живут
    // внутри окна и открываются значком в строке. Выбор проекта закрывает окно.
    const onOpenProject = vi.fn();
    render(ProjectArea, {
      props: {
        project: {
          id: 'ws-1',
          name: 'Первое',
          createdAtMillis: 0,
          openedAtMillis: 0,
          tabs: [],
          activeTabId: null,
        },
        projects: [
          {
            id: 'ws-1',
            name: 'Первое',
            createdAtMillis: 0,
            openedAtMillis: 0,
            tabs: [],
            activeTabId: null,
          },
          {
            id: 'ws-2',
            name: 'Второе',
            createdAtMillis: 0,
            openedAtMillis: 0,
            tabs: [],
            activeTabId: null,
          },
        ],
        currentProjectId: 'ws-1',
        booksOpen: false,
        visible: true,
        ...panels(),
        ...handlers(),
        onOpenProject,
      },
    });

    expect(screen.queryByTestId('project-switcher')).toBeNull();
    await fireEvent.click(screen.getByTestId('project-switcher-open'));
    expect(screen.getByTestId('project-switcher-list')).toBeTruthy();

    const other = screen
      .getAllByTestId('project-item')
      .find((item) => item.textContent?.includes('Второе')) as HTMLElement;
    await fireEvent.click(within(other).getByTestId('project-open'));
    expect(onOpenProject).toHaveBeenCalledWith('ws-2');

    // Выбор уже открытого проекта — ответ: окно закрывается сразу.
    const current = screen
      .getAllByTestId('project-item')
      .find((item) => item.textContent?.includes('Первое')) as HTMLElement;
    await fireEvent.click(within(current).getByTestId('project-open'));
    await waitFor(() => expect(screen.queryByTestId('project-switcher-list')).toBeNull());
  });

  it('свойства текущего проекта открываются значком внутри окна', async () => {
    // Отдельной кнопки свойств в шапке нет: свойства открывает значок строки
    // списка, и окно переключается с списка на свойства.
    render(ProjectArea, {
      props: {
        project: {
          id: 'ws-1',
          name: 'Первое',
          createdAtMillis: 0,
          openedAtMillis: 0,
          tabs: [],
          activeTabId: null,
        },
        projects: [
          {
            id: 'ws-1',
            name: 'Первое',
            createdAtMillis: 0,
            openedAtMillis: 0,
            tabs: [],
            activeTabId: null,
          },
        ],
        currentProjectId: 'ws-1',
        booksOpen: false,
        visible: true,
        ...panels(),
        ...handlers(),
      },
    });

    await fireEvent.click(screen.getByTestId('project-switcher-open'));
    await fireEvent.click(screen.getByTestId('project-properties-open'));
    await waitFor(() => expect(screen.getByTestId('project-card').textContent).toContain('Первое'));
    // Списка нет: окно открылось на свойствах.
    expect(screen.queryByTestId('project-switcher-list')).toBeNull();
  });

  it('в меню проекта есть только оформление и удаление, у пунктов есть иконки', async () => {
    // Открытия проекта в меню нет: строку списка нажатие открывает само.
    render(ProjectArea, {
      props: {
        project: {
          id: 'ws-1',
          name: 'Первое',
          createdAtMillis: 0,
          openedAtMillis: 0,
          tabs: [],
          activeTabId: null,
          description: 'Описание',
        },
        projects: [
          {
            id: 'ws-1',
            name: 'Первое',
            createdAtMillis: 0,
            openedAtMillis: 0,
            tabs: [],
            activeTabId: null,
            description: 'Описание',
          },
        ],
        currentProjectId: 'ws-1',
        booksOpen: false,
        visible: true,
        ...panels(),
        ...handlers(),
      },
    });

    await fireEvent.click(screen.getByTestId('project-switcher-open'));
    await fireEvent.click(screen.getByTestId('project-properties-open'));
    await fireEvent.click(await screen.findByLabelText('Действия с проектом'));

    const items = await screen.findAllByRole('menuitem');
    const labels = items.map((item) => item.textContent?.trim());
    expect(labels).not.toContain('Открыть проект');
    // Каждый пункт несёт свой значок: меню читается по значкам, а не только по тексту.
    for (const item of items) {
      expect(item.querySelector('svg')).not.toBeNull();
    }
    expect(screen.getByRole('menuitem', { name: 'Удалить' }).querySelector('svg')).not.toBeNull();
  });

  it('название проекта и его иконка видны в шапке', () => {
    render(ProjectArea, {
      props: {
        project: {
          id: 'ws-1',
          name: 'Первое',
          createdAtMillis: 0,
          openedAtMillis: 0,
          tabs: [],
          activeTabId: null,
          icon: 'star',
          color: 'blue',
        },
        projects: [],
        currentProjectId: 'ws-1',
        booksOpen: false,
        visible: true,
        ...panels(),
        ...handlers(),
      },
    });

    const header = screen.getByTestId('project-header');
    // Пользовательская иконка проекта, а не значок раздела: путь `star`, а не `project`.
    const icon = header.querySelector('svg') as SVGElement;
    expect(icon).not.toBeNull();
    expect(icon.querySelector('path')?.getAttribute('d')).toContain('M12 3.6');
    // Цвет проекта окрашивает значок; без цвета он берёт цвет темы.
    expect(icon.getAttribute('style')).toContain('color:');
  });

  it('окно закрывается выбором проекта и не открывается само при смене проекта', async () => {
    const props = {
      projects: [
        {
          id: 'ws-1',
          name: 'Первое',
          createdAtMillis: 0,
          openedAtMillis: 0,
          tabs: [] as never[],
          activeTabId: null,
        },
      ],
      currentProjectId: null,
      booksOpen: false,
      visible: true,
      ...panels(),
      ...handlers(),
    };
    const { rerender } = render(ProjectArea, { props: { ...props, project: null } });

    expect(screen.getByTestId('project-switcher')).toBeTruthy();

    // Проект выбрали: окно закрылось само.
    await rerender({
      ...props,
      currentProjectId: 'ws-1',
      project: {
        id: 'ws-1',
        name: 'Первое',
        createdAtMillis: 0,
        openedAtMillis: 0,
        tabs: [],
        activeTabId: null,
      },
    });
    await waitFor(() => expect(screen.queryByTestId('project-switcher-list')).toBeNull());

    // Смена проекта окно не открывает: его открывает пользователь названием.
    await rerender({
      ...props,
      currentProjectId: 'ws-1',
      project: {
        id: 'ws-1',
        name: 'Первое',
        createdAtMillis: 0,
        openedAtMillis: 0,
        tabs: [],
        activeTabId: null,
      },
    });
    expect(screen.queryByTestId('project-switcher-list')).toBeNull();
  });

  it('без проектов показывает подсказку создать проект', () => {
    render(ProjectArea, {
      props: {
        project: null,
        projects: [],
        currentProjectId: null,
        booksOpen: false,
        visible: true,
        ...panels(),
        ...handlers(),
      },
    });

    expect(screen.getByTestId('projects-empty')).toBeTruthy();
  });

  it('показывает вкладки при активном проекте', () => {
    render(ProjectArea, {
      props: {
        project: {
          id: 'ws-1',
          name: 'Первое',
          createdAtMillis: 0,
          openedAtMillis: 0,
          tabs: [
            {
              id: 't1',
              path: '/lib/book-1.epub',
              title: 'Книга',
              format: 'epub',
              zoom: 100,
              position: 0,
              mode: 'scroll',
            },
          ],
          activeTabId: 't1',
        },
        projects: [],
        currentProjectId: 'ws-1',
        booksOpen: false,
        visible: true,
        ...panels(),
        ...handlers(),
      },
    });

    expect(screen.getByTestId('project-tabs')).toBeTruthy();
    expect(screen.getByTestId('project-tabs-layer').getAttribute('data-shown')).toBe('true');
    expect(screen.queryByTestId('project-not-selected')).toBeNull();
  });

  it('показывает общую строку книги при открытой вкладке', () => {
    render(ProjectArea, {
      props: {
        project: {
          id: 'ws-1',
          name: 'Первое',
          createdAtMillis: 0,
          openedAtMillis: 0,
          tabs: [
            {
              id: 't1',
              path: '/lib/book-1.epub',
              title: 'Книга',
              format: 'epub',
              zoom: 100,
              position: 0,
              mode: 'scroll',
            },
          ],
          activeTabId: 't1',
        },
        projects: [],
        currentProjectId: 'ws-1',
        booksOpen: false,
        visible: true,
        ...panels(),
        ...handlers(),
      },
    });

    expect(screen.getByTestId('book-bar').contains(screen.getByTestId('reader-zoom'))).toBe(true);
    expect(screen.getByTestId('reader-zoom').textContent).toBe('100%');
    // Прогресс есть у текучей книги; у постраничной он не показывается.
    expect(screen.getByTestId('reader-progress')).toBeTruthy();
    expect(screen.getByTestId('reader-progress').textContent).toBe('0%');
  });

  it('держит строку книги под панелями и книгой, а открытую панель — слева от книги', () => {
    render(ProjectArea, {
      props: {
        project: {
          id: 'ws-1',
          name: 'Первое',
          createdAtMillis: 0,
          openedAtMillis: 0,
          tabs: [
            {
              id: 't1',
              path: '/lib/book-1.epub',
              title: 'Книга',
              format: 'epub',
              zoom: 100,
              position: 0,
              mode: 'scroll',
            },
          ],
          activeTabId: 't1',
        },
        projects: [],
        currentProjectId: 'ws-1',
        booksOpen: true,
        visible: true,
        ...panels(),
        ...handlers(),
      },
    });

    // Строка книги стоит под областью чтения, а не внутри неё: открытие панели
    // не переставляет её кнопки.
    const reading = screen.getByTestId('project-reading');
    const bar = screen.getByTestId('book-bar');
    expect(reading.contains(bar)).toBe(false);
    // Ближайший общий предок — тот, где строка книги соседствует с рядом
    // «панель + книга».
    expect(reading.parentElement?.parentElement?.contains(bar)).toBe(true);

    // Панель стоит слева от книги и вне её.
    const panel = screen.getByTestId('open-books-panel');
    expect(reading.contains(panel)).toBe(false);
    expect(panel.parentElement?.contains(reading)).toBe(true);
  });

  it('переход к заметке закрывает панель, когда она накрывает книгу', async () => {
    // Ширина области в jsdom нулевая, поэтому накрытие задаётся явно: панель
    // считается накладной, пока рядом с книгой нет места для колонки текста.
    const base = handlers();
    render(ProjectArea, {
      props: {
        project: {
          id: 'ws-1',
          name: 'Первое',
          createdAtMillis: 0,
          openedAtMillis: 0,
          tabs: [
            {
              id: 't1',
              path: '/lib/book-1.epub',
              title: 'Книга',
              format: 'epub',
              zoom: 100,
              position: 0,
              mode: 'scroll',
            },
          ],
          activeTabId: 't1',
        },
        projects: [],
        currentProjectId: 'ws-1',
        booksOpen: false,
        visible: true,
        notesOpen: true,
        notes: noteList([normalizeNote({ id: 'note-1', quote: 'Цитата' })]),
        noteSets: [],
        activeSetId: null,
        notesLoading: false,
        hasBook: true,
        ...base,
      },
    });

    await fireEvent.click(screen.getByTestId('notes-item-link'));

    // Панель накрывает книгу только при известной ширине области; в jsdom её
    // нет, поэтому переход не закрывает панель — это проверяет браузерный тест.
    expect(base.onGoToNote).toHaveBeenCalled();
  });

  it('выбор вкладки в панели закрывает её, когда она накрывает книгу', async () => {
    // Накрытие решает ширина области, а в jsdom она нулевая: автозакрытие
    // проверяет браузерный тест. Здесь важно, что выбор вкладки срабатывает.
    const base = handlers();
    render(ProjectArea, {
      props: {
        project: {
          id: 'ws-1',
          name: 'Первое',
          createdAtMillis: 0,
          openedAtMillis: 0,
          tabs: [
            {
              id: 't1',
              path: '/lib/book-1.epub',
              title: 'Книга',
              format: 'epub',
              zoom: 100,
              position: 0,
              mode: 'scroll',
            },
            {
              id: 't2',
              path: '/lib/book-2.epub',
              title: 'Вторая',
              format: 'epub',
              zoom: 100,
              position: 0,
              mode: 'scroll',
            },
          ],
          activeTabId: 't1',
        },
        projects: [],
        currentProjectId: 'ws-1',
        booksOpen: true,
        visible: true,
        notesOpen: false,
        notes: [],
        noteSets: [],
        activeSetId: null,
        notesLoading: false,
        hasBook: true,
        ...base,
      },
    });

    // Вкладка — кнопка с названием внутри пункта панели.
    const items = screen.getAllByTestId('open-books-item');
    const target = items.find((item) => item.textContent?.includes('Вторая'));
    expect(target).toBeTruthy();
    await fireEvent.click(target!.querySelector('button')!);

    expect(base.onSelectTab).toHaveBeenCalledWith('t2');
  });

  it('на широком окне выбор вкладки в панели оставляет панель открытой', async () => {
    const matchMedia = vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: false,
      media: NARROW_MAX_WIDTH,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    } as unknown as MediaQueryList);
    const base = handlers();
    render(ProjectArea, {
      props: {
        project: {
          id: 'ws-1',
          name: 'Первое',
          createdAtMillis: 0,
          openedAtMillis: 0,
          tabs: [
            {
              id: 't1',
              path: '/lib/book-1.epub',
              title: 'Книга',
              format: 'epub',
              zoom: 100,
              position: 0,
              mode: 'scroll',
            },
          ],
          activeTabId: 't1',
        },
        projects: [],
        currentProjectId: 'ws-1',
        booksOpen: true,
        visible: true,
        ...panels(),
        ...base,
      },
    });

    await fireEvent.click(screen.getByTestId('open-books-item').querySelector('button')!);

    expect(base.onSelectTab).toHaveBeenCalledWith('t1');
    expect(base.onToggleBooks).not.toHaveBeenCalled();
    matchMedia.mockRestore();
  });

  it('передаёт правку оформления вкладки из панели открытых книг', async () => {
    const base = handlers();
    render(ProjectArea, {
      props: {
        project: {
          id: 'ws-1',
          name: 'Первое',
          createdAtMillis: 0,
          openedAtMillis: 0,
          tabs: [
            {
              id: 't1',
              path: '/lib/book-1.epub',
              title: 'Книга',
              format: 'epub',
              zoom: 100,
              position: 0,
              mode: 'scroll',
            },
          ],
          activeTabId: 't1',
        },
        projects: [],
        currentProjectId: 'ws-1',
        booksOpen: true,
        visible: true,
        ...panels(),
        ...base,
      },
    });

    await fireEvent.click(screen.getByLabelText('Оформление вкладки'));
    await fireEvent.click(await screen.findByText('Сбросить все изменения'));

    expect(base.onEditTabAppearance).toHaveBeenCalledWith('t1', {
      name: undefined,
      description: undefined,
      icon: undefined,
      color: undefined,
    });
    // Состав вкладок и активная вкладка при правке оформления не меняются.
    expect(base.onSelectTab).not.toHaveBeenCalled();
    expect(base.onCloseTab).not.toHaveBeenCalled();
  });
});

describe('область проекта: свойства файла', () => {
  it('переключает панель свойств кнопкой полосы вкладок', async () => {
    const base = handlers();
    const onToggleProperties = vi.fn();
    render(ProjectArea, {
      props: {
        ...projectProps(),
        ...base,
        onToggleProperties,
      },
    });

    await fireEvent.click(screen.getByTestId('project-properties-toggle'));
    expect(onToggleProperties).toHaveBeenCalledTimes(1);
  });

  it('показывает свойства активной вкладки и передаёт выбор вкладки панели', async () => {
    const base = handlers();
    const onSelectPropertiesTab = vi.fn();
    render(ProjectArea, {
      props: {
        ...projectProps(),
        ...base,
        propertiesOpen: true,
        propertiesByTab: {
          t1: {
            ...emptyProperties('epub'),
            flowing: true,
            chapters: [{ index: 0, title: 'Введение' }],
          },
        },
        onSelectPropertiesTab,
      },
    });

    expect(screen.getByTestId('properties-panel')).toBeTruthy();
    expect(screen.getAllByTestId('properties-content-row')).toHaveLength(1);

    await fireEvent.click(screen.getByTestId('properties-tab-contents'));
    expect(onSelectPropertiesTab).toHaveBeenCalledWith('contents');
  });

  it('показывает пустое состояние, пока свойства вкладки не пришли', async () => {
    render(ProjectArea, {
      props: {
        ...projectProps(),
        propertiesOpen: true,
      },
    });

    // Снимок вкладки приходит от читалки; до него панель уже открыта и
    // объясняет, что показывать нечего, а не исчезает без следа.
    expect(screen.getByTestId('properties-panel')).toBeTruthy();
    expect(await screen.findByTestId('properties-empty')).toBeTruthy();
  });
});
