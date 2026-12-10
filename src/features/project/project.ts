/** Состояние проекта: вкладки и активная вкладка.
 *
 * Модуль хранит чистые операции над вкладками, независимые от Svelte и IPC.
 * Вкладка — экземпляр открытия книги: дубликат книги получает собственный
 * идентификатор и собственное состояние чтения. Вложением вкладки служит путь к
 * файлу книги: проект не знает, откуда книга — из библиотеки или выбрана
 * с диска.
 *
 * Вкладка может иметь необязательное пользовательское оформление (имя, описание,
 * иконка, цвет). Оформление дополняет существующее отображение, а не заменяет
 * его: незаданные поля ничего не меняют. Допустимые иконки ограничены набором
 * дизайн-системы, а цвет берётся из общей палитры заметок; неизвестные значения
 * отбрасываются при загрузке.
 */

import { TAB_ICON_NAMES } from '@context/ui';
import { NOTE_COLORS, type NoteColor } from '../notes/model';

/** Допустимая вкладке иконка: подмножество набора иконок дизайн-системы. */
export type TabIconName = (typeof TAB_ICON_NAMES)[number];

/** Цвет оформления вкладки: общая палитра выбора цвета (`NOTE_COLORS`).
 *
 * Отдельного набора цветов у вкладки нет: выбор цвета — общий компонент
 * дизайн-системы с общей палитрой, поэтому вкладка переиспользует те же
 * идентификаторы и образцы, что и заметки.
 */
export type TabColor = NoteColor;

/** Идентификаторы допустимых цветов оформления вкладки — общая палитра. */
export const TAB_COLORS = NOTE_COLORS;

/** Ссылка на книгу для открытия вкладки: путь к файлу-вложению. */
export interface BookRef {
  /** Путь к файлу книги. */
  path: string;
  /** Название книги для отображения. */
  title: string;
  /** Формат книги. */
  format?: string;
}

/** Вкладка проекта. */
export interface ProjectTab {
  /** Идентификатор экземпляра вкладки. */
  id: string;
  /** Путь к файлу книги (вложение вкладки). */
  path: string;
  /** Название книги для отображения. */
  title: string;
  /** Формат книги. */
  format: string;
  /** Масштаб чтения в процентах. */
  zoom: number;
  /** Позиция чтения в процентах. */
  position: number;
  /** Режим чтения вкладки. */
  mode: string;
  /** Пользовательское имя вкладки; отсутствует, если не задано. */
  name?: string;
  /** Пользовательское описание вкладки; отсутствует, если не задано. */
  description?: string;
  /** Иконка оформления вкладки; отсутствует, если не задана. */
  icon?: TabIconName;
  /** Цвет оформления вкладки; отсутствует, если не задан. */
  color?: TabColor;
  /** Выбранный набор заметок вкладки; отсутствует — набор выбирается по книге. */
  noteSetId?: string;
}

/** Правка пользовательского оформления вкладки. */
export interface TabAppearancePatch {
  /** Новое имя вкладки; `undefined` — снять имя. */
  name?: string;
  /** Новое описание вкладки; `undefined` — снять описание. */
  description?: string;
  /** Новая иконка вкладки; `undefined` — снять иконку. */
  icon?: string;
  /** Новый цвет вкладки; `undefined` — снять цвет. */
  color?: TabColor;
}

/** Раскладка областей чтения проекта.
 *
 * Одна ось на проект: области стоят рядом (`columns`) или друг под другом
 * (`rows`). Смешанных раскладок нет — направление добавляемой области задаётся
 * кнопкой на вкладке, и одно направление понятно без объяснений.
 */
export type ProjectLayout = 'single' | 'columns' | 'rows';

/** Допустимые раскладки проекта. */
export const PROJECT_LAYOUTS: readonly ProjectLayout[] = ['single', 'columns', 'rows'] as const;

/** Раскладка по умолчанию — одна область чтения. */
export const DEFAULT_PROJECT_LAYOUT: ProjectLayout = 'single';

/** Приведение раскладки к допустимой; неизвестная даёт одну область. */
export function normalizeProjectLayout(value: unknown): ProjectLayout {
  const candidate = String(value ?? '').trim();
  return (PROJECT_LAYOUTS as readonly string[]).includes(candidate)
    ? (candidate as ProjectLayout)
    : DEFAULT_PROJECT_LAYOUT;
}

/** Наименьшее число областей в раскладке. */
export const MIN_PANE_LIMIT = 2;

/** Наибольшее число областей в раскладке. */
export const MAX_PANE_LIMIT = 10;

/** Число областей по умолчанию: две рядом и третья к ним. */
export const DEFAULT_PANE_LIMIT = 3;

/** Нормализация предела областей: 2–10, иначе значение по умолчанию.
 *
 * Меньше двух областей не бывает — тогда раскладка сводится к одной области;
 * больше десяти не помещается на экране читаемо.
 */
export function normalizePaneLimit(value: unknown): number {
  const number = Math.trunc(Number(value));
  if (!Number.isFinite(number)) {
    return DEFAULT_PANE_LIMIT;
  }
  return Math.min(MAX_PANE_LIMIT, Math.max(MIN_PANE_LIMIT, number));
}

