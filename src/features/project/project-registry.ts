/** Реестр проектов: список именованных проектов и текущий проект.
 *
 * Модуль хранит чистые операции над реестром, независимые от Svelte и IPC.
 * Вкладками управляет `project.ts`; реестр адресует их по проекту, чтобы
 * состояние разных мест не смешивалось.
 *
 * Текущий проект — это тот, чьи вкладки сейчас показаны. Он становится текущим
 * явным действием пользователя (открытие, создание, выбор при открытии книги) и
 * при запуске не выбирается, пока в настройках не включено открытие последнего
 * проекта: иначе пользователь получал бы проект, который не выбирал.
 */

import { t } from '@context/i18n';
import {
  type BookRef,
  type PaneChange,
  type PaneComposition,
  type PaneDirection,
  type ProjectLayout,
  type ProjectState,
  type ProjectTab,
  DEFAULT_PROJECT_LAYOUT,
  addPane,
  activatePane,
  normalizePaneTabIds,
  normalizeProject,
  normalizeProjectLayout,
  removePane,
  serializeProject,
  setPaneLayout,
  visiblePanes,
} from './project';
import {
  normalizeProjectColor,
  normalizeProjectIcon,
  optionalProjectText,
  type ProjectColor,
  type ProjectIcon,
} from './project-appearance';

/** Проект: имя и собственный набор вкладок. */
export interface ProjectRecord {
  /** Идентификатор проекта. */
  id: string;
  /** Человекочитаемое имя проекта. */
  name: string;
  /** Время создания (Unix, мс). */
  createdAtMillis: number;
  /** Время последнего открытия проекта (Unix, мс); 0 — не открывали. */
  openedAtMillis: number;
  /** Вкладки проекта в порядке отображения. */
  tabs: ProjectTab[];
  /** Идентификатор активной вкладки. */
  activeTabId: string | null;
  /** Раскладка областей чтения; отсутствует — одна область. */
  layout?: ProjectLayout;
  /** Вкладки, показанные областями, в порядке показа; отсутствует — порядок вкладок. */
  paneTabIds?: string[];
  /** Пользовательское описание проекта; отсутствует, если не задано. */
  description?: string;
  /** Иконка оформления проекта; отсутствует, если не задана. */
  icon?: ProjectIcon;
  /** Цвет оформления проекта; отсутствует, если не задан. */
  color?: ProjectColor;
}

/** Правка пользовательского оформления проекта.
 *
 * `undefined` в поле означает «снять оформление»: так кнопка сброса очищает все
 * поля сразу. Пустая строка в описании тоже снимает значение.
 */
export interface ProjectAppearancePatch {
  /** Новое описание проекта; `undefined` — снять описание. */
  description?: string;
  /** Новая иконка проекта; `undefined` — снять иконку. */
  icon?: ProjectIcon;
  /** Новый цвет проекта; `undefined` — снять цвет. */
  color?: ProjectColor;
}

/** Реестр проектов. */
export interface ProjectRegistry {
  /** Проекты в порядке отображения. */
  projects: ProjectRecord[];
  /** Идентификатор текущего (открытого) проекта или null. */
  currentProjectId: string | null;
  /** Где открывали наборы заметок: набор → проекты, свежие первыми. */
  noteSetProjects: Record<string, string[]>;
}

/** Имя проекта, создаваемого с пустым именем, на активном языке. */
export function defaultProjectName(): string {
  return t('app.project.defaultName');
}

/** Счётчик для уникальности идентификаторов в пределах сеанса. */
let sequence = 0;

/** Новый идентификатор проекта. */
export function newProjectId(): string {
  sequence += 1;
  return `ws-${Date.now().toString(36)}-${sequence}`;
}

/** Пустой реестр (используется тестами реестра и оболочки). */
export function emptyRegistry(): ProjectRegistry {
  return { projects: [], currentProjectId: null, noteSetProjects: {} };
}

/** История наборов: разбор карты «набор → проекты» с чисткой значений. */
function normalizeNoteSetProjects(value: unknown): Record<string, string[]> {
  const record = (value ?? {}) as Record<string, unknown>;
  const result: Record<string, string[]> = {};
  for (const [rawId, rawPlaces] of Object.entries(record)) {
    const setId = rawId.trim();
    if (!setId || !Array.isArray(rawPlaces)) {
      continue;
    }
    const places: string[] = [];
    for (const item of rawPlaces) {
      const place = String(item ?? '').trim();
      if (place && !places.includes(place)) {
        places.push(place);
      }
    }
    if (places.length > 0) {
      result[setId] = places;
    }
  }
  return result;
}

