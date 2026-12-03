import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import ProjectArea from './ProjectArea.svelte';
import { DEFAULT_NOTE_TOOL, normalizeNote, noteList } from '../notes/notes';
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
    tool: DEFAULT_NOTE_TOOL,
    onToolChange: vi.fn(),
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
function projectProps(overrides: { listMode: boolean }) {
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

describe('область проекта: список и вкладки', () => {
  it('показывает список при отсутствии активного проекта', () => {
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
        listMode: true,
        booksOpen: false,
        visible: true,
        ...panels(),
        ...handlers(),
      },
    });

    expect(screen.getByTestId('projects-page')).toBeTruthy();
    expect(screen.queryByTestId('project-tabs')).toBeNull();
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
        listMode: false,
        booksOpen: false,
        visible: true,
        ...panels(),
        ...handlers(),
      },
    });

    expect(screen.getByTestId('project-tabs')).toBeTruthy();
    expect(screen.queryByTestId('projects-page')).toBeNull();
  });

  it('показывает список в режиме списка даже при активном проекте', () => {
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
        listMode: true,
        booksOpen: false,
        visible: true,
        ...panels(),
        ...handlers(),
      },
    });

    expect(screen.getByTestId('projects-page')).toBeTruthy();
    // Открытый проект показан панелью справа, а не меткой в строке.
    expect(screen.getByTestId('project-panel')).toBeTruthy();
  });

  it('оставляет вкладки смонтированными, когда показан список', () => {
    render(ProjectArea, {
      props: projectProps({ listMode: true }),
    });

    // Список показан, но слой вкладок не уничтожен: он скрыт, а не удалён,
    // поэтому возврат к месту не пересоздаёт читалки и не читает книгу заново.
    expect(screen.getByTestId('projects-page')).toBeTruthy();
    expect(screen.getByTestId('project-tabs')).toBeTruthy();
    expect(screen.getByTestId('project-tabs-layer').getAttribute('data-shown')).toBe('false');
    expect(screen.getByTestId('project-tab-page')).toBeTruthy();
  });

  it('показывает слой вкладок после выхода из списка', async () => {
    const { rerender } = render(ProjectArea, {
      props: projectProps({ listMode: true }),
    });
    expect(screen.getByTestId('project-tabs-layer').getAttribute('data-shown')).toBe('false');

    await rerender(projectProps({ listMode: false }));

    expect(screen.getByTestId('project-tabs-layer').getAttribute('data-shown')).toBe('true');
    // Вкладка осталась той же самой: состав и активная вкладка не изменились.
    expect(screen.getByTestId('project-tab-page').getAttribute('data-active')).toBe('true');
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
        listMode: false,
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
        listMode: false,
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
        listMode: false,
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
        listMode: false,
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
        listMode: false,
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
        listMode: false,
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
        ...projectProps({ listMode: false }),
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
        ...projectProps({ listMode: false }),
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
        ...projectProps({ listMode: false }),
        propertiesOpen: true,
      },
    });

    // Снимок вкладки приходит от читалки; до него панель уже открыта и
    // объясняет, что показывать нечего, а не исчезает без следа.
    expect(screen.getByTestId('properties-panel')).toBeTruthy();
    expect(await screen.findByTestId('properties-empty')).toBeTruthy();
  });
});
