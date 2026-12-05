import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import App from './App.svelte';
import { DEFAULT_PALETTE } from '@context/ui';
import {
  emptyRegistry,
  createProject,
  type ProjectRegistry,
} from '../features/project/project-registry';

vi.mock('../shared/app-bridge', () => ({
  invokeCommand: vi.fn(async () => null),
  listenEvent: vi.fn(async () => () => {}),
  openDialog: vi.fn(async () => null),
}));

import { invokeCommand, listenEvent } from '../shared/app-bridge';

const invoke = vi.mocked(invokeCommand);
const listen = vi.mocked(listenEvent);

/** Событие хранилища заметок, перехваченное оболочкой. */
let notesChanged: ((value: unknown) => void) | undefined;

/** Событие изменения настроек, перехваченное оболочкой. */
let settingsChanged: ((value: unknown) => void) | undefined;

/** Наборы, которые вернёт хранилище на запрос реестра при открытии раздела. */
let notesSets: Array<Record<string, unknown>> = [];

/** Набор реестра в ответе хранилища. */
function aggregateSet(overrides: Record<string, unknown> = {}) {
  return {
    id: 'ns-1',
    book_key: '/lib/a.epub',
    book_title: 'Книга A',
    name: 'Основные',
    created_at_millis: 1,
    notes: [],
    ...overrides,
  };
}

/** Свойства оболочки; реестр заметок читается при открытии раздела. */
function appProps(sets: Array<Record<string, unknown>> = []) {
  notesSets = sets;
  return {
    initialRegistry: emptyRegistry() as ProjectRegistry,
    initialLibrary: null,
    initialAppearance: {
      theme: 'system' as const,
      palette: DEFAULT_PALETTE,
      readerTheme: 'light' as const,
      readerFont: 'serif' as const,
      locale: 'ru' as const,
      interfaceMode: 'auto' as const,
      interfaceScale: 100,
    },
    initialSettings: { declarations: [], error: '' },
    initialStore: { plugins: [], stores: [], activationPending: false, error: '' },
    initialOpenTabsLimit: 50,
  };
}

beforeEach(() => {
  notesChanged = undefined;
  settingsChanged = undefined;
  notesSets = [];
  invoke.mockReset();
  listen.mockReset();
  invoke.mockImplementation(async (command: string, args?: unknown) => {
    const payload = (args ?? {}) as { capability?: string; operation?: string };
    if (
      command === 'invoke_base_plugin_operation' &&
      payload.capability === 'notes.store@1' &&
      payload.operation === 'list_all_sets'
    ) {
      return { sets: notesSets };
    }
    // Читатель выбирается по плагину формата: книга открывается через него.
    if (command === 'reader_plugin_for_format') {
      return { plugin_id: 'format-epub', flowing: true };
    }
    if (command === 'reader_viewer') {
      return '<html lang="ru"><body></body></html>';
    }
    if (command === 'reader_viewer_files') {
      return [];
    }
    if (command === 'reader_content') {
      return { title: 'Книга A', authors: [], chapters: [] };
    }
    return null;
  });
  listen.mockImplementation(async (event, handler) => {
    if (event === 'notes:changed') {
      notesChanged = handler;
    }
    if (event === 'settings:changed') {
      settingsChanged = handler;
    }
    return () => {};
  });
});

