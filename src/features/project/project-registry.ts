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

export interface ProjectRecord {
  id: string;
  name: string;
  createdAtMillis: number;
  openedAtMillis: number;
  tabs: ProjectTab[];
  activeTabId: string | null;
  layout?: ProjectLayout;
  paneTabIds?: string[];
  description?: string;
  icon?: ProjectIcon;
  color?: ProjectColor;
}

export interface ProjectAppearancePatch {
  description?: string;
  icon?: ProjectIcon;
  color?: ProjectColor;
}

export interface ProjectRegistry {
  projects: ProjectRecord[];
  currentProjectId: string | null;
  noteSetProjects: Record<string, string[]>;
}

export function defaultProjectName(): string {
  return t('app.project.defaultName');
}

let sequence = 0;

export function newProjectId(): string {
  sequence += 1;
  return `ws-${Date.now().toString(36)}-${sequence}`;
}

export function emptyRegistry(): ProjectRegistry {
  return { projects: [], currentProjectId: null, noteSetProjects: {} };
}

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

interface NormalizeRegistryOptions {
  openLastProject?: boolean;
}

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
      const layout = normalizeProjectLayout(entry.layout);
      if (layout !== DEFAULT_PROJECT_LAYOUT) {
        project.layout = layout;
        const paneTabIds = normalizePaneTabIds(entry.pane_tab_ids, project.tabs);
        if (paneTabIds.length > 0) {
          project.paneTabIds = paneTabIds;
        }
      }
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

export function currentProject(registry: ProjectRegistry): ProjectRecord | null {
  return registry.projects.find((item) => item.id === registry.currentProjectId) ?? null;
}

export function createProject(registry: ProjectRegistry, name: string): ProjectRegistry {
  return addProject(registry, name, newProjectId(), Date.now());
}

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

function compositionOf(project: ProjectRecord): PaneComposition {
  return {
    tabs: project.tabs,
    activeTabId: project.activeTabId,
    layout: normalizeProjectLayout(project.layout),
    paneTabIds: project.paneTabIds,
  };
}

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

export function projectPanes(project: ProjectRecord, limit: number): ProjectTab[] {
  return visiblePanes(compositionOf(project), limit);
}

export function selectProject(registry: ProjectRegistry, id: string): ProjectRegistry {
  const selected = registry.projects.find((item) => item.id === id);
  if (!selected) {
    return registry;
  }
  const openedAtMillis = Date.now();
  return {
    ...registry,
    currentProjectId: id,
    projects: [selected, ...registry.projects.filter((item) => item.id !== id)].map((item) =>
      item.id === id ? { ...item, openedAtMillis } : item,
    ),
  };
}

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

export function removeProject(registry: ProjectRegistry, id: string): ProjectRegistry {
  if (!registry.projects.some((item) => item.id === id)) {
    return registry;
  }
  const projects = registry.projects.filter((item) => item.id !== id);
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

export function projectsOfSet(registry: ProjectRegistry, setId: string): string[] {
  return registry.noteSetProjects[setId] ?? [];
}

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

export type { BookRef };
