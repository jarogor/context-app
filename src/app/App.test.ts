import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import App from './App.svelte';
import { emptyRegistry, type ProjectRegistry } from '../features/project/project-registry';

vi.mock('../shared/app-bridge', () => ({
  invokeCommand: vi.fn(async () => null),
  listenEvent: vi.fn(async () => () => {}),
  openDialog: vi.fn(async () => null),
}));

import { invokeCommand, listenEvent } from '../shared/app-bridge';

const invoke = vi.mocked(invokeCommand);
const listen = vi.mocked(listenEvent);

let settingsChanged: ((value: unknown) => void) | undefined;

function appProps() {
  return {
    initialRegistry: emptyRegistry() as ProjectRegistry,
    initialLibrary: null,
    initialAppearance: {
      theme: 'system' as const,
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
  settingsChanged = undefined;
  invoke.mockReset();
  listen.mockReset();
  invoke.mockImplementation(async (command: string) => {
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
    if (event === 'settings:changed') {
      settingsChanged = handler;
    }
    return () => {};
  });
});

describe('тема области чтения в оболочке', () => {
  it('применяется событием settings:changed, не меняя тему интерфейса', async () => {
    document.documentElement.removeAttribute('data-reader-theme');
    document.documentElement.removeAttribute('data-mode');
    render(App, { props: appProps() });

    await waitFor(() => expect(settingsChanged).toBeTypeOf('function'));
    const themeBefore = document.documentElement.dataset.mode;
    settingsChanged?.({ section: 'app.interface', values: { 'reader.theme': 'dark' } });

    await waitFor(() => expect(document.documentElement.dataset.readerTheme).toBe('dark'));
    expect(document.documentElement.dataset.mode).toBe(themeBefore);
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
    await waitFor(() => expect(settingsChanged).toBeTypeOf('function'));
    const addButton = () =>
      within(screen.getByTestId('open-books-panel')).queryByLabelText('Добавить книгу');
    expect(addButton()).toBeTruthy();

    settingsChanged?.({
      section: 'app.general',
      values: { 'window.open_tabs_limit': 0 },
    });

    await waitFor(() => expect(addButton()).toBeNull());
  });
});

describe('состав меню разделов', () => {
  function navLabels(): string[] {
    const side = document.querySelector('[data-testid="side-nav"]') as HTMLElement;
    const nav = side.querySelector('[data-testid="section-nav"]') as HTMLElement;
    return Array.from(nav.querySelectorAll('button')).map(
      (node) => node.getAttribute('aria-label') ?? '',
    );
  }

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
    expect(labels).not.toContain('Заметки');
    const service = serviceLabels();
    expect(service).toContain('Настройки');
    expect(service).not.toContain('Уведомления');
  });

  it('разделы идут в порядке: проекты, библиотека', async () => {
    render(App, { props: appProps() });

    const labels = navLabels().filter((label) =>
      ['Проекты', 'Библиотеки'].includes(label),
    );
    expect(labels).toEqual(['Проекты', 'Библиотеки']);
  });
});

describe('активность кнопки проекта', () => {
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

  function projectPressed(): string | null {
    return screen.getByTestId('nav-project').getAttribute('aria-pressed');
  }

  it('активна в разделе проектов, в том числе в открытом проекте', () => {
    render(App, {
      props: { ...appProps(), initialRegistry: registryWithProject() },
    });

    expect(projectPressed()).toBe('true');
    expect(screen.getByTestId('project-tabs')).toBeTruthy();
  });

  it('уход в другой раздел и возврат оставляет проект открытым', async () => {
    render(App, {
      props: { ...appProps(), initialRegistry: registryWithProject() },
    });

    await fireEvent.click(screen.getByTestId('nav-library'));
    expect(projectPressed()).toBe('false');

    await fireEvent.click(screen.getByTestId('nav-project'));
    expect(projectPressed()).toBe('true');
    expect(screen.getByTestId('project-tabs')).toBeTruthy();
    await fireEvent.click(screen.getByTestId('nav-project'));
    expect(projectPressed()).toBe('true');
    expect(screen.getByTestId('project-tabs')).toBeTruthy();
  });

  it('повторное нажатие по активной кнопке раздела не «отжимает» её', async () => {
    render(App, {
      props: { ...appProps(), initialRegistry: registryWithProject() },
    });

    await fireEvent.click(screen.getByTestId('nav-library'));
    expect(screen.getByTestId('library-page')).toBeTruthy();
    await fireEvent.click(screen.getByTestId('nav-library'));
    expect(screen.getByTestId('library-page').closest('.hidden')).toBeNull();
  });
});

describe('раздел настроек как обычная страница', () => {
  function sectionsVisible(): boolean {
    return document.querySelector('[data-testid="section-nav"]') !== null;
  }

  it('открывается справа от меню, а не во всё окно', async () => {
    render(App, { props: appProps() });

    expect(sectionsVisible()).toBe(true);

    await fireEvent.click(screen.getByTestId('nav-settings'));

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

    await fireEvent.click(screen.getByTestId('nav-library'));
    expect(screen.getByTestId('library-page')).toBeTruthy();
    await fireEvent.click(screen.getByTestId('nav-settings'));
    await fireEvent.click(screen.getByLabelText('Закрыть настройки'));

    expect(screen.getByTestId('library-page')).toBeTruthy();
  });
});