/** Направление, в которое встаёт область относительно опорной вкладки. */
export type PaneDirection = 'before' | 'after';

/** Приведение сохранённого состава областей: только вкладки этого проекта.
 *
 * Порядок сохраняется, повторы и чужие идентификаторы отбрасываются: состав не
 * может ссылаться на вкладку, которой в проекте нет.
 */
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

/** Состав областей чтения: вкладки проекта, активная, раскладка и порядок. */
export interface PaneComposition {
  /** Вкладки проекта в порядке состава. */
  tabs: readonly ProjectTab[];
  /** Активная вкладка проекта. */
  activeTabId: string | null;
  /** Раскладка областей. */
  layout: ProjectLayout;
  /** Идентификаторы вкладок, показанных областями, в порядке показа. */
  paneTabIds?: readonly string[];
}

/** Новое состояние состава областей после действия пользователя. */
export interface PaneChange {
  /** Раскладка областей. */
  layout: ProjectLayout;
  /** Вкладки, показанные областями, в порядке показа. */
  paneTabIds: string[];
  /** Активная вкладка. */
  activeTabId: string | null;
}

/** Вкладки, которые показываются областями.
 *
 * В одиночной раскладке область одна — активная вкладка, и порядок состава на
 * неё не влияет. В разделённой активная вкладка всегда видна: если её нет в
 * составе (например, открыли новую книгу), она встаёт последней, а при
 * исчерпанном пределе заменяет последнюю область.
 */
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

/** Добавление вкладки областью относительно опорной (активной) вкладки.
 *
 * Новая область встаёт вплотную к опорной — слева или справа, сверху или снизу
 * в зависимости от раскладки, — и становится активной. Предел областей не
 * даёт добавить лишнюю: тогда состав не меняется.
 */
