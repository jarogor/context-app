import { describe, expect, it } from 'vitest';
import {
  defaultProjectName,
  addProject,
  createProject,
  currentProject,
  emptyRegistry,
  normalizeRegistry,
  removeProject,
  renameProject,
  applyProjectAppearance,
  addProjectPane,
  removeProjectPane,
  setProjectLayout,
  selectProject,
  serializeRegistry,
  updateCurrentProjectTabs,
  updateProjectTabs,
  rememberSetProject,
  projectsOfSet,
} from './project-registry';
import { openBook, updateTab } from './project';

describe('реестр проектов', () => {
  it('создаёт проект, делает его текущим и открывает', () => {
    const registry = createProject(emptyRegistry(), 'Исследование');

    expect(registry.projects).toHaveLength(1);
    expect(registry.projects[0].name).toBe('Исследование');
    expect(registry.currentProjectId).toBe(registry.projects[0].id);
    expect(currentProject(registry)?.name).toBe('Исследование');
  });

  it('заменяет пустое имя именем по умолчанию при создании', () => {
    const registry = createProject(emptyRegistry(), '   ');

    expect(registry.projects[0].name).toBe(defaultProjectName());
  });

  it('переключает текущий проект и игнорирует неизвестное', () => {
    let registry = addProject(emptyRegistry(), 'Первое', 'ws-1', 1);
    registry = addProject(registry, 'Второе', 'ws-2', 2);

    const selected = selectProject(registry, 'ws-1');
    expect(selected.currentProjectId).toBe('ws-1');

    expect(selectProject(registry, 'missing').currentProjectId).toBe('ws-2');
  });

  it('переименовывает проект и отклоняет пустое имя', () => {
    let registry = addProject(emptyRegistry(), 'Старое', 'ws-1', 1);

    registry = renameProject(registry, 'ws-1', '  Новое  ');
    expect(registry.projects[0].name).toBe('Новое');

    const unchanged = renameProject(registry, 'ws-1', '   ');
    expect(unchanged.projects[0].name).toBe('Новое');
  });

  it('при удалении текущего проекта не выбирает соседний автоматически', () => {
    let registry = addProject(emptyRegistry(), 'Первое', 'ws-1', 1);
    registry = addProject(registry, 'Второе', 'ws-2', 2);

    const removed = removeProject(registry, 'ws-2');

    expect(removed.projects).toHaveLength(1);
    expect(removed.currentProjectId).toBeNull();
  });

  it('не оставляет текущего проекта после удаления последнего', () => {
    let registry = addProject(emptyRegistry(), 'Единственное', 'ws-1', 1);

    registry = removeProject(registry, 'ws-1');

    expect(registry.projects).toHaveLength(0);
    expect(registry.currentProjectId).toBeNull();
    expect(currentProject(registry)).toBeNull();
  });

  it('применяет операцию вкладок к выбранному проекту, не задевая другие', () => {
    let registry = addProject(emptyRegistry(), 'Первое', 'ws-1', 1);
    registry = addProject(registry, 'Второе', 'ws-2', 2);

    registry = updateProjectTabs(registry, 'ws-1', (state) =>
      openBook(state, { path: '/lib/book-1.epub', title: 'Книга' }),
    );

    expect(registry.projects[0].tabs).toHaveLength(1);
    expect(registry.projects[1].tabs).toHaveLength(0);
  });

  it('без текущего проекта ничего не создаёт и не меняет', () => {
    const registry = updateCurrentProjectTabs(emptyRegistry(), (state) =>
      openBook(state, { path: '/lib/book-1.epub', title: 'Книга' }),
    );

    expect(registry).toEqual(emptyRegistry());
  });

  it('возвращает вкладки текущего проекта и сбрасывает текущий при удалении', () => {
    let registry = addProject(emptyRegistry(), 'Первое', 'ws-1', 1);
    registry = updateProjectTabs(registry, 'ws-1', (state) =>
      openBook(state, { path: '/lib/book-1.epub', title: 'Книга' }),
    );

    expect(currentProject(registry)?.tabs).toHaveLength(1);

    const empty = removeProject(registry, 'ws-1');
    expect(currentProject(empty)).toBeNull();
    expect(empty.projects).toHaveLength(0);
  });

  it('не открывает проект при запуске, пока настройка выключена', () => {
    const registry = normalizeRegistry({
      projects: [{ id: 'ws-1', name: 'Первое' }],
      active_project_id: 'ws-1',
    });

    expect(registry.currentProjectId).toBeNull();
  });

  it('восстанавливает текущий проект по настройке «открывать последний»', () => {
    const registry = normalizeRegistry(
      {
        projects: [
          {
            id: 'ws-1',
            name: 'Первое',
            tabs: [{ id: 't1', path: '/lib/book-1.epub', title: 'Книга' }],
          },
        ],
        active_project_id: 'ws-1',
      },
      { openLastProject: true },
    );

    expect(registry.projects).toHaveLength(1);
    expect(registry.projects[0].tabs[0].path).toBe('/lib/book-1.epub');
    expect(registry.projects[0].tabs[0].zoom).toBe(100);
    // По настройке приложение открывается сразу в сохранённом проекте.
    expect(registry.currentProjectId).toBe('ws-1');
  });

  it('отбрасывает указатель на удалённый проект при нормализации', () => {
    const registry = normalizeRegistry({
      projects: [{ id: 'ws-2', name: 'Второе' }],
      active_project_id: 'ws-1',
    });

    expect(registry.currentProjectId).toBeNull();
  });

  it('отбрасывает проекты без идентификатора при нормализации', () => {
    const registry = normalizeRegistry({
      projects: [{ name: 'Без ид' }, { id: 'ws-2', name: 'Второе' }],
    });

    expect(registry.projects).toHaveLength(1);
    expect(registry.projects[0].id).toBe('ws-2');
    expect(registry.currentProjectId).toBeNull();
  });

  it('сериализует реестр в контракт ядра (snake_case)', () => {
    let registry = createProject(emptyRegistry(), 'Исследование');
    const projectId = registry.currentProjectId as string;
    registry = updateCurrentProjectTabs(registry, (state) =>
      openBook(state, { path: '/lib/book-1.epub', title: 'Книга', format: 'epub' }),
    );

    const serialized = serializeRegistry(registry) as {
      active_project_id: string;
      projects: Array<Record<string, unknown>>;
    };

    expect(serialized.active_project_id).toBe(projectId);
    const project = serialized.projects[0];
    expect(project.created_at_millis).toEqual(expect.any(Number));
    const tabs = project.tabs as Array<Record<string, unknown>>;
    expect(tabs[0].path).toBe('/lib/book-1.epub');
    expect(tabs[0].activeTabId).toBeUndefined();
    expect(project.active_tab_id).toEqual(expect.any(String));
    expect(project.activeTabId).toBeUndefined();
  });

  it('сериализованный реестр читается нормализацией без потерь', () => {
    let registry = addProject(emptyRegistry(), 'Исследование', 'ws-1', 42);
    registry = updateProjectTabs(registry, 'ws-1', (state) =>
      openBook(state, { path: '/lib/book-1.epub', title: 'Книга' }),
    );

    const roundtrip = normalizeRegistry(serializeRegistry(registry), { openLastProject: true });

    expect(roundtrip.projects[0].createdAtMillis).toBe(42);
    expect(roundtrip.projects[0].tabs[0].path).toBe('/lib/book-1.epub');
    // Указатель текущего проекта переживает запись и чтение.
    expect(roundtrip.currentProjectId).toBe('ws-1');
  });

  it('сохраняет оформление вкладки в реестре и при круговом чтении', () => {
    let registry = addProject(emptyRegistry(), 'Исследование', 'ws-1', 42);
    registry = updateProjectTabs(registry, 'ws-1', (state) => {
      const opened = openBook(state, { path: '/lib/book-1.epub', title: 'Книга' });
      return updateTab(opened, opened.activeTabId ?? '', {
        name: 'Черновик',
        description: 'сравнение глав',
        icon: 'star',
        color: 'blue',
      });
    });

    const roundtrip = normalizeRegistry(serializeRegistry(registry));
    const tab = roundtrip.projects[0].tabs[0];

    expect(tab.name).toBe('Черновик');
    expect(tab.description).toBe('сравнение глав');
    expect(tab.icon).toBe('star');
    expect(tab.color).toBe('blue');
  });

  it('хранит все проекты набора, поднимая свежий в начало', () => {
    let registry = addProject(emptyRegistry(), 'Первое', 'ws-1', 1);
    registry = addProject(registry, 'Второе', 'ws-2', 2);
    registry = rememberSetProject(registry, 'ns-1', 'ws-1');
    registry = rememberSetProject(registry, 'ns-1', 'ws-2');

    expect(projectsOfSet(registry, 'ns-1')).toEqual(['ws-2', 'ws-1']);

    // Повтор того же проекта ничего не меняет и не дублирует его.
    const repeated = rememberSetProject(registry, 'ns-1', 'ws-2');
    expect(repeated).toBe(registry);
    expect(projectsOfSet(repeated, 'ns-1')).toEqual(['ws-2', 'ws-1']);
  });

  it('убирает удалённый проект из истории наборов', () => {
    let registry = addProject(emptyRegistry(), 'Первое', 'ws-1', 1);
    registry = addProject(registry, 'Второе', 'ws-2', 2);
    registry = rememberSetProject(registry, 'ns-1', 'ws-2');
    registry = rememberSetProject(registry, 'ns-1', 'ws-1');

    registry = removeProject(registry, 'ws-2');

    expect(projectsOfSet(registry, 'ns-1')).toEqual(['ws-1']);
  });

  it('нормализует историю наборов и сериализует её', () => {
    const registry = normalizeRegistry({
      projects: [{ id: 'ws-1', name: 'Первое' }],
      note_set_projects: {
        ' ns-1 ': ['ws-1', ' ws-1 ', '', 'ws-2'],
        'ns-2': [],
      },
    });

    expect(projectsOfSet(registry, 'ns-1')).toEqual(['ws-1', 'ws-2']);
    expect(projectsOfSet(registry, 'ns-2')).toEqual([]);

    const serialized = serializeRegistry(registry) as {
      note_set_projects: Record<string, string[]>;
    };
    expect(serialized.note_set_projects['ns-1']).toEqual(['ws-1', 'ws-2']);
  });

  it('применяет оформление и снимает его сбросом', () => {
    let registry = addProject(emptyRegistry(), 'Первое', 'ws-1', 1);

    registry = applyProjectAppearance(registry, 'ws-1', {
      description: '  Про чтение  ',
      icon: 'star',
      color: 'blue',
    });
    const decorated = registry.projects[0];
    expect(decorated.description).toBe('Про чтение');
    expect(decorated.icon).toBe('star');
    expect(decorated.color).toBe('blue');

    // Неизвестные значения отбрасываются, а не сохраняются как есть. На границе
    // с ядром они приходят строками, поэтому проверка идёт через приведение.
    registry = applyProjectAppearance(registry, 'ws-1', {
      icon: 'not-an-icon' as never,
      color: 'black' as never,
    });
    expect(registry.projects[0].icon).toBeUndefined();
    expect(registry.projects[0].color).toBeUndefined();

    registry = applyProjectAppearance(registry, 'ws-1', { description: undefined });
    expect(registry.projects[0].description).toBeUndefined();
  });

  it('сохраняет оформление проекта в контракте ядра и читает обратно', () => {
    let registry = addProject(emptyRegistry(), 'Первое', 'ws-1', 1);
    registry = applyProjectAppearance(registry, 'ws-1', {
      description: 'Описание',
      icon: 'star',
      color: 'blue',
    });

    const serialized = serializeRegistry(registry) as {
      projects: Array<Record<string, unknown>>;
    };
    expect(serialized.projects[0]).toMatchObject({
      description: 'Описание',
      icon: 'star',
      color: 'blue',
    });

    const roundtrip = normalizeRegistry(serialized);
    expect(roundtrip.projects[0]).toMatchObject({
      description: 'Описание',
      icon: 'star',
      color: 'blue',
    });
  });
});

