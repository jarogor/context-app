import { TAB_ICON_NAMES } from '@context/ui';
import { NOTE_COLORS, type NoteColor } from '../notes/model';

export type TabIconName = (typeof TAB_ICON_NAMES)[number];

export type TabColor = NoteColor;

export const TAB_COLORS = NOTE_COLORS;

export interface BookRef {
  path: string;
  title: string;
  format?: string;
}

export interface ProjectTab {
  id: string;
  path: string;
  title: string;
  format: string;
  zoom: number;
  position: number;
  mode: string;
  name?: string;
  description?: string;
  icon?: TabIconName;
  color?: TabColor;
  noteSetId?: string;
}

export interface TabAppearancePatch {
  name?: string;
  description?: string;
  icon?: string;
  color?: TabColor;
}

export type ProjectLayout = 'single' | 'columns' | 'rows';

export const PROJECT_LAYOUTS: readonly ProjectLayout[] = ['single', 'columns', 'rows'] as const;

export const DEFAULT_PROJECT_LAYOUT: ProjectLayout = 'single';

export function normalizeProjectLayout(value: unknown): ProjectLayout {
  const candidate = String(value ?? '').trim();
  return (PROJECT_LAYOUTS as readonly string[]).includes(candidate)
    ? (candidate as ProjectLayout)
    : DEFAULT_PROJECT_LAYOUT;
}

export const MIN_PANE_LIMIT = 2;

export const MAX_PANE_LIMIT = 10;

export const DEFAULT_PANE_LIMIT = 3;

export function normalizePaneLimit(value: unknown): number {
  const number = Math.trunc(Number(value));
  if (!Number.isFinite(number)) {
    return DEFAULT_PANE_LIMIT;
  }
  return Math.min(MAX_PANE_LIMIT, Math.max(MIN_PANE_LIMIT, number));
}

export type PaneDirection = 'before' | 'after';

export function normalizePaneTabIds(value: unknown, tabs: readonly ProjectTab[]): string[] {
  const raw = Array.isArray(value) ? value : [];
  const known = new Set(tabs.map((tab) => tab.id));
  const ids: string[] = [];
  for (const item of raw) {
    const id = String(item ?? '').trim();
    if (id && known.has(id) && !ids.includes(id)) {
      ids.push(id);
    }
  }
  return ids.slice(0, MAX_PANE_LIMIT);
}

export interface PaneComposition {
  tabs: readonly ProjectTab[];
  activeTabId: string | null;
  layout: ProjectLayout;
  paneTabIds?: readonly string[];
}

export interface PaneChange {
  layout: ProjectLayout;
  paneTabIds: string[];
  activeTabId: string | null;
}

export function visiblePanes(state: PaneComposition, limit: number): ProjectTab[] {
  const active = state.tabs.find((tab) => tab.id === state.activeTabId) ?? null;
  if (state.layout === 'single') {
    return active ? [active] : [];
  }
  const ids = normalizePaneTabIds(state.paneTabIds, state.tabs);
  if (active && !ids.includes(active.id)) {
    if (ids.length === 0 || ids.length < normalizePaneLimit(limit)) {
      ids.push(active.id);
    } else {
      ids[ids.length - 1] = active.id;
    }
  }
  const byId = new Map(state.tabs.map((tab) => [tab.id, tab]));
  return ids.flatMap((id) => {
    const tab = byId.get(id);
    return tab ? [tab] : [];
  });
}