describe('раздел «Заметки» в оболочке', () => {
  it('не читает реестр, пока раздел не открыт', async () => {
    render(App, { props: appProps([aggregateSet()]) });

    // До открытия раздела запроса реестра нет.
    expect(
      invoke.mock.calls.some(
        ([command, args]) =>
          command === 'invoke_base_plugin_operation' &&
          (args as { operation?: string })?.operation === 'list_all_sets',
      ),
    ).toBe(false);

    await fireEvent.click(screen.getByTestId('nav-notes'));

    await waitFor(() =>
      expect(
        invoke.mock.calls.some(
          ([command, args]) =>
            command === 'invoke_base_plugin_operation' &&
            (args as { operation?: string })?.operation === 'list_all_sets',
        ),
      ).toBe(true),
    );
  });

  it('открывается кнопкой-иконкой, показывает раздел в навигационном тексте', async () => {
    render(App, { props: appProps() });

    await fireEvent.click(screen.getByTestId('nav-notes'));

    expect(screen.getByTestId('app-context').textContent).toContain('Заметки');
    expect(screen.getByTestId('notes-library')).toBeTruthy();
  });

  it('показывает реестр, прочитанный при открытии раздела', async () => {
    render(App, { props: appProps([aggregateSet()]) });

    await fireEvent.click(screen.getByTestId('nav-notes'));

    await waitFor(() => expect(screen.getByTestId('notes-library-book')).toBeTruthy());
    expect(screen.getByTestId('notes-library-book').textContent).toContain('a.epub');
  });

  it('перечитывает реестр по событию notes:changed', async () => {
    render(App, { props: appProps([]) });
    await fireEvent.click(screen.getByTestId('nav-notes'));
    await waitFor(() => expect(screen.getByTestId('notes-library')).toBeTruthy());
    expect(screen.getByTestId('notes-library-empty')).toBeTruthy();

    notesSets = [aggregateSet({ book_key: '/lib/updated.epub' })];
    notesChanged?.({ book_key: '/lib/a.epub', set_id: 'ns-1' });

    await waitFor(() =>
      expect(screen.getByTestId('notes-library-book').textContent).toContain('updated.epub'),
    );
  });

  it('передаёт интенты перехода в реестр', async () => {
    render(App, { props: appProps([aggregateSet()]) });

    await fireEvent.click(screen.getByTestId('nav-notes'));
    await waitFor(() => expect(screen.getByTestId('notes-library-set')).toBeTruthy());
    const registry = screen.getByTestId('notes-library');
    const section = within(registry).getByTestId('notes-library-set');
    await fireEvent.click(within(section).getByLabelText('Действия с набором заметок'));
    await fireEvent.click(await screen.findByText('Показать заметки'));
    expect(within(section).getByTestId('notes-library-set-empty')).toBeTruthy();
  });

  it('открывает книгу набора в выбранном проекте и запоминает проект', async () => {
    const registry = createProject(emptyRegistry(), 'Мой проект');
    const calls: Array<Record<string, unknown>> = [];
    const saved: Array<Record<string, unknown>> = [];
    invoke.mockImplementation(async (command: string, args?: unknown) => {
      if (command === 'save_projects') {
        saved.push((args ?? {}) as Record<string, unknown>);
        return { ok: true };
      }
      if (command === 'invoke_base_plugin_operation') {
        const payload = (args ?? {}) as { capability?: string; operation?: string };
        calls.push(payload as Record<string, unknown>);
        if (payload.capability === 'notes.store@1' && payload.operation === 'list_all_sets') {
          return { sets: [aggregateSet()] };
        }
      }
      return null;
    });

    render(App, { props: { ...appProps(), initialRegistry: registry } });

    await fireEvent.click(screen.getByTestId('nav-notes'));
    await waitFor(() => expect(screen.getByTestId('notes-library-set')).toBeTruthy());
    // Клик по набору открывает панель выбора проекта, а не открывает книгу молча.
    await fireEvent.click(screen.getByTestId('notes-library-set-toggle'));
    const panel = screen.getByTestId('notes-set-panel');
    // Остальные проекты — за дополнительным шагом: раскрываем список.
    await fireEvent.click(within(panel).getByTestId('notes-set-others-toggle'));
    await fireEvent.click(within(panel).getByTestId('notes-set-project-item'));

    await waitFor(() => expect(screen.queryByTestId('notes-library')).toBeNull());
    expect(screen.getByTestId('project-area')).toBeTruthy();
    // Набор открывается вместе со своей панелью: место вкладок занято заметками,
    // поэтому нажата только кнопка заметок, а панель вкладок не показана.
    await waitFor(() => expect(screen.getByTestId('notes-panel')).toBeTruthy());
    expect(screen.queryByTestId('open-books-panel')).toBeNull();
    expect(screen.getByTestId('project-notes-toggle').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('project-books-toggle').getAttribute('aria-pressed')).toBe('false');
    expect(
      within(screen.getByTestId('project-area')).getAllByText('Книга A').length,
    ).toBeGreaterThan(0);
    await waitFor(() =>
      expect(
        calls.some(
          (call) =>
            call.operation === 'set_active' &&
            (call.payload as { book_key?: string })?.book_key === '/lib/a.epub',
        ),
      ).toBe(true),
    );
    // Место открытия сохранено в реестре приложения, а не в заметках.
    await waitFor(() => expect(saved.length).toBeGreaterThan(0));
    const stored = saved.at(-1)?.projects as {
      note_set_projects?: Record<string, string[]>;
    };
    expect(stored.note_set_projects?.['ns-1']).toEqual([registry.currentProjectId]);
  });

  /** Реестр: текущий проект пуст, в истории набора — проект с книгой. */
  function recordedProjectRegistry(): ProjectRegistry {
    return {
      projects: [
        {
          id: 'ws-1',
          name: 'Текущее',
          createdAtMillis: 0,
          openedAtMillis: 0,
          tabs: [],
          activeTabId: null,
        },
        {
          id: 'ws-2',
          name: 'Исследование',
          createdAtMillis: 0,
          openedAtMillis: 0,
          tabs: [
            {
              id: 't1',
              path: '/lib/a.epub',
              title: 'Книга A',
              format: 'epub',
              zoom: 100,
              position: 0,
              mode: 'scroll',
            },
          ],
          activeTabId: 't1',
        },
      ],
      currentProjectId: 'ws-1',
      noteSetProjects: { 'ns-1': ['ws-2'] },
    };
  }

  /** Запросы к плагину заметок: реестр наборов. */
  function recordedSetCalls() {
    const calls: Array<Record<string, unknown>> = [];
    invoke.mockImplementation(async (command: string, args?: unknown) => {
      if (command === 'invoke_base_plugin_operation') {
        const payload = (args ?? {}) as { capability?: string; operation?: string };
        calls.push(payload as Record<string, unknown>);
        if (payload.capability === 'notes.store@1' && payload.operation === 'list_all_sets') {
          return { sets: [aggregateSet()] };
        }
      }
      return null;
    });
    return calls;
  }

  it('ставит места из истории первыми и открывает набор по выбору', async () => {
    recordedSetCalls();
    render(App, { props: { ...appProps(), initialRegistry: recordedProjectRegistry() } });

    await fireEvent.click(screen.getByTestId('nav-notes'));
    await waitFor(() => expect(screen.getByTestId('notes-library-set')).toBeTruthy());
    await fireEvent.click(screen.getByTestId('notes-library-set-toggle'));

    const panel = screen.getByTestId('notes-set-panel');
    expect(within(panel).getByTestId('notes-set-history-item').textContent).toContain(
      'Исследование',
    );
    // Остальные проекты — за дополнительным шагом; место из истории видно сразу.
    expect(within(panel).queryByTestId('notes-set-project-item')).toBeNull();
    await fireEvent.click(within(panel).getByTestId('notes-set-others-toggle'));
    expect(within(panel).getByTestId('notes-set-project-item').textContent).toContain('Текущее');

    // Выбор проекта из истории: книга уже открыта там, вкладка не дублируется.
    await fireEvent.click(within(panel).getByTestId('notes-set-history-item'));
    await waitFor(() => expect(screen.queryByTestId('notes-library')).toBeNull());
    expect(screen.getAllByTestId('project-tab')).toHaveLength(1);
    // Открыт нужный проект: в нём его называет вкладка, а имя проекта
    // видно в списке проектов.
    expect(screen.getByTestId('project-tab').textContent).toContain('Книга');
  });

  it('открывает набор в другом проекте, выбранном пользователем', async () => {
    recordedSetCalls();
    render(App, { props: { ...appProps(), initialRegistry: recordedProjectRegistry() } });

    await fireEvent.click(screen.getByTestId('nav-notes'));
    await waitFor(() => expect(screen.getByTestId('notes-library-set')).toBeTruthy());
    await fireEvent.click(screen.getByTestId('notes-library-set-toggle'));
    const panel = screen.getByTestId('notes-set-panel');
    await fireEvent.click(within(panel).getByTestId('notes-set-others-toggle'));
    await fireEvent.click(within(panel).getByTestId('notes-set-project-item'));

    await waitFor(() => expect(screen.queryByTestId('notes-library')).toBeNull());
    expect(screen.getByTestId('project-tab').textContent).toContain('Книга A');
  });

  it('создаёт проект из панели и открывает в нём набор', async () => {
    recordedSetCalls();
    render(App, { props: appProps() });

    await fireEvent.click(screen.getByTestId('nav-notes'));
    await waitFor(() => expect(screen.getByTestId('notes-library-set')).toBeTruthy());
    await fireEvent.click(screen.getByTestId('notes-library-set-toggle'));
    // Формы создания по умолчанию нет — она за кнопкой.
    expect(screen.queryByPlaceholderText('Новый проект')).toBeNull();
    await fireEvent.click(screen.getByTestId('notes-set-create-project'));
    await fireEvent.input(screen.getByPlaceholderText('Новый проект'), {
      target: { value: 'Новый проект' },
    });
    await fireEvent.click(screen.getByLabelText('Создать'));

    await waitFor(() => expect(screen.queryByTestId('notes-library')).toBeNull());
    expect(screen.getByTestId('project-area')).toBeTruthy();
    expect(screen.getByTestId('project-tab').textContent).toContain('Книга A');
  });

  it('сообщает о книге набора без файла', async () => {
    render(App, {
      props: {
        ...appProps([aggregateSet({ book_key: 'no-library', book_title: 'Без книги' })]),
        initialRegistry: createProject(emptyRegistry(), 'Мой проект'),
      },
    });

    await fireEvent.click(screen.getByTestId('nav-notes'));
    await waitFor(() => expect(screen.getByTestId('notes-library-set')).toBeTruthy());
    await fireEvent.click(screen.getByTestId('notes-library-set-toggle'));
    await fireEvent.click(screen.getByTestId('notes-set-others-toggle'));
    await fireEvent.click(screen.getByTestId('notes-set-project-item'));

    // Раздел остаётся открытым и показывает диагностику недоступности.
    expect(screen.getByTestId('notes-library-error').textContent).toContain('недоступна');
  });
});

