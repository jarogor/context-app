import type { NormalizedDeclaration } from '../settings/settings';
import { loadSettingsUi } from '../settings/settings';
import {
  applyAppReaderFont,
  applyAppReaderTheme,
  applyAppThemeTracked,
  loadReaderFont,
  loadReaderTheme,
  loadThemePreference,
  persistBootAppearance,
} from '../appearance/theme';
import { applyAppLocale, loadInterfaceLocale } from '../appearance/locale';
import { DEFAULT_LOCALE, type Locale } from '@context/i18n';
import {
  DEFAULT_INTERFACE_MODE,
  DEFAULT_INTERFACE_SCALE,
  applyInterfaceMode,
  applyInterfaceScale,
  loadInterfaceMode,
  loadInterfaceScale,
  type InterfaceMode,
} from '../appearance/interface-mode';
import { modeForWidth, NARROW_MAX_WIDTH } from '../../shared/breakpoints';
import {
  DEFAULT_READER_FONT,
  DEFAULT_READER_THEME,
  type ReaderFontId,
  type ReaderThemeId,
  type ThemePreference,
} from '@context/ui';
import {
  loadActivationPending,
  loadStoreCatalog,
  type PluginEntry,
  type Store,
} from '../store/plugin-store';
import { DEFAULT_OPEN_TABS_LIMIT, DEFAULT_PANE_LIMIT } from '../project/project';
import { loadOpenTabsLimit } from '../project/open-tabs-limit';
import { loadPaneLimit } from '../project/pane-limit';
import { loadOpenLastProject } from '../project/open-last-project';
import { loadCovers } from '../library/covers';
import { loadUpdateStatus, type UpdateBootstrap } from '../update/update';
import { invokeCommand } from '../../shared/app-bridge';
import { activeLibrary } from '../../shared/base-plugin';

export interface ActiveLibrary {
  provider_name?: string;
  path?: string;
}

export interface BootstrapState {
  registry: unknown;
  activeLibrary: ActiveLibrary | null;
  appearance: AppearanceBootstrap;
  settings: SettingsBootstrap;
  store: StoreBootstrap;
  openTabsLimit: number;
  paneLimit: number;
  openLastProject: boolean;
  update: UpdateBootstrap;
}

export interface AppearanceBootstrap {
  theme: ThemePreference;
  readerTheme: ReaderThemeId;
  readerFont: ReaderFontId;
  locale: Locale;
  interfaceMode: InterfaceMode;
  interfaceScale: number;
}

export interface SettingsBootstrap {
  declarations: NormalizedDeclaration[];
  error: string;
}

export interface StoreBootstrap {
  plugins: PluginEntry[];
  stores: Store[];
  activationPending: boolean;
  error: string;
}

export async function loadBootstrap(): Promise<BootstrapState> {
  const [
    registry,
    library,
    appearance,
    settings,
    store,
    openTabsLimit,
    paneLimit,
    openLastProject,
    update,
  ] = await Promise.all([
    invokeCommand('get_projects', {}),
    loadActiveLibrary(),
    applyAppearance(),
    loadSettingsBootstrap(),
    loadStoreBootstrap(),
    loadOpenTabsLimit().catch(() => DEFAULT_OPEN_TABS_LIMIT),
    loadPaneLimit().catch(() => DEFAULT_PANE_LIMIT),
    loadOpenLastProject(),
    loadUpdateBootstrap(),
  ]);
  void loadProjectCovers(registry).catch(() => {});
  return {
    registry,
    activeLibrary: library,
    appearance,
    settings,
    store,
    openTabsLimit,
    paneLimit,
    openLastProject,
    update,
  };
}

function projectBookPaths(registry: unknown): string[] {
  const record = (registry ?? {}) as { projects?: unknown };
  const projects = Array.isArray(record.projects) ? record.projects : [];
  const paths: string[] = [];
  for (const item of projects) {
    const tabs = (item as { tabs?: unknown })?.tabs;
    if (!Array.isArray(tabs)) {
      continue;
    }
    for (const tab of tabs) {
      const path = String((tab as { path?: unknown })?.path ?? '').trim();
      if (path && !paths.includes(path)) {
        paths.push(path);
      }
    }
  }
  return paths;
}

async function loadProjectCovers(registry: unknown): Promise<void> {
  await loadCovers(projectBookPaths(registry));
}

async function applyAppearance(): Promise<AppearanceBootstrap> {
  const [theme, readerTheme, readerFont, locale, interfaceMode, interfaceScale] = await Promise.all(
    [
      loadThemePreference().catch(() => 'system' as ThemePreference),
      loadReaderTheme().catch(() => DEFAULT_READER_THEME),
      loadReaderFont().catch(() => DEFAULT_READER_FONT),
      loadInterfaceLocale().catch(() => DEFAULT_LOCALE),
      loadInterfaceMode().catch(() => DEFAULT_INTERFACE_MODE),
      loadInterfaceScale().catch(() => DEFAULT_INTERFACE_SCALE),
    ],
  );
  applyAppThemeTracked(theme);
  applyAppReaderTheme(readerTheme);
  applyAppReaderFont(readerFont);
  applyAppLocale(locale);
  const narrow =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(NARROW_MAX_WIDTH).matches
      : false;
  applyInterfaceMode(interfaceMode === 'auto' ? modeForWidth(narrow) : interfaceMode);
  applyInterfaceScale(interfaceScale);
  persistBootAppearance({ theme });
  return { theme, readerTheme, readerFont, locale, interfaceMode, interfaceScale };
}

async function loadSettingsBootstrap(): Promise<SettingsBootstrap> {
  try {
    return await loadSettingsUi();
  } catch (error) {
    return { declarations: [], error: String(error) };
  }
}

async function loadStoreBootstrap(): Promise<StoreBootstrap> {
  let plugins: PluginEntry[] = [];
  let stores: Store[] = [];
  let activationPending = false;
  let error = '';
  try {
    const catalog = await loadStoreCatalog();
    plugins = catalog.plugins;
    stores = catalog.stores;
  } catch (cause) {
    error = String(cause);
  }
  try {
    activationPending = await loadActivationPending();
  } catch {}
  return { plugins, stores, activationPending, error };
}

async function loadActiveLibrary(): Promise<ActiveLibrary | null> {
  try {
    const result = await activeLibrary();
    return result as ActiveLibrary | null;
  } catch {
    return null;
  }
}

async function loadUpdateBootstrap(): Promise<UpdateBootstrap> {
  try {
    return { status: await loadUpdateStatus(), error: '' };
  } catch (cause) {
    return { status: null, error: String(cause) };
  }
}