export function addPane(
  state: PaneComposition,
  tabId: string,
  direction: PaneDirection,
  limit: number,
): PaneChange {
  const layout = state.layout === 'single' ? 'columns' : state.layout;
  const ids = normalizePaneTabIds(state.paneTabIds, state.tabs);
  if (state.activeTabId !== null && !ids.includes(state.activeTabId)) {
    if (ids.length < normalizePaneLimit(limit)) {
      ids.push(state.activeTabId);
    } else if (ids.length > 0) {
      ids[ids.length - 1] = state.activeTabId;
    }
  }
  if (!state.tabs.some((tab) => tab.id === tabId)) {
    return { layout: state.layout, paneTabIds: ids, activeTabId: state.activeTabId };
  }
  if (ids.includes(tabId)) {
    return { layout, paneTabIds: ids, activeTabId: tabId };
  }
  if (ids.length >= normalizePaneLimit(limit)) {
    return { layout, paneTabIds: ids, activeTabId: state.activeTabId };
  }
  const anchor = state.activeTabId !== null ? ids.indexOf(state.activeTabId) : -1;
  const at = direction === 'before' ? Math.max(0, anchor) : anchor + 1;
  ids.splice(at, 0, tabId);
  return { layout, paneTabIds: ids, activeTabId: tabId };
}

export function removePane(state: PaneComposition, tabId: string): PaneChange {
  const ids = normalizePaneTabIds(state.paneTabIds, state.tabs);
  const index = ids.indexOf(tabId);
  const rest = ids.filter((id) => id !== tabId);
  const layout = rest.length < MIN_PANE_LIMIT ? DEFAULT_PROJECT_LAYOUT : state.layout;
  let activeTabId = state.activeTabId;
  if (activeTabId === tabId || (activeTabId !== null && !rest.includes(activeTabId))) {
    activeTabId = rest[Math.min(index, rest.length - 1)] ?? activeTabId;
  }
  return {
    layout,
    paneTabIds: rest.length < MIN_PANE_LIMIT ? [] : rest,
    activeTabId,
  };
}

export function setPaneLayout(state: PaneComposition, layout: ProjectLayout): PaneChange {
  if (layout === DEFAULT_PROJECT_LAYOUT) {
    return {
      layout: DEFAULT_PROJECT_LAYOUT,
      paneTabIds: [],
      activeTabId: state.activeTabId,
    };
  }
  const ids = normalizePaneTabIds(state.paneTabIds, state.tabs);
  if (ids.length === 0 && state.activeTabId !== null) {
    ids.push(state.activeTabId);
  }
  return { layout, paneTabIds: ids, activeTabId: state.activeTabId };
}

export function activatePane(state: PaneComposition, tabId: string, limit: number): PaneChange {
  const ids = normalizePaneTabIds(state.paneTabIds, state.tabs);
  if (state.layout === 'single' || ids.length === 0) {
    return { layout: state.layout, paneTabIds: ids, activeTabId: tabId };
  }
  if (ids.includes(tabId)) {
    return { layout: state.layout, paneTabIds: ids, activeTabId: tabId };
  }
  const activeIndex = state.activeTabId !== null ? ids.indexOf(state.activeTabId) : -1;
  if (ids.length < normalizePaneLimit(limit)) {
    ids.push(tabId);
  } else {
    ids[activeIndex >= 0 ? activeIndex : ids.length - 1] = tabId;
  }
  return { layout: state.layout, paneTabIds: ids, activeTabId: tabId };
}

export interface ProjectState {
  tabs: ProjectTab[];
  activeTabId: string | null;
}

export type OpenAvailability = 'available' | 'limit-reached' | 'over-limit';

export const DEFAULT_OPEN_TABS_LIMIT = 50;

export function normalizeOpenTabsLimit(limit: unknown): number {
  const value = Math.trunc(Number(limit));
  if (!Number.isFinite(value)) {
    return DEFAULT_OPEN_TABS_LIMIT;
  }
  return Math.max(1, value);
}

export function openAvailability(tabCount: number, limit: number): OpenAvailability {
  const normalized = normalizeOpenTabsLimit(limit);
  if (tabCount > normalized) {
    return 'over-limit';
  }
  return tabCount === normalized ? 'limit-reached' : 'available';
}

let sequence = 0;

export function normalizeTabColor(value: unknown): TabColor | undefined {
  const candidate = String(value ?? '').trim();
  return (TAB_COLORS as readonly string[]).includes(candidate)
    ? (candidate as TabColor)
    : undefined;
}

