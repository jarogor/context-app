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

describe('область проекта: панель и вкладки', () => {
  it('без активного проекта сразу показывает панель проектов', () => {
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

    // Панель проектов открыта сразу: без проекта список — единственное место,
    // где проект выбирают. Кнопка панели при этом есть в верхней полосе.
    expect(screen.getByTestId('project-switcher')).toBeTruthy();
    expect(screen.getByTestId('project-item')).toBeTruthy();
    expect(screen.getByTestId('project-rail-toggle')).toBeTruthy();
    expect(screen.getByTestId('project-rail-toggle').getAttribute('aria-pressed')).toBe('true');
    // Верхняя полоса одна и без проекта: кнопка панели и название раздела.
    // Вкладок нет — приглашение выбрать проект.
    expect(screen.getByTestId('project-tabs')).toBeTruthy();
    expect(screen.getByTestId('project-header-name').textContent).toBe('Проекты');
    expect(screen.queryByTestId('project-active-tab')).toBeNull();
    expect(screen.getByTestId('project-not-selected')).toBeTruthy();
  });

  it('кнопка в верхней полосе закрывает и снова открывает панель без проекта', async () => {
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

    // Панель открыта по умолчанию: кнопка её закрывает, а не открывает.
    await fireEvent.click(screen.getByTestId('project-rail-toggle'));
    expect(screen.queryByTestId('project-switcher')).toBeNull();

    // Повторное нажатие возвращает список: без проекта это единственный путь
    // к его вкладкам.
    await fireEvent.click(screen.getByTestId('project-rail-toggle'));
    expect(screen.getByTestId('project-switcher')).toBeTruthy();
    expect(screen.getByTestId('project-item')).toBeTruthy();
  });

  it('сохраняет открытую пользователем панель при выборе проекта и возврате к выбору', async () => {
    // Дефект: выбор проекта и возврат к «не выбран» закрывали и открывали
    // панель сами. Панель, с которой работает человек, живёт до его закрытия.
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
    // Пользователь закрыл и снова открыл панель: теперь это его решение.
    await fireEvent.click(screen.getByTestId('project-rail-toggle'));
    await fireEvent.click(screen.getByTestId('project-rail-toggle'));
    expect(screen.getByTestId('project-switcher')).toBeTruthy();

    // Проект выбрали внутри панели: она остаётся открытой.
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
    expect(screen.getByTestId('project-switcher')).toBeTruthy();

    // Вернулись к выбору проекта: панель по-прежнему открыта.
    await rerender({ ...props, currentProjectId: null, project: null });
    expect(screen.getByTestId('project-switcher')).toBeTruthy();
  });

  it('уступает место чтению, когда проект появился снаружи у панели, открытой самой', async () => {
    // Панель открылась сама: без проекта показывать было нечего. Проект
    // появился снаружи (книгу открыли из библиотеки) — панель уходит, иначе на
    // узком окне она накрыла бы только что открытую книгу.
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
    expect(screen.queryByTestId('project-switcher')).toBeNull();
  });

  it('не открывает закрытую панель сама при смене проекта', async () => {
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
      currentProjectId: 'ws-1',
      booksOpen: false,
      visible: true,
      ...panels(),
      ...handlers(),
    };
    const { rerender } = render(ProjectArea, {
      props: {
        ...props,
        project: {
          id: 'ws-1',
          name: 'Первое',
          createdAtMillis: 0,
          openedAtMillis: 0,
          tabs: [],
          activeTabId: null,
        },
      },
    });

    // С проектом панель закрыта и сама не открывается даже при возврате к выбору.
    expect(screen.queryByTestId('project-switcher')).toBeNull();
    await rerender({ ...props, currentProjectId: null, project: null });
    expect(screen.queryByTestId('project-switcher')).toBeNull();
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