describe('тема области чтения в оболочке', () => {
  it('применяется событием settings:changed, не меняя тему интерфейса', async () => {
    document.documentElement.removeAttribute('data-reader-theme');
    document.documentElement.removeAttribute('data-theme');
    render(App, { props: appProps() });

    await waitFor(() => expect(settingsChanged).toBeTypeOf('function'));
    const themeBefore = document.documentElement.dataset.theme;
    settingsChanged?.({ section: 'app.interface', values: { 'reader.theme': 'dark' } });

    await waitFor(() => expect(document.documentElement.dataset.readerTheme).toBe('dark'));
    expect(document.documentElement.dataset.theme).toBe(themeBefore);
  });

  it('применяет изменение лимита вкладок событием settings:changed', async () => {
    const registry: ProjectRegistry = {
      projects: [
        {
          id: 'ws-1',
          name: 'Проект',
          createdAtMillis: 0,
          openedAtMillis: 0,
          tabs: [
            {
              id: 't1',
              path: '/lib/a.epub',
              title: 'Книга A',
              format: 'epub',
              zoom: 100,
              position: 0,
              mode: 'scroll',
            },
            {
              id: 't2',
              path: '/lib/b.epub',
              title: 'Книга B',
              format: 'epub',
              zoom: 100,
              position: 0,
              mode: 'scroll',
            },
          ],
          activeTabId: 't1',
        },
      ],
      currentProjectId: 'ws-1',
      noteSetProjects: {},
    };
    render(App, { props: { ...appProps(), initialRegistry: registry } });
    await fireEvent.click(screen.getByTestId('nav-project'));
    await fireEvent.click(screen.getByTestId('project-open'));
    await fireEvent.click(screen.getByTestId('project-panel-open'));
    await waitFor(() => expect(settingsChanged).toBeTypeOf('function'));
    // Кнопка добавления живёт в панели вкладок: панели закрыты по умолчанию,
    // поэтому сначала открываем её клавишей.
    await fireEvent.keyDown(window, { key: 'b', code: 'KeyB', ctrlKey: true });

    // Изначально открытие доступно: лимит по умолчанию 50 больше одной вкладки.
    // Подпись встречается и в полосе вкладок телефона, поэтому берётся кнопка
    // панели вкладок — именно у неё есть подсказка о лимите.
    // Подпись «Добавить книгу» есть и в полосе вкладок телефона, поэтому кнопка
    // берётся внутри панели списка вкладок.
    const addButton = () =>
      within(screen.getByTestId('open-books-panel')).getByLabelText(
        'Добавить книгу',
      ) as HTMLButtonElement;
    expect(addButton().disabled).toBe(false);

    // Лимит уменьшен ниже уже открытого числа вкладок: превышение.
    settingsChanged?.({
      section: 'app.general',
      values: { 'window.open_tabs_limit': 0 },
    });

    await waitFor(() => expect(addButton().disabled).toBe(true));
    expect(
      (addButton().closest('[title]') as HTMLElement).getAttribute('title'),
    ).toBe('Превышен лимит открытых вкладок');
  });
});