export function normalizeTabIcon(value: unknown): TabIconName | undefined {
  const candidate = String(value ?? '').trim();
  return (TAB_ICON_NAMES as readonly string[]).includes(candidate)
    ? (candidate as TabIconName)
    : undefined;
}

function optionalText(value: unknown): string | undefined {
  const text = String(value ?? '').trim();
  return text ? text : undefined;
}

export function newTabId(): string {
  sequence += 1;
  return `tab-${Date.now().toString(36)}-${sequence}`;
}

export function emptyProject(): ProjectState {
  return { tabs: [], activeTabId: null };
}

function normalizeTab(item: unknown): ProjectTab {
  const tab = (item ?? {}) as Record<string, unknown>;
  const base: ProjectTab = {
    id: String(tab.id ?? newTabId()),
    path: String(tab.path ?? tab.book_id ?? ''),
    title: String(tab.title ?? ''),
    format: String(tab.format ?? ''),
    zoom: Number.isFinite(Number(tab.zoom)) && Number(tab.zoom) > 0 ? Number(tab.zoom) : 100,
    position: Number.isFinite(Number(tab.position)) ? Number(tab.position) : 0,
    mode: String(tab.mode ?? 'scroll'),
  };
  const name = optionalText(tab.name);
  const description = optionalText(tab.description);
  const icon = normalizeTabIcon(tab.icon);
  const color = normalizeTabColor(tab.color);
  if (name !== undefined) {
    base.name = name;
  }
  if (description !== undefined) {
    base.description = description;
  }
  if (icon !== undefined) {
    base.icon = icon;
  }
  if (color !== undefined) {
    base.color = color;
  }
  const noteSetId = optionalText(tab.note_set_id);
  if (noteSetId !== undefined) {
    base.noteSetId = noteSetId;
  }
  return base;
}

export function normalizeProject(value: unknown): ProjectState {
  const record = (value ?? {}) as {
    tabs?: unknown;
    activeTabId?: unknown;
    active_tab_id?: unknown;
  };
  const rawTabs = Array.isArray(record.tabs) ? record.tabs : [];
  const tabs: ProjectTab[] = rawTabs.map(normalizeTab);
  const requested = record.activeTabId ?? record.active_tab_id;
  const activeTabId =
    typeof requested === 'string' && tabs.some((tab) => tab.id === requested)
      ? requested
      : (tabs[0]?.id ?? null);
  return { tabs, activeTabId };
}

export function activeTab(state: ProjectState): ProjectTab | null {
  return state.tabs.find((tab) => tab.id === state.activeTabId) ?? null;
}

export function openBook(state: ProjectState, book: BookRef, limit?: number): ProjectState {
  if (limit !== undefined && openAvailability(state.tabs.length, limit) !== 'available') {
    return state;
  }
  const tab: ProjectTab = {
    id: newTabId(),
    path: book.path,
    title: book.title,
    format: book.format ?? '',
    zoom: 100,
    position: 0,
    mode: 'scroll',
  };
  return { tabs: [...state.tabs, tab], activeTabId: tab.id };
}

export function openOrActivateBook(
  state: ProjectState,
  book: BookRef,
  limit?: number,
): ProjectState {
  const existing = state.tabs.find((tab) => tab.path === book.path);
  if (existing) {
    return activateTab(state, existing.id);
  }
  return openBook(state, book, limit);
}

export function closeTab(state: ProjectState, tabId: string): ProjectState {
  const index = state.tabs.findIndex((tab) => tab.id === tabId);
  if (index < 0) {
    return state;
  }
  const tabs = state.tabs.filter((tab) => tab.id !== tabId);
  if (state.activeTabId !== tabId) {
    return { tabs, activeTabId: state.activeTabId };
  }
  const neighbor = tabs[Math.min(index, tabs.length - 1)] ?? null;
  return { tabs, activeTabId: neighbor?.id ?? null };
}

export function activateTab(state: ProjectState, tabId: string): ProjectState {
  if (!state.tabs.some((tab) => tab.id === tabId)) {
    return state;
  }
  return { ...state, activeTabId: tabId };
}