/** Параметры чтения реестра. */
interface NormalizeRegistryOptions {
  /** Восстанавливать ли текущий проект из файла (настройка «при запуске»). */
  openLastProject?: boolean;
}

/** Приведение загруженного реестра к модели с безопасными значениями.
 *
 * Сохранённый указатель `active_project_id` восстанавливается только по
 * настройке `openLastProject`: по умолчанию проект не открывается, и
 * пользователь выбирает его сам. Указатель на удалённый проект отбрасывается.
 */
export function normalizeRegistry(
  value: unknown,
  options: NormalizeRegistryOptions = {},
): ProjectRegistry {
  const record = (value ?? {}) as { projects?: unknown };
  const rawProjects = Array.isArray(record.projects) ? record.projects : [];
  const projects: ProjectRecord[] = rawProjects
    .map((item) => {
      const entry = (item ?? {}) as Record<string, unknown>;
      const id = String(entry.id ?? '').trim();
      if (!id) {
        return null;
      }
      const tabs = normalizeProject({ tabs: entry.tabs, activeTabId: entry.active_tab_id });
      const project: ProjectRecord = {
        id,
        name: String(entry.name ?? '').trim() || defaultProjectName(),
        createdAtMillis:
          Number.isFinite(Number(entry.created_at_millis)) && Number(entry.created_at_millis) >= 0
            ? Number(entry.created_at_millis)
            : 0,
        openedAtMillis:
          Number.isFinite(Number(entry.opened_at_millis)) && Number(entry.opened_at_millis) >= 0
            ? Number(entry.opened_at_millis)
            : 0,
        tabs: tabs.tabs,
        activeTabId: tabs.activeTabId,
      };
      // Раскладка необязательна: обычная не хранится, неизвестная читается как
      // одна область. Состав областей имеет смысл только у разделённой
      // раскладки: у одной области делить нечего.
      const layout = normalizeProjectLayout(entry.layout);
      if (layout !== DEFAULT_PROJECT_LAYOUT) {
        project.layout = layout;
        const paneTabIds = normalizePaneTabIds(entry.pane_tab_ids, project.tabs);
        if (paneTabIds.length > 0) {
          project.paneTabIds = paneTabIds;
        }
      }
      // Оформление необязательно: неизвестные иконка и цвет отбрасываются, а
      // пустые строки читаются как «не задано».
      const description = optionalProjectText(entry.description);
      const icon = normalizeProjectIcon(entry.icon);
      const color = normalizeProjectColor(entry.color);
      if (description !== undefined) {
        project.description = description;
      }
      if (icon !== undefined) {
        project.icon = icon;
      }
      if (color !== undefined) {
        project.color = color;
      }
      return project;
    })
    .filter((item): item is ProjectRecord => item !== null);

  const storedId = options.openLastProject
    ? String((value as { active_project_id?: unknown } | null)?.active_project_id ?? '')
    : '';
  const current = projects.find((item) => item.id === storedId);

  return {
    projects,
    currentProjectId: current ? current.id : null,
    noteSetProjects: normalizeNoteSetProjects(
      (value as { note_set_projects?: unknown } | null)?.note_set_projects,
    ),
  };
}

/** Текущее (открытое) проект. */
export function currentProject(registry: ProjectRegistry): ProjectRecord | null {
  return registry.projects.find((item) => item.id === registry.currentProjectId) ?? null;
}

/** Создание проекта и перевод текущего проекта на него. */
export function createProject(registry: ProjectRegistry, name: string): ProjectRegistry {
  return addProject(registry, name, newProjectId(), Date.now());
}

/** Добавление проекта с явными идентификатором и временем. */
export function addProject(
  registry: ProjectRegistry,
  name: string,
  id: string,
  createdAtMillis: number,
): ProjectRegistry {
  const project: ProjectRecord = {
    id,
    name: name.trim() || defaultProjectName(),
    createdAtMillis,
    openedAtMillis: createdAtMillis,
    tabs: [],
    activeTabId: null,
  };
  return {
    projects: [...registry.projects, project],
    currentProjectId: project.id,
    noteSetProjects: registry.noteSetProjects,
  };
}

/** Смена раскладки областей чтения проекта.
 *
 * Раскладка и состав областей живут одним действием: переход к «рядом» или
 * «друг под другом» делит текущую область, возврат к одной области забывает
 * состав. Обычная раскладка стирает поля: файл не хранит значение по умолчанию.
 */