describe('состав меню разделов', () => {
  /** Метки пунктов меню разделов в порядке сверху вниз. */
  function navLabels(): string[] {
    const side = document.querySelector('[data-testid="side-nav"]') as HTMLElement;
    const nav = side.querySelector('[data-testid="section-nav"]') as HTMLElement;
    return Array.from(nav.querySelectorAll('button')).map(
      (node) => node.getAttribute('aria-label') ?? '',
    );
  }

  /** Метки служебных действий левого меню. */
  function serviceLabels(): string[] {
    const side = document.querySelector('[data-testid="side-nav"]') as HTMLElement;
    return Array.from(side.querySelectorAll('[data-testid^="nav-"]')).map(
      (node) => node.getAttribute('aria-label') ?? '',
    );
  }

  it('содержит разделы и служебные пункты', async () => {
    render(App, { props: appProps() });

    const labels = navLabels();
    expect(labels).toContain('Проекты');
    expect(labels).toContain('Библиотеки');
    expect(labels).toContain('Заметки');
    const service = serviceLabels();
    expect(service).toContain('Настройки');
    // Ленты уведомлений нет: в шапке остаются только тема и настройки.
    expect(service).not.toContain('Уведомления');
  });

  it('разделы идут в порядке: проекты, библиотека, заметки', async () => {
    render(App, { props: appProps() });

    const labels = navLabels().filter((label) =>
      ['Проекты', 'Библиотеки', 'Заметки'].includes(label),
    );
    expect(labels).toEqual(['Проекты', 'Библиотеки', 'Заметки']);
  });
});