export function duplicateTab(state: ProjectState, tabId: string, limit?: number): ProjectState {
  const index = state.tabs.findIndex((tab) => tab.id === tabId);
  if (index < 0) {
    return state;
  }
  if (limit !== undefined && openAvailability(state.tabs.length, limit) !== 'available') {
    return state;
  }
  const copy: ProjectTab = { ...state.tabs[index], id: newTabId() };
  const tabs = [...state.tabs];
  tabs.splice(index + 1, 0, copy);
  return { tabs, activeTabId: copy.id };
}

export function moveTab(state: ProjectState, tabId: string, toIndex: number): ProjectState {
  const from = state.tabs.findIndex((tab) => tab.id === tabId);
  if (from < 0) {
    return state;
  }
  const target = Math.max(0, Math.min(toIndex, state.tabs.length - 1));
  if (target === from) {
    return state;
  }
  const tabs = [...state.tabs];
  const [moved] = tabs.splice(from, 1);
  tabs.splice(target, 0, moved);
  return { ...state, tabs };
}

export function updateTab(
  state: ProjectState,
  tabId: string,
  patch: Partial<Omit<ProjectTab, 'id'>>,
): ProjectState {
  return {
    ...state,
    tabs: state.tabs.map((tab) => (tab.id === tabId ? { ...tab, ...patch } : tab)),
  };
}

export function replaceTabBook(state: ProjectState, tabId: string, book: BookRef): ProjectState {
  return updateTab(state, tabId, {
    path: book.path,
    title: book.title,
    format: book.format ?? '',
  });
}

export function applyTabAppearance(
  state: ProjectState,
  tabId: string,
  patch: TabAppearancePatch,
): ProjectState {
  const apply = (tab: ProjectTab): ProjectTab => {
    if (tab.id !== tabId) {
      return tab;
    }
    const next = { ...tab };
    if ('name' in patch) {
      const name = optionalText(patch.name);
      if (name === undefined) {
        delete next.name;
      } else {
        next.name = name;
      }
    }
    if ('description' in patch) {
      const description = optionalText(patch.description);
      if (description === undefined) {
        delete next.description;
      } else {
        next.description = description;
      }
    }
    if ('icon' in patch) {
      const icon = normalizeTabIcon(patch.icon);
      if (icon === undefined) {
        delete next.icon;
      } else {
        next.icon = icon;
      }
    }
    if ('color' in patch) {
      const color = normalizeTabColor(patch.color);
      if (color === undefined) {
        delete next.color;
      } else {
        next.color = color;
      }
    }
    return next;
  };
  return { ...state, tabs: state.tabs.map(apply) };
}

export function setTabNoteSet(
  state: ProjectState,
  tabId: string,
  noteSetId: string | undefined,
): ProjectState {
  return {
    ...state,
    tabs: state.tabs.map((tab) => {
      if (tab.id !== tabId) {
        return tab;
      }
      const next = { ...tab };
      if (!noteSetId) {
        delete next.noteSetId;
      } else {
        next.noteSetId = noteSetId;
      }
      return next;
    }),
  };
}

export function serializeTab(tab: ProjectTab): Record<string, unknown> {
  const record: Record<string, unknown> = {
    id: tab.id,
    path: tab.path,
    title: tab.title,
    format: tab.format,
    zoom: tab.zoom,
    position: tab.position,
    mode: tab.mode,
  };
  if (tab.name !== undefined) {
    record.name = tab.name;
  }
  if (tab.description !== undefined) {
    record.description = tab.description;
  }
  if (tab.icon !== undefined) {
    record.icon = tab.icon;
  }
  if (tab.color !== undefined) {
    record.color = tab.color;
  }
  if (tab.noteSetId !== undefined) {
    record.note_set_id = tab.noteSetId;
  }
  return record;
}

export function serializeProject(state: ProjectState): Record<string, unknown> {
  return {
    tabs: state.tabs.map(serializeTab),
    active_tab_id: state.activeTabId,
  };
}