export function setProjectLayout(
  registry: ProjectRegistry,
  id: string,
  layout: ProjectLayout,
): ProjectRegistry {
  const next = normalizeProjectLayout(layout);
  if (!registry.projects.some((item) => item.id === id)) {
    return registry;
  }
  return {
    ...registry,
    projects: registry.projects.map((item) =>
      item.id === id ? applyPaneChange(item, setPaneLayout(compositionOf(item), next)) : item,
    ),
  };
}

/** Состав областей проекта для чистых операций. */
function compositionOf(project: ProjectRecord): PaneComposition {
  return {
    tabs: project.tabs,
    activeTabId: project.activeTabId,
    layout: normalizeProjectLayout(project.layout),
    paneTabIds: project.paneTabIds,
  };
}

/** Применение нового состава областей к проекту.
 *
 * Обычная раскладка и пустой состав полей не хранят: файл не шумит данными,
 * которые совпадают с поведением по умолчанию.
 */
function applyPaneChange(project: ProjectRecord, change: PaneChange): ProjectRecord {
  const next: ProjectRecord = { ...project, activeTabId: change.activeTabId };
  delete next.paneTabIds;
  if (change.layout === DEFAULT_PROJECT_LAYOUT) {
    delete next.layout;
    return next;
  }
  next.layout = change.layout;
  const paneTabIds = normalizePaneTabIds(change.paneTabIds, project.tabs);
  if (paneTabIds.length > 0) {
    next.paneTabIds = paneTabIds;
  }
  return next;
}

/** Добавление вкладки областью рядом с опорной. */
export function addProjectPane(
  registry: ProjectRegistry,
  id: string,
  tabId: string,
  direction: PaneDirection,
  limit: number,
): ProjectRegistry {
  return {
    ...registry,
    projects: registry.projects.map((item) =>
      item.id === id
        ? applyPaneChange(item, addPane(compositionOf(item), tabId, direction, limit))
        : item,
    ),
  };
}

/** Удаление вкладки из раскладки: вкладка в проекте остаётся. */
export function removeProjectPane(
  registry: ProjectRegistry,
  id: string,
  tabId: string,
): ProjectRegistry {
  return {
    ...registry,
    projects: registry.projects.map((item) =>
      item.id === id ? applyPaneChange(item, removePane(compositionOf(item), tabId)) : item,
    ),
  };
}

/** Выбор вкладки с сохранением состава областей. */
export function activateProjectPane(
  registry: ProjectRegistry,
  id: string,
  tabId: string,
  limit: number,
): ProjectRegistry {
  return {
    ...registry,
    projects: registry.projects.map((item) =>
      item.id === id
        ? applyPaneChange(item, activatePane(compositionOf(item), tabId, limit))
        : item,
    ),
  };
}

/** Вкладки, которые проект показывает областями. */
export function projectPanes(project: ProjectRecord, limit: number): ProjectTab[] {
  return visiblePanes(compositionOf(project), limit);
}

/** Открытие проекта: перевод текущего проекта и показ его вкладок. */
export function selectProject(registry: ProjectRegistry, id: string): ProjectRegistry {
  const selected = registry.projects.find((item) => item.id === id);
  if (!selected) {
    return registry;
  }
  // Открытие отмечается временем: по нему список показывает последнее
  // открытый проект первым, в том числе после перезапуска.
  const openedAtMillis = Date.now();
  return {
    ...registry,
    currentProjectId: id,
    projects: [selected, ...registry.projects.filter((item) => item.id !== id)].map((item) =>
      item.id === id ? { ...item, openedAtMillis } : item,
    ),
  };
}

/** Переименование проекта; пустое имя отклоняется. */
export function renameProject(
  registry: ProjectRegistry,
  id: string,
  name: string,
): ProjectRegistry {
  const trimmed = name.trim();
  if (!trimmed) {
    return registry;
  }
  return {
    ...registry,
    projects: registry.projects.map((item) => (item.id === id ? { ...item, name: trimmed } : item)),
  };
}

/** Правка пользовательского оформления проекта.
 *
 * `undefined` в поле означает «снять оформление»: так кнопка сброса очищает все
 * поля сразу. Заданное описание очищается от внешних пробелов, пустая строка
 * трактуется как «не задано». Неизвестные иконка и цвет отбрасываются.
 */