describe('активность кнопки проекта', () => {
  /** Реестр с одним проектом и одной вкладкой книги. */
  function registryWithProject(): ProjectRegistry {
    return {
      projects: [
        {
          id: 'ws-1',
          name: 'Проект',
          createdAtMillis: 0,
          openedAtMillis: 0,
          tabs: [
            {
              id: 't1',
              path: '/lib/a.epub',
              title: 'Книга A',
              format: 'epub',
              zoom: 100,
              position: 0,
              mode: 'scroll',
            },
          ],
          activeTabId: 't1',
        },
      ],
      currentProjectId: 'ws-1',
      noteSetProjects: {},
    };
  }

  /** Признак нажатого состояния кнопки проекта в шапке. */
  function projectPressed(): string | null {
    return screen.getByTestId('nav-project').getAttribute('aria-pressed');
  }

  it('активна в списке, не активна в открытом проекте и вновь активна при возврате', async () => {
    render(App, {
      props: { ...appProps(), initialRegistry: registryWithProject() },
    });

    // Старт: показан список проектов — кнопка нажата.
    expect(projectPressed()).toBe('true');

    // Открытие конкретного проекта: кнопка перестаёт выглядеть нажатой.
    // Строка списка только выбирает проект, вкладки открывает кнопка панели.
    await fireEvent.click(screen.getByTestId('project-open'));
    await fireEvent.click(screen.getByTestId('project-panel-open'));
    expect(projectPressed()).toBe('false');

    // Возврат к списку кнопкой раздела в шапке: она снова нажата.
    await fireEvent.click(screen.getByTestId('nav-project'));
    expect(projectPressed()).toBe('true');
  });

  it('нажатие из открытого проекта возвращает к списку, а повторное нажатие оставляет список', async () => {
    render(App, {
      props: { ...appProps(), initialRegistry: registryWithProject() },
    });

    await fireEvent.click(screen.getByTestId('project-open'));
    await fireEvent.click(screen.getByTestId('project-panel-open'));
    expect(screen.getByTestId('project-tabs')).toBeTruthy();
    expect(projectPressed()).toBe('false');

    // Нажатие кнопки из открытого проекта возвращает к списку, не закрывая раздел.
    await fireEvent.click(screen.getByTestId('nav-project'));
    expect(screen.getByTestId('projects-page')).toBeTruthy();
    expect(projectPressed()).toBe('true');

    // Повторное нажатие в списке ничего не меняет: список остаётся главной
    // страницей, а кнопка не «отжимается».
    await fireEvent.click(screen.getByTestId('nav-project'));
    expect(projectPressed()).toBe('true');
    expect(screen.getByTestId('projects-page')).toBeTruthy();
    expect(screen.getByTestId('project-area').closest('.hidden')).toBeNull();
  });

  it('повторное нажатие по активной кнопке раздела не «отжимает» её', async () => {
    render(App, {
      props: { ...appProps(), initialRegistry: registryWithProject() },
    });

    // Раздел «Библиотеки»: повторное нажатие оставляет раздел открытым.
    await fireEvent.click(screen.getByTestId('nav-library'));
    expect(screen.getByTestId('libraries-page')).toBeTruthy();
    await fireEvent.click(screen.getByTestId('nav-library'));
    expect(screen.getByTestId('libraries-page').closest('.hidden')).toBeNull();

    // Раздел «Заметки»: то же поведение.
    await fireEvent.click(screen.getByTestId('nav-notes'));
    expect(screen.getByTestId('notes-library')).toBeTruthy();
    await fireEvent.click(screen.getByTestId('nav-notes'));
    expect(screen.getByTestId('notes-library')).toBeTruthy();
  });
});