describe('раскладка областей чтения', () => {
  it('хранит выбранную раскладку и стирает обычную', () => {
    const registry = addProject(emptyRegistry(), 'Проект', 'p1', 1);

    const columns = setProjectLayout(registry, 'p1', 'columns');
    expect(columns.projects[0].layout).toBe('columns');

    const serialized = serializeRegistry(columns) as {
      projects: Array<Record<string, unknown>>;
    };
    expect(serialized.projects[0].layout).toBe('columns');
    expect(normalizeRegistry(serialized).projects[0].layout).toBe('columns');

    const single = setProjectLayout(columns, 'p1', 'single');
    expect(single.projects[0].layout).toBeUndefined();
    expect(
      (serializeRegistry(single) as { projects: Array<Record<string, unknown>> }).projects[0]
        .layout,
    ).toBeUndefined();
  });

  it('неизвестная раскладка читается как одна область', () => {
    const registry = normalizeRegistry({
      projects: [{ id: 'p1', name: 'Проект', layout: 'spiral', tabs: [] }],
    });

    expect(registry.projects[0].layout).toBeUndefined();
  });

  it('не меняет чужой проект', () => {
    const registry = addProject(addProject(emptyRegistry(), 'Первый', 'p1', 1), 'Второй', 'p2', 2);

    const next = setProjectLayout(registry, 'p2', 'rows');

    expect(next.projects.find((item) => item.id === 'p1')?.layout).toBeUndefined();
    expect(next.projects.find((item) => item.id === 'p2')?.layout).toBe('rows');
  });
});