export function applyProjectAppearance(
  registry: ProjectRegistry,
  id: string,
  patch: ProjectAppearancePatch,
): ProjectRegistry {
  if (!registry.projects.some((item) => item.id === id)) {
    return registry;
  }
  const apply = (item: ProjectRecord): ProjectRecord => {
    if (item.id !== id) {
      return item;
    }
    const next: ProjectRecord = { ...item };
    if ('description' in patch) {
      const description = optionalProjectText(patch.description);
      if (description === undefined) {
        delete next.description;
      } else {
        next.description = description;
      }
    }
    if ('icon' in patch) {
      const icon = normalizeProjectIcon(patch.icon);
      if (icon === undefined) {
        delete next.icon;
      } else {
        next.icon = icon;
      }
    }
    if ('color' in patch) {
      const color = normalizeProjectColor(patch.color);
      if (color === undefined) {
        delete next.color;
      } else {
        next.color = color;
      }
    }
    return next;
  };
  return { ...registry, projects: registry.projects.map(apply) };
}

/** Удаление проекта вместе с его вкладками.
 *
 * Если удаляется текущий проект, текущего проекта не остаётся: соседний проект не
 * выбирается автоматически — пользователь выбирает его явно.
 */
export function removeProject(registry: ProjectRegistry, id: string): ProjectRegistry {
  if (!registry.projects.some((item) => item.id === id)) {
    return registry;
  }
  const projects = registry.projects.filter((item) => item.id !== id);
  // Проект удалён — убираем его и из истории наборов.
  const noteSetProjects: Record<string, string[]> = {};
  for (const [setId, places] of Object.entries(registry.noteSetProjects)) {
    const rest = places.filter((place) => place !== id);
    if (rest.length > 0) {
      noteSetProjects[setId] = rest;
    }
  }
  if (registry.currentProjectId !== id) {
    return { projects, currentProjectId: registry.currentProjectId, noteSetProjects };
  }
  return { projects, currentProjectId: null, noteSetProjects };
}

/** Применение операции над вкладками к выбранному проекту. */
export function updateProjectTabs(
  registry: ProjectRegistry,
  id: string,
  reduce: (state: ProjectState) => ProjectState,
): ProjectRegistry {
  return {
    ...registry,
    projects: registry.projects.map((item) =>
      item.id === id
        ? { ...item, ...reduce({ tabs: item.tabs, activeTabId: item.activeTabId }) }
        : item,
    ),
  };
}

/** Применение операции над вкладками к текущему проекту.
 *
 * Если текущего проекта нет, реестр не меняется: операции с вкладками возможны
 * только внутри открытого проекта.
 */
export function updateCurrentProjectTabs(
  registry: ProjectRegistry,
  reduce: (state: ProjectState) => ProjectState,
): ProjectRegistry {
  const current = currentProject(registry);
  if (!current) {
    return registry;
  }
  return updateProjectTabs(registry, current.id, reduce);
}

/** Где открывали набор: идентификаторы мест, свежие первыми. */
export function projectsOfSet(registry: ProjectRegistry, setId: string): string[] {
  return registry.noteSetProjects[setId] ?? [];
}

/** Запоминание проекта, в котором открыли набор: проект поднимается в начало. */
export function rememberSetProject(
  registry: ProjectRegistry,
  setId: string,
  projectId: string,
): ProjectRegistry {
  const trimmedSet = setId.trim();
  const trimmedProject = projectId.trim();
  if (!trimmedSet || !trimmedProject) {
    return registry;
  }
  const places = registry.noteSetProjects[trimmedSet] ?? [];
  if (places[0] === trimmedProject) {
    return registry;
  }
  return {
    ...registry,
    noteSetProjects: {
      ...registry.noteSetProjects,
      [trimmedSet]: [trimmedProject, ...places.filter((place) => place !== trimmedProject)],
    },
  };
}

/** Сериализация реестра к контракту ядра (`snake_case`).
 *
 * Модель оболочки использует camelCase, а ядро ожидает `snake_case`;
 * сериализация на границе IPC не даёт полям теряться при сохранении.
 */
export function serializeRegistry(registry: ProjectRegistry): Record<string, unknown> {
  return {
    projects: registry.projects.map((project) => ({
      id: project.id,
      name: project.name,
      created_at_millis: project.createdAtMillis,
      opened_at_millis: project.openedAtMillis,
      ...(project.description !== undefined ? { description: project.description } : {}),
      ...(project.icon !== undefined ? { icon: project.icon } : {}),
      ...(project.color !== undefined ? { color: project.color } : {}),
      ...(project.layout !== undefined ? { layout: project.layout } : {}),
      ...(project.paneTabIds !== undefined && project.paneTabIds.length > 0
        ? { pane_tab_ids: project.paneTabIds }
        : {}),
      ...serializeProject({ tabs: project.tabs, activeTabId: project.activeTabId }),
    })),
    active_project_id: registry.currentProjectId,
    note_set_projects: registry.noteSetProjects,
  };
}

/** Тип книги для открытия вкладки в текущем проекте. */
export type { BookRef };