describe('раздел настроек как обычная страница', () => {
  /** Видны ли разделы приложения в левом меню. */
  function sectionsVisible(): boolean {
    return document.querySelector('[data-testid="section-nav"]') !== null;
  }

  it('открывается справа от меню, а не во всё окно', async () => {
    render(App, { props: appProps() });

    expect(sectionsVisible()).toBe(true);

    await fireEvent.click(screen.getByTestId('nav-settings'));

    // Настройки — такая же страница, как остальные разделы: меню остаётся.
    expect(sectionsVisible()).toBe(true);
    expect(screen.getByTestId('settings-page')).toBeTruthy();
  });

  it('закрывается кнопкой в шапке и возвращает прежнюю область', async () => {
    render(App, { props: appProps() });
    await fireEvent.click(screen.getByTestId('nav-settings'));

    await fireEvent.click(screen.getByLabelText('Закрыть настройки'));

    expect(screen.getByTestId('settings-page').closest('.hidden')).toBeTruthy();
    expect(sectionsVisible()).toBe(true);
  });

  it('закрывается клавишей Escape', async () => {
    render(App, { props: appProps() });
    await fireEvent.click(screen.getByTestId('nav-settings'));

    await fireEvent.keyDown(window, { key: 'Escape' });

    expect(screen.getByTestId('settings-page').closest('.hidden')).toBeTruthy();
    expect(sectionsVisible()).toBe(true);
  });

  it('возвращает область, из которой настройки открывали', async () => {
    render(App, { props: appProps() });

    // Открываем раздел «Заметки», затем из него — настройки.
    await fireEvent.click(screen.getByTestId('nav-notes'));
    expect(screen.getByTestId('notes-library')).toBeTruthy();
    await fireEvent.click(screen.getByTestId('nav-settings'));
    await fireEvent.click(screen.getByLabelText('Закрыть настройки'));

    // Возврат не пустой основной раздел: прежняя область сохранена.
    expect(screen.getByTestId('notes-library')).toBeTruthy();
  });
});