export function addPane(
  state: PaneComposition,
  tabId: string,
  direction: PaneDirection,
  limit: number,
): PaneChange {
  const layout = state.layout === 'single' ? 'columns' : state.layout;
  const ids = normalizePaneTabIds(state.paneTabIds, state.tabs);
  // Активная вкладка всегда в составе: она видна областью, даже если её там
  // ещё нет — например, книгу открыли после разделения раскладки. Опорная
  // вкладка для новой области — именно она.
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

/** Удаление вкладки из состава областей; вкладка в проекте остаётся.
 *
 * Когда областей остаётся меньше двух, раскладка сводится к одной: делить
 * нечего. Активной становится соседняя область, если убрали активную.
 */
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

/** Выбор раскладки областей без добавления вкладок.
 *
 * Переход к «рядом» или «друг под другом» делит текущую область: в составе
 * остаётся активная вкладка, а остальные области пользователь добавляет
 * кнопками на строках списка. Возврат к одной области забывает состав.
 */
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

/** Выбор вкладки с сохранением состава областей.
 *
 * В разделённой раскладке выбранная книга должна быть видна: вкладка встаёт в
 * состав последней (или заменяет активную область при исчерпанном пределе), а
 * не пропадает за краем раскладки.
 */
export function activatePane(state: PaneComposition, tabId: string, limit: number): PaneChange {
  const ids = normalizePaneTabIds(state.paneTabIds, state.tabs);
  if (state.layout === 'single' || ids.length === 0) {
    return { layout: state.layout, paneTabIds: ids, activeTabId: tabId };
  }
  if (ids.includes(tabId)) {
    return { layout: state.layout, paneTabIds: ids, activeTabId: tabId };
  }
  // Предел исчерпан: выбранная книга встаёт на место активной области — так
  // переход к книге остаётся переходом, а не тихой потерей чужой области.
  const activeIndex = state.activeTabId !== null ? ids.indexOf(state.activeTabId) : -1;
  if (ids.length < normalizePaneLimit(limit)) {
    ids.push(tabId);
  } else {
    ids[activeIndex >= 0 ? activeIndex : ids.length - 1] = tabId;
  }
  return { layout: state.layout, paneTabIds: ids, activeTabId: tabId };
}

/** Состояние проекта. */
export interface ProjectState {
  /** Вкладки в порядке отображения. */
  tabs: ProjectTab[];
  /** Идентификатор активной вкладки. */
  activeTabId: string | null;
}

/** Доступность создания новых вкладок при текущем лимите. */
export type OpenAvailability = 'available' | 'limit-reached' | 'over-limit';

/** Значение лимита открытых вкладок по умолчанию. */
export const DEFAULT_OPEN_TABS_LIMIT = 50;

/** Нормализация лимита открытых вкладок.
 *
 * Отсутствующее или некорректное значение заменяется значением по умолчанию
 * `50`; значение меньше единицы приводится к единице — открытие хотя бы одной
 * вкладки должно оставаться возможным. Нормализация совпадает с ядром.
 */
export function normalizeOpenTabsLimit(limit: unknown): number {
  const value = Math.trunc(Number(limit));
  if (!Number.isFinite(value)) {
    return DEFAULT_OPEN_TABS_LIMIT;
  }
  return Math.max(1, value);
}

/** Доступность создания новых вкладок по числу открытых и лимиту.
 *
 * `available` — число вкладок меньше лимита; `limit-reached` — равно лимиту;
 * `over-limit` — больше лимита (лимит уменьшен ниже открытого числа вкладок).
 */
export function openAvailability(tabCount: number, limit: number): OpenAvailability {
  const normalized = normalizeOpenTabsLimit(limit);
  if (tabCount > normalized) {
    return 'over-limit';
  }
  return tabCount === normalized ? 'limit-reached' : 'available';
}

/** Счётчик для уникальности идентификаторов в пределах сеанса. */
let sequence = 0;

/** Приведение значения к известному цвету вкладки; неизвестное даёт «не задано». */
export function normalizeTabColor(value: unknown): TabColor | undefined {
  const candidate = String(value ?? '').trim();
  return (TAB_COLORS as readonly string[]).includes(candidate)
    ? (candidate as TabColor)
    : undefined;
}

/** Приведение значения к допустимой иконке вкладки; неизвестная даёт «не задано». */
export function normalizeTabIcon(value: unknown): TabIconName | undefined {
  const candidate = String(value ?? '').trim();
  return (TAB_ICON_NAMES as readonly string[]).includes(candidate)
    ? (candidate as TabIconName)
    : undefined;
}

/** Необязательный текст оформления вкладки: пустая строка читается как «не задано». */
function optionalText(value: unknown): string | undefined {
  const text = String(value ?? '').trim();
  return text ? text : undefined;
}

/** Новый идентификатор экземпляра вкладки. */
export function newTabId(): string {
  sequence += 1;
  return `tab-${Date.now().toString(36)}-${sequence}`;
}

/** Пустое проект. */
export function emptyProject(): ProjectState {
  return { tabs: [], activeTabId: null };
}

/** Нормализация вкладки из загруженного состояния с безопасным оформлением. */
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

/** Приведение загруженного состояния к модели с безопасными значениями.
 *
 * Прежние снимки хранили `book_id` вместо пути; такие вкладки читаются как
 * недоступные и предлагают указать файл заново.
 */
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

/** Активная вкладка проекта. */
export function activeTab(state: ProjectState): ProjectTab | null {
  return state.tabs.find((tab) => tab.id === state.activeTabId) ?? null;
}

/** Открытие книги новой вкладкой и перевод на неё активности.
 *
 * Если задан лимит открытых вкладок и он уже достигнут или превышен, состав
 * вкладок не изменяется: открытие новой вкладки блокируется.
 */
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

/** Открытие книги вкладкой без дубликата.
 *
 * Уже открытая книга активируется, а не открывается второй раз: переход к книге
 * из реестра заметок не должен заводить новый экземпляр того же файла. Лимит
 * открытых вкладок на активацию не влияет — новая вкладка не создаётся.
 */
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

/** Закрытие вкладки; активность переходит соседней. */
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

/** Активация вкладки. */
export function activateTab(state: ProjectState, tabId: string): ProjectState {
  if (!state.tabs.some((tab) => tab.id === tabId)) {
    return state;
  }
  return { ...state, activeTabId: tabId };
}

/** Дублирование вкладки: независимый экземпляр той же книги.
 *
 * Если задан лимит открытых вкладок и он уже достигнут или превышен,
 * дублирование не создаёт вкладку.
 */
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

/** Перемещение вкладки на новую позицию.
 *
 * Порядок вкладок — это место в составе проекта, поэтому перестановка
 * меняет и нумерацию: вкладку берут и переносят левее или правее в полосе и
 * выше или ниже в списке. Активная вкладка остаётся активной — переносится
 * только место, а не выбор. Неизвестный идентификатор или позиция вне состава
 * оставляют состояние как есть.
 */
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

/** Обновление полей вкладки. */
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

/** Замена книги вкладки с сохранением состояния чтения. */
export function replaceTabBook(state: ProjectState, tabId: string, book: BookRef): ProjectState {
  return updateTab(state, tabId, {
    path: book.path,
    title: book.title,
    format: book.format ?? '',
  });
}

/** Правка пользовательского оформления вкладки.
 *
 * `undefined` в поле означает «снять оформление»: так кнопка сброса очищает все
 * поля сразу. Заданные строки очищаются от внешних пробелов, пустая строка
 * трактуется как «не задано». Неизвестные иконка и цвет отбрасываются.
 */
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

/** Запоминание выбранного набора заметок вкладки.
 *
 * Набор принадлежит вкладке, а не книге: две вкладки одной книги — разные
 * рабочие места с разными наборами. `undefined` снимает выбор, и тогда набор
 * снова берётся по книге. */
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

/** Сериализация вкладки к контракту ядра (`snake_case`).
 *
 * Незаданные поля оформления опускаются: отсутствие ключа и есть «не задано»,
 * а прежние читатели без этих ключей получают вкладку без оформления.
 */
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

/** Сериализация состояния вкладок к контракту ядра (`snake_case`). */
export function serializeProject(state: ProjectState): Record<string, unknown> {
  return {
    tabs: state.tabs.map(serializeTab),
    active_tab_id: state.activeTabId,
  };
}
