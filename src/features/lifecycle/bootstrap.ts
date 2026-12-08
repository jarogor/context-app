/** Загрузка начального состояния приложения до первого рендера.
 *
 * Приложение открывается сразу в сохранённом проекте, поэтому реестр проектов и
 * сведения об активной библиотеке загружаются **до** монтирования оболочки.
 * Тогда при первом рендере проект уже готов: нет промежутка, в котором
 * показывается пустая область, и нельзя случайно нажать
 * то, что ещё не загрузилось. Ошибка загрузки — отдельное состояние: она не
 * выглядит как «проектов нет».
 *
 * Стадия бутстрапа — единственное место для всего, что требует загрузки. Данные
 * встроенных областей, которые иначе грузились бы лениво при первом
 * обращении (декларации настроек), тоже читаются здесь: к первому кадру всё
 * готово, и открытие раздела не вызывает подвисания.
 *
 * Модуль чист от Svelte и пригоден для тестов.
 */

import type { NormalizedDeclaration } from '../settings/settings';
import { loadSettingsUi } from '../settings/settings';
import {
  applyAppPalette,
  applyAppReaderFont,
  applyAppReaderTheme,
  applyAppThemeTracked,
  loadReaderFont,
  loadReaderTheme,
  loadThemePalette,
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
  DEFAULT_PALETTE,
  DEFAULT_READER_FONT,
  DEFAULT_READER_THEME,
  type PaletteId,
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

/** Активная библиотека для шапки. */
export interface ActiveLibrary {
  /** Человекочитаемое имя провайдера. */
  provider_name?: string;
  /** Путь библиотеки. */
  path?: string;
}

/** Загруженное начальное состояние приложения. */
export interface BootstrapState {
  /** Снимок реестра проектов из ядра (нормализует вызывающий). */
  registry: unknown;
  /** Активная библиотека или null, когда библиотека не открыта. */
  activeLibrary: ActiveLibrary | null;
  /** Оформление: применённые тема и палитра, загруженные до первого рендера. */
  appearance: AppearanceBootstrap;
  /** Декларации интерфейса настроек, загруженные до первого рендера. */
  settings: SettingsBootstrap;
  /** Каталог плагинов и сторов, загруженный до первого рендера. */
  store: StoreBootstrap;
  /** Лимит числа открытых вкладок проекта (значение по умолчанию при ошибке). */
  openTabsLimit: number;
  /** Предел числа областей в раскладке проекта (значение по умолчанию при ошибке). */
  paneLimit: number;
  /** Открывать ли последний проект при запуске (по умолчанию — нет). */
  openLastProject: boolean;
  /** Состояние обновлений, прочитанное до первого рендера. */
  update: UpdateBootstrap;
}

/** Оформление, прочитанное и применённое на бутстрапе. */
export interface AppearanceBootstrap {
  /** Предпочтение темы: светлая, тёмная или системная. */
  theme: ThemePreference;
  /** Активная палитра оформления. */
  palette: PaletteId;
  /** Тема области чтения (светлая или тёмная), независимая от интерфейса. */
  readerTheme: ReaderThemeId;
  /** Гарнитура книги: с засечками или без. */
  readerFont: ReaderFontId;
  /** Язык интерфейса, применённый до первого рендера. */
  locale: Locale;
  /** Выбор режима интерфейса из настроек. */
  interfaceMode: InterfaceMode;
  /** Масштаб шкалы интерфейса в процентах. */
  interfaceScale: number;
}

/** Декларации интерфейса настроек и ошибка их загрузки на бутстрапе. */
export interface SettingsBootstrap {
  /** Нормализованные декларации пространства «секция настроек». */
  declarations: NormalizedDeclaration[];
  /** Ошибка загрузки или несовместимой версии схемы, иначе пустая строка. */
  error: string;
}

/** Каталог плагинов и сторов на бутстрапе. */
export interface StoreBootstrap {
  /** Перечень отключаемых плагинов. */
  plugins: PluginEntry[];
  /** Реестр подключённых сторов. */
  stores: Store[];
  /** Есть ли неприменённые изменения активности плагинов. */
  activationPending: boolean;
  /** Ошибка загрузки каталога, иначе пустая строка. */
  error: string;
}

/** Загрузка начального состояния приложения: реестр, библиотека, области.
 *
 * Сведения о библиотеке необязательны — при ошибке она считается не открытой;
 * ошибка реестра проектов пробрасывается, потому что от неё зависит
 * отображение точки входа. Данные встроенных областей (декларации настроек,
 * каталог плагинов и сторов) тоже необязательны: их ошибка не должна мешать
 * входу в приложение.
 *
 * Реестр заметок и форматы читалки на этой стадии НЕ читаются: они зависят от
 * объёма пользовательских данных и от плагинов чтения, которые не нужны первому
 * кадру. Их загружают области при соответствующем действии пользователя.
 */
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
  // Обложки книг проектов запрашиваются, но первый кадр их не ждёт: список
  // рисуется сразу с уже известными обложками, а недостающие дорисовываются,
  // когда ядро ответит. Раньше загрузка обложек задерживала монтирование
  // оболочки, и на медленном носителе интерфейс появлялся с паузой.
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

/** Пути книг всех вкладок проектов из непрозрачного реестра. */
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

/** Загрузка обложек книг проектов в кэш оболочки до первого рендера. */
async function loadProjectCovers(registry: unknown): Promise<void> {
  await loadCovers(projectBookPaths(registry));
}

/** Чтение и применение оформления до первого кадра.
 *
 * Тема, палитра и тема области чтения читаются параллельно; ошибка чтения
 * каждой оставляет значение по умолчанию (системная тема, палитра по умолчанию,
 * светлая область чтения) и не прерывает вход.
 */
async function applyAppearance(): Promise<AppearanceBootstrap> {
  const [theme, palette, readerTheme, readerFont, locale, interfaceMode, interfaceScale] =
    await Promise.all([
      loadThemePreference().catch(() => 'system' as ThemePreference),
      loadThemePalette().catch(() => DEFAULT_PALETTE),
      loadReaderTheme().catch(() => DEFAULT_READER_THEME),
      loadReaderFont().catch(() => DEFAULT_READER_FONT),
      loadInterfaceLocale().catch(() => DEFAULT_LOCALE),
      loadInterfaceMode().catch(() => DEFAULT_INTERFACE_MODE),
      loadInterfaceScale().catch(() => DEFAULT_INTERFACE_SCALE),
    ]);
  applyAppThemeTracked(theme);
  applyAppPalette(palette);
  applyAppReaderTheme(readerTheme);
  applyAppReaderFont(readerFont);
  // Язык применяется до первого кадра: экран загрузки и оболочка читают одни
  // и те же словари, и подмена языка не видна пользователю.
  applyAppLocale(locale);
  // Режим и масштаб применяются до первого кадра: иначе окно успело бы
  // показаться в чужой раскладке и дёрнулось бы на первом рендере.
  const narrow =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(NARROW_MAX_WIDTH).matches
      : false;
  applyInterfaceMode(interfaceMode === 'auto' ? modeForWidth(narrow) : interfaceMode);
  applyInterfaceScale(interfaceScale);
  // Зеркало оформления для статичного экрана загрузки следующего запуска.
  persistBootAppearance({ theme, palette });
  return { theme, palette, readerTheme, readerFont, locale, interfaceMode, interfaceScale };
}

/** Загрузка деклараций настроек; ошибка даёт пустое пространство с диагностикой. */
async function loadSettingsBootstrap(): Promise<SettingsBootstrap> {
  try {
    return await loadSettingsUi();
  } catch (error) {
    return { declarations: [], error: String(error) };
  }
}

/** Загрузка каталога плагинов и сторов; ошибка даёт пустой каталог с диагностикой. */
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
  } catch {
    // Отсутствие признака не мешает работе страницы.
  }
  return { plugins, stores, activationPending, error };
}

/** Загрузка сведений об активной библиотеке; ошибка даёт «не открыта». */
async function loadActiveLibrary(): Promise<ActiveLibrary | null> {
  try {
    const result = await activeLibrary();
    return result as ActiveLibrary | null;
  } catch {
    return null;
  }
}

/** Загрузка состояния обновлений; ошибка не мешает входу в приложение. */
async function loadUpdateBootstrap(): Promise<UpdateBootstrap> {
  try {
    return { status: await loadUpdateStatus(), error: '' };
  } catch (cause) {
    return { status: null, error: String(cause) };
  }
}