describe('текущий проект остаётся загруженным при смене раздела', () => {
  /** Реестр с одним текущим проектом и одной вкладкой книги. */
  function registryWithTab(): ProjectRegistry {
    return {
      projects: [
        {
          id: 'ws-1',
          name: 'Мой проект',
          createdAtMillis: 0,
          openedAtMillis: 0,
          tabs: [
            {
              id: 't1',
              path: '/lib/a.epub',
              title: 'Книга A',
              format: 'epub',
              zoom: 120,
              position: 30,
              mode: 'scroll',
            },
          ],
          activeTabId: 't1',
        },
      ],
      currentProjectId: 'ws-1',
      noteSetProjects: {},
    };
  }

  /** Число прочтений книги из хранилища (`reader_content`). */
  function contentReads(): number {
    return invoke.mock.calls.filter(([command]) => command === 'reader_content').length;
  }

  it('не перечитывает книгу после ухода в раздел и возврата', async () => {
    render(App, { props: { ...appProps(), initialRegistry: registryWithTab() } });

    // Открываем текущий проект: книга читается один раз.
    await fireEvent.click(screen.getByTestId('project-open'));
    await fireEvent.click(screen.getByTestId('project-panel-open'));
    await waitFor(() => expect(contentReads()).toBe(1));

    // Уходим в «Библиотеки» и возвращаемся кнопкой проекта: раздел
    // остаётся открытым, поэтому возврат — кнопкой проекта.
    await fireEvent.click(screen.getByTestId('nav-library'));
    expect(screen.getByTestId('libraries-page')).toBeTruthy();
    await fireEvent.click(screen.getByTestId('nav-project'));
    expect(screen.getByTestId('projects-page')).toBeTruthy();

    // Вкладки не размонтированы: слой вкладок существует, книга не прочитана заново.
    expect(screen.getByTestId('project-tabs-layer')).toBeTruthy();
    expect(screen.getByTestId('project-tab-page')).toBeTruthy();
    expect(contentReads()).toBe(1);

    // Открытие текущего проекта из списка показывает уже загруженную книгу.
    await fireEvent.click(screen.getByTestId('project-open'));
    await fireEvent.click(screen.getByTestId('project-panel-open'));
    expect(screen.queryByTestId('reader-loading')).toBeNull();
    expect(contentReads()).toBe(1);
  });

  it('не перечитывает книгу после ухода в раздел «Заметки»', async () => {
    render(App, { props: { ...appProps(), initialRegistry: registryWithTab() } });

    await fireEvent.click(screen.getByTestId('project-open'));
    await fireEvent.click(screen.getByTestId('project-panel-open'));
    await waitFor(() => expect(contentReads()).toBe(1));

    await fireEvent.click(screen.getByTestId('nav-notes'));
    expect(screen.getByTestId('notes-library')).toBeTruthy();
    await fireEvent.click(screen.getByTestId('nav-project'));
    expect(screen.getByTestId('projects-page')).toBeTruthy();

    expect(screen.getByTestId('project-tab-page')).toBeTruthy();
    expect(contentReads()).toBe(1);
  });

  it('не перечитывает книгу после открытия и закрытия настроек', async () => {
    render(App, { props: { ...appProps(), initialRegistry: registryWithTab() } });

    await fireEvent.click(screen.getByTestId('project-open'));
    await fireEvent.click(screen.getByTestId('project-panel-open'));
    await waitFor(() => expect(contentReads()).toBe(1));

    await fireEvent.click(screen.getByTestId('nav-settings'));
    expect(screen.getByTestId('settings-page')).toBeTruthy();
    await fireEvent.click(screen.getByLabelText('Закрыть настройки'));

    expect(screen.getByTestId('project-tab-page')).toBeTruthy();
    expect(contentReads()).toBe(1);
  });

  it('открытие текущего проекта не читает книгу, а другого — читает', async () => {
    const registry: ProjectRegistry = {
      projects: [
        {
          id: 'ws-1',
          name: 'Текущее',
          createdAtMillis: 0,
          openedAtMillis: 0,
          tabs: [
            {
              id: 't1',
              path: '/lib/a.epub',
              title: 'Книга A',
              format: 'epub',
              zoom: 100,
              position: 0,
              mode: 'scroll',
            },
          ],
          activeTabId: 't1',
        },
        {
          id: 'ws-2',
          name: 'Другое',
          createdAtMillis: 0,
          openedAtMillis: 0,
          tabs: [
            {
              id: 't2',
              path: '/lib/b.epub',
              title: 'Книга B',
              format: 'epub',
              zoom: 100,
              position: 0,
              mode: 'scroll',
            },
          ],
          activeTabId: 't2',
        },
      ],
      currentProjectId: 'ws-1',
      noteSetProjects: {},
    };
    render(App, { props: { ...appProps(), initialRegistry: registry } });

    /** Пункт списка проекта по имени. */
    const item = (name: string) =>
      screen
        .getAllByTestId('project-item')
        .find((node) => node.textContent?.includes(name)) as HTMLElement;

    // Открываем текущий проект: книга читается один раз. Строка списка только
    // выбирает проект, вкладки открывает кнопка панели.
    await fireEvent.click(within(item('Текущее')).getByTestId('project-open'));
    await fireEvent.click(screen.getByTestId('project-panel-open'));
    await waitFor(() => expect(contentReads()).toBe(1));

    // Возврат к списку, повторное открытие текущего проекта — без нового чтения.
    await fireEvent.click(screen.getByTestId('nav-project'));
    await fireEvent.click(within(item('Текущее')).getByTestId('project-open'));
    await fireEvent.click(screen.getByTestId('project-panel-open'));
    expect(contentReads()).toBe(1);

    // Открытие другого места читает его книгу: другие места не держатся загруженными.
    await fireEvent.click(screen.getByTestId('nav-project'));
    await fireEvent.click(within(item('Другое')).getByTestId('project-open'));
    await fireEvent.click(screen.getByTestId('project-panel-open'));
    await waitFor(() => expect(contentReads()).toBe(2));
  });
});

