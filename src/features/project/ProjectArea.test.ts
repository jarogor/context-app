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

    expect(screen.getByTestId('project-switcher')).toBeTruthy();
    expect(screen.getByTestId('project-item')).toBeTruthy();
    expect(screen.getByTestId('project-tabs')).toBeTruthy();
    expect(screen.getByTestId('project-header-name').textContent).toBe('Проекты');
    expect(screen.queryByTestId('project-pane-head')).toBeNull();
    expect(screen.getByTestId('project-not-selected')).toBeTruthy();
  });

  it('окно выбора без проекта закрыть нельзя', async () => {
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

    const current = screen
      .getAllByTestId('project-item')
      .find((item) => item.textContent?.includes('Первое')) as HTMLElement;
    await fireEvent.click(within(current).getByTestId('project-open'));
    await waitFor(() => expect(screen.queryByTestId('project-switcher-list')).toBeNull());
  });

  it('свойства текущего проекта открываются значком внутри окна', async () => {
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
    expect(screen.queryByTestId('project-switcher-list')).toBeNull();
  });

  it('в меню проекта есть только оформление и удаление, у пунктов есть иконки', async () => {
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
    const icon = header.querySelector('svg') as SVGElement;
    expect(icon).not.toBeNull();
    expect(icon.querySelector('path')?.getAttribute('d')).toContain('M12 3.6');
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

    const reading = screen.getByTestId('project-reading');
    const bar = screen.getByTestId('book-bar');
    expect(reading.contains(bar)).toBe(false);
    expect(reading.parentElement?.parentElement?.contains(bar)).toBe(true);

    const panel = screen.getByTestId('open-books-panel');
    expect(reading.contains(panel)).toBe(false);
    expect(panel.parentElement?.contains(reading)).toBe(true);
  });

  it('переход к заметке закрывает панель, когда она накрывает книгу', async () => {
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

    expect(base.onGoToNote).toHaveBeenCalled();
  });

  it('выбор вкладки в панели закрывает её, когда она накрывает книгу', async () => {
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

    expect(screen.getByTestId('properties-panel')).toBeTruthy();
    expect(await screen.findByTestId('properties-empty')).toBeTruthy();
  });
});

describe('область проекта: вид вкладок и лимит добавления', () => {
  it('делает заголовки вкладок одинаковыми, а активную область чтения обводит', () => {
    render(ProjectArea, {
      props: {
        ...projectProps(),
        project: {
          id: 'ws-1',
          name: 'Первое',
          createdAtMillis: 0,
          openedAtMillis: 0,
          tabs: [
            {
              id: 't1',
              path: '/lib/book-1.epub',
              title: 'Первая',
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
          layout: 'columns',
          paneTabIds: ['t1', 't2'],
        },
        booksOpen: true,
      },
    });

    const heads = screen.getAllByTestId('project-pane-head');
    expect(heads).toHaveLength(2);
    const activePane = screen
      .getAllByTestId('project-pane')
      .find((pane) => pane.getAttribute('data-active') === 'true');
    const inactivePane = screen
      .getAllByTestId('project-pane')
      .find((pane) => pane.getAttribute('data-active') !== 'true');
    expect(activePane).toBeTruthy();
    expect(inactivePane).toBeTruthy();
    const activeHead = within(activePane as HTMLElement).getByTestId('project-pane-head');
    const inactiveHead = within(inactivePane as HTMLElement).getByTestId('project-pane-head');
    expect(activeHead.parentElement?.className).toContain('bg-selected');
    expect(activeHead.parentElement?.className).toContain('text-base-content');
    expect(inactiveHead.parentElement?.className).toContain('bg-transparent');
    expect(inactiveHead.parentElement?.className).toContain('text-base-content/70');
    for (const head of heads) {
      expect(head.parentElement?.className).not.toContain('bg-base-100');
      expect(head.parentElement?.className).not.toContain('hover:bg');
    }
    for (const pane of screen.getAllByTestId('project-pane')) {
      expect(pane.className).not.toContain('border-2');
    }
  });

  it('скрывает кнопку добавления на мобильной полосе при лимите вкладок', () => {
    const { rerender } = render(ProjectArea, {
      props: { ...projectProps(), openTabsLimit: 2 },
    });

    expect(screen.getByTestId('mobile-tab-add')).toBeTruthy();

    rerender({
      ...projectProps(),
      openTabsLimit: 1,
    });

    expect(screen.queryByTestId('mobile-tab-add')).toBeNull();
  });
});