describe('состав областей раскладки', () => {
  /** Проект с тремя вкладками: активная — первая. */
  function threeTabs() {
    const registry = addProject(emptyRegistry(), 'Проект', 'p1', 1);
    return updateProjectTabs(registry, 'p1', (state) => ({
      tabs: state.tabs.concat(
        ['a', 'b', 'c'].map((id) => ({
          id,
          path: `/lib/${id}.epub`,
          title: `Книга ${id}`,
          format: 'epub',
          zoom: 100,
          position: 0,
          mode: 'scroll',
        })),
      ),
      activeTabId: state.tabs.length === 0 ? 'a' : state.activeTabId,
    }));
  }

  it('переход к разделённой раскладке оставляет активную вкладку', () => {
    const registry = threeTabs();

    const columns = setProjectLayout(registry, 'p1', 'columns');

    expect(columns.projects[0].layout).toBe('columns');
    expect(columns.projects[0].paneTabIds).toEqual(['a']);
  });

  it('добавляет вкладку рядом с опорной и делает её активной', () => {
    const registry = setProjectLayout(threeTabs(), 'p1', 'columns');

    const added = addProjectPane(registry, 'p1', 'c', 'after', 3);

    expect(added.projects[0].paneTabIds).toEqual(['a', 'c']);
    expect(added.projects[0].activeTabId).toBe('c');
  });

  it('добавляет вкладку слева от опорной', () => {
    const registry = addProjectPane(
      setProjectLayout(threeTabs(), 'p1', 'rows'),
      'p1',
      'b',
      'before',
      3,
    );

    expect(registry.projects[0].paneTabIds).toEqual(['b', 'a']);
  });

  it('не добавляет область сверх предела', () => {
    let registry = setProjectLayout(threeTabs(), 'p1', 'columns');
    registry = addProjectPane(registry, 'p1', 'b', 'after', 2);

    // Состав уже в пределе: новая вкладка в раскладку не встаёт.
    const next = addProjectPane(registry, 'p1', 'c', 'after', 2);

    expect(next.projects[0].paneTabIds).toEqual(['a', 'b']);
    expect(next.projects[0].activeTabId).toBe('b');
  });

  it('убирает вкладку из раскладки, не закрывая её', () => {
    let registry = setProjectLayout(threeTabs(), 'p1', 'columns');
    registry = addProjectPane(registry, 'p1', 'b', 'after', 3);
    registry = addProjectPane(registry, 'p1', 'c', 'after', 3);

    const next = removeProjectPane(registry, 'p1', 'b');

    expect(next.projects[0].paneTabIds).toEqual(['a', 'c']);
    expect(next.projects[0].tabs.map((tab) => tab.id)).toEqual(['a', 'b', 'c']);
  });

  it('последняя оставшаяся область возвращает одиночный режим', () => {
    const registry = addProjectPane(
      setProjectLayout(threeTabs(), 'p1', 'columns'),
      'p1',
      'b',
      'after',
      3,
    );

    const next = removeProjectPane(registry, 'p1', 'b');

    expect(next.projects[0].layout).toBeUndefined();
    expect(next.projects[0].paneTabIds).toBeUndefined();
  });

  it('состав областей переживает сохранение и читается только по своим вкладкам', () => {
    const registry = addProjectPane(
      setProjectLayout(threeTabs(), 'p1', 'columns'),
      'p1',
      'b',
      'after',
      3,
    );

    const serialized = serializeRegistry(registry) as {
      projects: Array<Record<string, unknown>>;
    };
    expect(serialized.projects[0].pane_tab_ids).toEqual(['a', 'b']);

    const restored = normalizeRegistry({
      projects: [
        {
          ...serialized.projects[0],
          pane_tab_ids: ['a', 'чужой', 'b', 'a'],
        },
      ],
    });
    expect(restored.projects[0].paneTabIds).toEqual(['a', 'b']);
  });
});