describe('комбинации клавиш в оболочке', () => {
  /** Реестр с одним текущим проектом и одной вкладкой книги. */
  function registryWithTab(): ProjectRegistry {
    return {
      projects: [
        {
          id: 'ws-1',
          name: 'Мой проект',
          createdAtMillis: 0,
          openedAtMillis: 0,
          tabs: [
            {
              id: 't1',
              path: '/lib/a.epub',
              title: 'Книга A',
              format: 'epub',
              zoom: 100,
              position: 0,
              mode: 'scroll',
            },
          ],
          activeTabId: 't1',
        },
      ],
      currentProjectId: 'ws-1',
      noteSetProjects: {},
    };
  }

  it('смена языка в настройках переводит интерфейс без перезапуска', async () => {
    render(App, { props: appProps() });
    expect(screen.getByTestId('nav-project').getAttribute('aria-label')).toBe('Проекты');

    // Событие приходит так же, как от плагина настроек после сохранения
    // поля «Язык интерфейса»: без перезапуска весь интерфейс берёт другой
    // словарь, а не только открытая страница.
    await waitFor(() => expect(settingsChanged).toBeTypeOf('function'));
    settingsChanged?.({ section: 'app.interface', values: { 'appearance.language': 'en' } });
    await waitFor(() =>
      expect(screen.getByTestId('nav-project').getAttribute('aria-label')).toBe('Projects'),
    );
    expect(document.documentElement.lang).toBe('en');

    settingsChanged?.({ section: 'app.interface', values: { 'appearance.language': 'ru' } });
    await waitFor(() =>
      expect(screen.getByTestId('nav-project').getAttribute('aria-label')).toBe('Проекты'),
    );
  });

  it('Ctrl+2 открывает библиотеку, Ctrl+3 — заметки, Ctrl+1 — проект', async () => {
    render(App, { props: appProps() });

    await fireEvent.keyDown(window, { key: '2', code: 'Digit2', ctrlKey: true });
    expect(screen.getByTestId('libraries-page')).toBeTruthy();

    await fireEvent.keyDown(window, { key: '3', code: 'Digit3', ctrlKey: true });
    expect(screen.getByTestId('notes-library')).toBeTruthy();

    await fireEvent.keyDown(window, { key: '1', code: 'Digit1', ctrlKey: true });
    expect(screen.getByTestId('projects-page')).toBeTruthy();
  });

  it('Ctrl+, открывает настройки, Escape закрывает их', async () => {
    render(App, { props: appProps() });

    await fireEvent.keyDown(window, { key: ',', code: 'Comma', ctrlKey: true });
    expect(screen.getByTestId('settings-page')).toBeTruthy();

    await fireEvent.keyDown(window, { key: 'Escape', code: 'Escape' });
    expect(screen.getByTestId('settings-page').closest('.hidden')).toBeTruthy();
  });

  it('комбинация работает на русской раскладке: сравнение идёт по коду клавиши', async () => {
    render(App, { props: appProps() });

    // Символ «б» на той же физической клавише, что и «,».
    await fireEvent.keyDown(window, { key: 'б', code: 'Comma', ctrlKey: true });
    expect(screen.getByTestId('settings-page')).toBeTruthy();
  });

  it('Escape закрывает настройки и из поля ввода: закрытие слоя разрешено в поле', async () => {
    render(App, { props: appProps() });

    await fireEvent.click(screen.getByTestId('nav-settings'));
    const field = document.querySelector('input');
    expect(field).toBeTruthy();
    await fireEvent.keyDown(field as HTMLInputElement, { key: 'Escape', code: 'Escape' });

    expect(screen.getByTestId('settings-page').closest('.hidden')).toBeTruthy();
  });

  it('Ctrl+B переключает панель открытых книг проекта', async () => {
    render(App, { props: { ...appProps(), initialRegistry: registryWithTab() } });
    await fireEvent.click(screen.getByTestId('project-open'));
    await fireEvent.click(screen.getByTestId('project-panel-open'));
    await waitFor(() => expect(screen.getByTestId('project-tab-page')).toBeTruthy());

    // Панели закрыты по умолчанию: книге отдаётся всё место. Клавиша
    // открывает список вкладок — единственное место, где виден состав проекта,
    // — и закрывает его снова.
    expect(screen.queryByTestId('open-books-panel')).toBeNull();
    await fireEvent.keyDown(window, { key: 'b', code: 'KeyB', ctrlKey: true });
    expect(screen.getByTestId('open-books-panel')).toBeTruthy();
    await fireEvent.keyDown(window, { key: 'b', code: 'KeyB', ctrlKey: true });
    expect(screen.queryByTestId('open-books-panel')).toBeNull();
  });

  it('Escape закрывает поиск по книге', async () => {
    render(App, { props: { ...appProps(), initialRegistry: registryWithTab() } });
    await fireEvent.click(screen.getByTestId('project-open'));
    await fireEvent.click(screen.getByTestId('project-panel-open'));
    await waitFor(() => expect(screen.getByTestId('project-tab-page')).toBeTruthy());

    await fireEvent.keyDown(window, { key: 'f', code: 'KeyF', ctrlKey: true });
    // Поиск — своя панель: панель книги при этом не открывается, иначе
    // нажатыми оказались бы две кнопки сразу.
    expect(screen.getByTestId('search-panel')).toBeTruthy();
    expect(screen.queryByTestId('properties-panel')).toBeNull();
    expect(screen.getByTestId('reader-search')).toBeTruthy();

    await fireEvent.keyDown(window, { key: 'Escape', code: 'Escape' });
    // Escape снимает поиск вместе с его панелью.
    expect(screen.queryByTestId('reader-search')).toBeNull();
    expect(screen.queryByTestId('search-panel')).toBeNull();
  });
});