describe('текущий проект остаётся загруженным при смене раздела', () => {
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

  function contentReads(): number {
    return invoke.mock.calls.filter(([command]) => command === 'reader_content').length;
  }

  it('не перечитывает книгу после ухода в раздел и возврата', async () => {
    render(App, { props: { ...appProps(), initialRegistry: registryWithTab() } });

    await waitFor(() => expect(contentReads()).toBe(1));

    await fireEvent.click(screen.getByTestId('nav-library'));
    expect(screen.getByTestId('library-page')).toBeTruthy();
    await fireEvent.click(screen.getByTestId('nav-project'));
    expect(screen.getByTestId('project-tabs')).toBeTruthy();

    expect(screen.getByTestId('project-tabs-layer')).toBeTruthy();
    expect(screen.getByTestId('project-tab-page')).toBeTruthy();
    expect(contentReads()).toBe(1);
    expect(screen.queryByTestId('reader-loading')).toBeNull();
  });

  it('не перечитывает книгу после открытия и закрытия настроек', async () => {
    render(App, { props: { ...appProps(), initialRegistry: registryWithTab() } });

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

    await fireEvent.click(screen.getByTestId('project-switcher-open'));

    const item = (name: string) =>
      screen
        .getAllByTestId('project-item')
        .find((node) => node.textContent?.includes(name)) as HTMLElement;

    await waitFor(() => expect(contentReads()).toBe(1));

    await fireEvent.click(within(item('Текущее')).getByTestId('project-open'));
    expect(contentReads()).toBe(1);

    await fireEvent.click(screen.getByTestId('project-switcher-open'));
    await fireEvent.click(within(item('Другое')).getByTestId('project-open'));
    await waitFor(() => expect(contentReads()).toBe(2));
  });
});

describe('комбинации клавиш в оболочке', () => {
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

  it('Ctrl+2 открывает библиотеку, Ctrl+1 — проект', async () => {
    render(App, { props: appProps() });

    await fireEvent.keyDown(window, { key: '2', code: 'Digit2', ctrlKey: true });
    expect(screen.getByTestId('library-page')).toBeTruthy();

    await fireEvent.keyDown(window, { key: '1', code: 'Digit1', ctrlKey: true });
    expect(screen.getByTestId('project-area')).toBeTruthy();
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

    await fireEvent.keyDown(window, { key: 'б', code: 'Comma', ctrlKey: true });
    expect(screen.getByTestId('settings-page')).toBeTruthy();
  });

  it('Escape закрывает настройки и из поля ввода: закрытие слоя разрешено в поле', async () => {
    render(App, { props: { ...appProps(), initialRegistry: registryWithTab() } });

    await waitFor(() => expect(screen.getByTestId('project-tab-page')).toBeTruthy());
    const field = document.querySelector('input');
    expect(field).toBeTruthy();
    await fireEvent.click(screen.getByTestId('nav-settings'));
    await fireEvent.keyDown(field as HTMLInputElement, { key: 'Escape', code: 'Escape' });

    expect(screen.getByTestId('settings-page').closest('.hidden')).toBeTruthy();
  });

  it('Ctrl+B переключает панель открытых книг проекта', async () => {
    render(App, { props: { ...appProps(), initialRegistry: registryWithTab() } });
    await waitFor(() => expect(screen.getByTestId('project-tab-page')).toBeTruthy());

    expect(screen.getByTestId('open-books-panel')).toBeTruthy();
    await fireEvent.keyDown(window, { key: 'b', code: 'KeyB', ctrlKey: true });
    expect(screen.queryByTestId('open-books-panel')).toBeNull();
    await fireEvent.keyDown(window, { key: 'b', code: 'KeyB', ctrlKey: true });
    expect(screen.getByTestId('open-books-panel')).toBeTruthy();
  });

  it('Escape закрывает поиск по книге', async () => {
    render(App, { props: { ...appProps(), initialRegistry: registryWithTab() } });
    await waitFor(() => expect(screen.getByTestId('project-tab-page')).toBeTruthy());

    await waitFor(() => expect(screen.queryByTestId('reader-loading')).toBeNull());
    await fireEvent.keyDown(window, { key: 'f', code: 'KeyF', ctrlKey: true });
    await waitFor(() => expect(screen.getByTestId('search-panel')).toBeTruthy());
    expect(screen.queryByTestId('properties-panel')).toBeNull();
    expect(screen.getByTestId('reader-search')).toBeTruthy();

    await fireEvent.keyDown(window, { key: 'Escape', code: 'Escape' });
    expect(screen.queryByTestId('reader-search')).toBeNull();
    expect(screen.queryByTestId('search-panel')).toBeNull();
  });
});
