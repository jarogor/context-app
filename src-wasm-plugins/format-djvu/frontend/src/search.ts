/** Поиск по тексту книги в модуле рисования плагина DjVu.
 *
 * Модуль владеет текстом книги: DjVu хранит текст зонами (слово или строка),
 * которые движок отдаёт по запросу. Поиск перебирает страницы и ищет запрос в
 * непрерывном тексте страницы, поэтому находит и фразы, а не только отдельные
 * слова. Приложению сообщается только счётчик и текущий номер: оно не знает ни
 * формата, ни раскладки.
 *
 * Вхождения считаются по тому же непрерывному тексту, по которому ставится
 * подсветка слоя, поэтому счётчик и подсветка не расходятся.
 */
import { TEXT_LAYER_CLASS, overlayOf, pagesEl, viewer } from './dom';
import { tileByLine } from './lines';
import { fractionRect } from './selection';
import type { Rect } from './types';
import { gotoPage } from './navigation';
import { post } from './protocol';
import { parseTextZones } from './text-layer';
import { state } from './state';

/** Класс слоя подсветки поиска на странице. */
export const SEARCH_LAYER_CLASS = 'search-layer';
/** Класс полосы найденного поиском. */
export const SEARCH_HIT_CLASS = 'search-hit';
/** Класс подсветки вхождения, к которому ведёт переход. */
export const SEARCH_ACTIVE_CLASS = 'search-hit-active';

/** Предел числа вхождений, между которыми можно переходить. */
export const SEARCH_LIMIT = 500;

/** Плотность, в которой запрашиваются зоны текста: координаты не важны, важен текст. */
const SEARCH_DPI = 300;

/** Сколько страниц разбирать за один проход до передачи управления браузеру. */
const SEARCH_PAGE_BATCH = 20;

/** Передача управления браузеру между порциями разбора. */
function nextTask(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/** Вхождение запроса: страница и порядковый номер вхождения на ней. */
export interface SearchHit {
  /** Номер страницы (1-based). */
  page: number;
  /** Порядковый номер вхождения на странице, с нуля. */
  ordinal: number;
}

/** Параметры поиска: строгость. */
export interface SearchOptions {
  /** Учитывать регистр букв. */
  caseSensitive?: boolean;
  /** Искать слово целиком, а не его часть внутри другого слова. */
  wholeWord?: boolean;
}

/** Текущее состояние поиска модуля. */
export interface SearchSession {
  /** Запрос поиска. */
  query: string;
  /** Учитывать регистр букв. */
  caseSensitive: boolean;
  /** Искать слово целиком. */
  wholeWord: boolean;
  /** Фрагменты вхождений в порядке чтения (для списка панели). */
  previews: string[];
  /** Найденные вхождения в порядке чтения. */
  hits: SearchHit[];
  /** Номер вхождения, к которому ведёт переход. */
  index: number | null;
  /** Найдено больше вхождений, чем предел. */
  truncated: boolean;
  /** Поколение поиска: запрос мог смениться, пока страницы читались. */
  epoch: number;
}

/** Текущее состояние поиска. */
export const searchSession: SearchSession = {
  query: '',
  caseSensitive: false,
  wholeWord: false,
  previews: [],
  hits: [],
  index: null,
  truncated: false,
  epoch: 0,
};

/** Тексты страниц по номеру (1-based): разбор страницы один раз на книгу.
 *
 * Ключ помнит регистр приведения: при точном регистре нужен другой текст
 * страницы, и прежний из кэша не годится.
 */
const pageTexts = new Map<string, string>();

/** Ключ кэша текста страницы: номер и регистр приведения. */
function pageTextKey(page: number, caseSensitive: boolean): string {
  return `${page}:${caseSensitive ? 'exact' : 'folded'}`;
}

/** Приведение текста к виду сравнения: серии пробелов — один пробел.
 *
 * Регистр приводится, только если он не важен: при точном регистре текст
 * остаётся как есть, иначе сравнение находило бы не то.
 */
export function normalizeSearchText(value: string, caseSensitive = false): string {
  const text = value.replace(/\s+/g, ' ').trim();
  return caseSensitive ? text : text.toLowerCase();
}

/** Непрерывный текст из строк (зон): слова склеиваются через пробел. */
export function pageTextOf(lines: string[], caseSensitive = false): string {
  return normalizeSearchText(
    lines.filter((line) => line.trim().length > 0).join(' '),
    caseSensitive,
  );
}

/** Признак границы слова вокруг найденного места. */
export function isWordBoundary(text: string, start: number, end: number): boolean {
  const isWord = (value: string | undefined): boolean =>
    value !== undefined && /[\p{L}\p{N}_]/u.test(value);
  return !isWord(text[start - 1]) && !isWord(text[end]);
}

/** Сброс кэша текстов страниц (новая книга). */
export function resetSearchTexts(): void {
  pageTexts.clear();
  searchSession.query = '';
  searchSession.previews = [];
  searchSession.hits = [];
  searchSession.index = null;
  searchSession.truncated = false;
  searchSession.epoch += 1;
  clearSearchMarks();
}

/** Текст страницы: из кэша, из отрисованного слоя или из зон движка.
 *
 * Ключ кэша помнит регистр: при точном регистре нужен другой текст страницы.
 */
function pageText(page: number, caseSensitive = false): string {
  const cached = pageTexts.get(pageTextKey(page, caseSensitive));
  if (cached !== undefined) {
    return cached;
  }
  const layer = pagesEl.querySelector(`[data-page="${page}"] .${TEXT_LAYER_CLASS}`);
  const fromDom = layerNodes(layer).map((item) => item.text);
  if (fromDom.some((line) => line.trim())) {
    const text = pageTextOf(fromDom, caseSensitive);
    pageTexts.set(pageTextKey(page, caseSensitive), text);
    return text;
  }
  const doc = state.doc;
  if (!doc) {
    return '';
  }
  try {
    const zones = doc.page(page - 1).text_zones_json(SEARCH_DPI);
    if (!zones) {
      return '';
    }
    const text = pageTextOf(
      parseTextZones(zones).map((zone) => zone.t),
      caseSensitive,
    );
    pageTexts.set(pageTextKey(page, caseSensitive), text);
    return text;
  } catch (error) {
    return '';
  }
}

/** Число вхождений запроса в тексте. */
function countHits(text: string, needle: string, wholeWord = false): number {
  if (!needle || !text) {
    return 0;
  }
  let count = 0;
  let from = 0;
  for (;;) {
    const at = text.indexOf(needle, from);
    if (at < 0) {
      return count;
    }
    if (!wholeWord || isWordBoundary(text, at, at + needle.length)) {
      count += 1;
    }
    from = at + Math.max(1, needle.length);
  }
}

/** Длина фрагмента вокруг вхождения с каждой стороны, в символах. */
const PREVIEW_RADIUS = 60;

/** Фрагмент вокруг вхождения с указанным порядковым номером. */
function previewOf(text: string, needle: string, ordinal: number, wholeWord: boolean): string {
  let from = 0;
  let at = -1;
  for (let seen = 0; seen <= ordinal; seen += 1) {
    for (;;) {
      at = text.indexOf(needle, from);
      if (at < 0) {
        return '';
      }
      from = at + Math.max(1, needle.length);
      if (!wholeWord || isWordBoundary(text, at, at + needle.length)) {
        break;
      }
    }
  }
  const start = Math.max(0, at - PREVIEW_RADIUS);
  const end = Math.min(text.length, at + needle.length + PREVIEW_RADIUS);
  const fragment = text.slice(start, end).trim();
  return `${start > 0 ? '…' : ''}${fragment}${end < text.length ? '…' : ''}`;
}

/** Переход к вхождению по номеру: список панели адресует вхождения напрямую. */
export function gotoSearchHit(index: number): void {
  if (searchSession.hits.length === 0) {
    return;
  }
  const next = Math.max(0, Math.min(searchSession.hits.length - 1, index));
  searchSession.index = next;
  markRenderedPages();
  reportSearch();
  goToHit(searchSession.hits[next]);
}

/** Сообщение приложению о состоянии поиска. */
function reportSearch(): void {
  post({
    type: 'search',
    value: {
      query: searchSession.query,
      total: searchSession.hits.length,
      index: searchSession.index,
      truncated: searchSession.truncated,
      // Фрагменты и места нужны панели поиска: по ним видно, куда ведёт
      // вхождение и где оно находится в книге.
      hits: searchSession.previews,
      places: searchSession.hits.map((hit) => ({ page: hit.page, percent: null })),
    },
  });
}

/** Поиск по книге: страницы перебираются по порядку, состояние сообщается по ходу.
 *
 * Разбор зон ленивый и не требует отрисовки страницы, поэтому поиск идёт по всей
 * книге; состояние обновляется по ходу, чтобы панель показывала результат, не
 * дожидаясь конца. Ответ несёт запрос, поэтому результат прежнего поиска не
 * применяется к новому.
 *
 * Перебор идёт порциями: у книги на тысячи страниц сплошной цикл занял бы
 * главный поток и заморозил чтение. Между порциями управление отдаётся
 * браузеру, а состояние поиска публикуется — панель не ждёт конца.
 */
export async function searchBook(
  query: string,
  options: SearchOptions = {},
): Promise<void> {
  const caseSensitive = options.caseSensitive === true;
  const wholeWord = options.wholeWord === true;
  const needle = normalizeSearchText(query, caseSensitive);
  searchSession.epoch += 1;
  const epoch = searchSession.epoch;
  searchSession.query = query;
  searchSession.caseSensitive = caseSensitive;
  searchSession.wholeWord = wholeWord;
  searchSession.hits = [];
  searchSession.previews = [];
  searchSession.index = null;
  searchSession.truncated = false;
  clearSearchMarks();
  reportSearch();
  if (!needle || !state.doc) {
    return;
  }
  for (let page = 1; page <= state.pageCount; page += 1) {
    if (epoch !== searchSession.epoch) {
      return;
    }
    const text = pageText(page, caseSensitive);
    const count = countHits(text, needle, wholeWord);
    for (let ordinal = 0; ordinal < count; ordinal += 1) {
      if (searchSession.hits.length >= SEARCH_LIMIT) {
        searchSession.truncated = true;
        break;
      }
      searchSession.hits.push({ page, ordinal });
      searchSession.previews.push(previewOf(text, needle, ordinal, wholeWord));
    }
    if (searchSession.truncated) {
      break;
    }
    if (page % SEARCH_PAGE_BATCH === 0) {
      reportSearch();
      await nextTask();
      if (epoch !== searchSession.epoch) {
        return;
      }
    }
  }
  if (epoch !== searchSession.epoch) {
    return;
  }
  // Выбранного вхождения пока нет: позиция чтения не меняется, а список мест
  // показывает панель. Переход делает только выбор строки списка.
  searchSession.index = null;
  reportSearch();
}

/** Переход к соседнему вхождению поиска по кругу. */
export function stepSearch(delta: 1 | -1): void {
  const total = searchSession.hits.length;
  if (total === 0) {
    return;
  }
  const current = searchSession.index;
  const next = current === null ? (delta > 0 ? 0 : total - 1) : (current + delta + total) % total;
  searchSession.index = next;
  // Подсветка перерисовывается: активная полоса должна перейти на новое место.
  markRenderedPages();
  reportSearch();
  goToHit(searchSession.hits[next]);
}

/** Прокрутка к странице вхождения и показ его подсветки.
 *
 * Страница может быть ещё не отрисована: тогда прокрутка запускает её
 * отрисовку, а подсветка встаёт после появления текстового слоя.
 */
function goToHit(hit: SearchHit, attempt = 0): void {
  const pageEl = pagesEl.querySelector(`[data-page="${hit.page}"]`) as HTMLElement | null;
  if (!pageEl) {
    gotoPage(hit.page);
    if (attempt < 40) {
      setTimeout(() => goToHit(hit, attempt + 1), 50);
    }
    return;
  }
  const marks = pageEl.querySelectorAll(`mark[data-ordinal="${hit.ordinal}"]`);
  if (marks.length === 0) {
    if (attempt < 40) {
      setTimeout(() => goToHit(hit, attempt + 1), 50);
    }
    return;
  }
  for (const mark of Array.from(document.querySelectorAll(`.${SEARCH_ACTIVE_CLASS}`))) {
    mark.classList.remove(SEARCH_ACTIVE_CLASS);
  }
  for (const mark of Array.from(marks)) {
    mark.classList.add(SEARCH_ACTIVE_CLASS);
  }
  const active = marks[0] as HTMLElement;
  const viewerBounds = viewer.getBoundingClientRect();
  const bounds = active.getBoundingClientRect();
  viewer.scrollTop += bounds.top - viewerBounds.top - Math.round(bounds.height);
}

/** Снятие подсветки поиска во всём документе. */
export function clearSearchMarks(): void {
  for (const layer of Array.from(document.querySelectorAll(`.${SEARCH_LAYER_CLASS}`))) {
    layer.remove();
  }
}

/** Текстовые узлы слоя страницы с их текстом. */
function layerNodes(root: Element | null): Array<{ node: Text; text: string }> {
  if (!root) {
    return [];
  }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: Array<{ node: Text; text: string }> = [];
  let node = walker.nextNode();
  while (node) {
    nodes.push({ node: node as Text, text: node.nodeValue ?? '' });
    node = walker.nextNode();
  }
  return nodes;
}

/** Прямоугольники вхождений на странице: номер вхождения и его полосы строк.
 *
 * Подсветка строится по прямоугольникам диапазона текстового слоя, а не по
 * разметке внутри слоя: слой прозрачен, и заливка в нём ложилась бы плёнкой
 * поверх текста, делая его мутным. Полосы ставятся отдельным слоем над растром
 * с наложением — текст под ними остаётся чётким, как под подсветкой заметки.
 */
function pageHitRects(
  pageEl: HTMLElement,
  needle: string,
  wholeWord = false,
): Array<{ ordinal: number; rects: Rect[] }> {
  const layer = pageEl.querySelector(`.${TEXT_LAYER_CLASS}`);
  if (!layer) {
    return [];
  }
  const nodes = layerNodes(layer).filter((item) => item.text.trim().length > 0);
  if (nodes.length === 0) {
    return [];
  }
  // Непрерывный текст и карта его символов по узлам: пробел между словами в узел
  // не входит.
  let text = '';
  const map: Array<{ node: Text; offset: number } | null> = [];
  for (const item of nodes) {
    if (text.length > 0) {
      text += ' ';
      map.push(null);
    }
    for (let index = 0; index < item.text.length; index += 1) {
      const character = item.text[index];
      if (/\s/.test(character)) {
        if (text.length > 0 && !text.endsWith(' ')) {
          text += ' ';
          map.push(null);
        }
        continue;
      }
      text += searchSession.caseSensitive ? character : character.toLowerCase();
      map.push({ node: item.node, offset: index });
    }
  }
  const starts: number[] = [];
  let from = 0;
  for (;;) {
    const at = text.indexOf(needle, from);
    if (at < 0) {
      break;
    }
    if (!wholeWord || isWordBoundary(text, at, at + needle.length)) {
      starts.push(at);
    }
    from = at + Math.max(1, needle.length);
  }
  const pageBounds = pageEl.getBoundingClientRect();
  const document = pageEl.ownerDocument;
  const result: Array<{ ordinal: number; rects: Rect[] }> = [];
  for (let ordinal = 0; ordinal < starts.length; ordinal += 1) {
    const start = starts[ordinal];
    const end = Math.min(start + needle.length, map.length);
    // Вхождение может пересекать несколько узлов: диапазон собирается от
    // первого до последнего затронутого символа.
    let first: { node: Text; offset: number } | null = null;
    let last: { node: Text; offset: number } | null = null;
    for (let index = start; index < end; index += 1) {
      const entry = map[index];
      if (!entry) {
        continue;
      }
      first ??= entry;
      last = entry;
    }
    if (!first || !last) {
      continue;
    }
    const range = document.createRange();
    range.setStart(first.node, first.offset);
    range.setEnd(last.node, last.offset + 1);
    const rects: Rect[] = [];
    for (const bounds of Array.from(range.getClientRects())) {
      if (bounds.width > 0 && bounds.height > 0) {
        rects.push(fractionRect(bounds, pageBounds));
      }
    }
    if (rects.length > 0) {
      result.push({ ordinal, rects });
    }
  }
  return result;
}

/** Подсветка выбранного вхождения на странице отдельным слоем над растром.
 *
 * Подсвечивается только то вхождение, к которому читатель перешёл из списка:
 * разметка всего найденного закрывала бы книгу сплошными полосами, а поиск —
 * это список мест, а не разметка текста.
 */
export function markPage(pageEl: HTMLElement): void {
  // Прежняя подсветка снимается: иначе слои складывались бы и затемняли текст.
  for (const stale of Array.from(pageEl.querySelectorAll(`.${SEARCH_LAYER_CLASS}`))) {
    stale.remove();
  }
  const needle = normalizeSearchText(searchSession.query, searchSession.caseSensitive);
  if (!needle || searchSession.index === null) {
    return;
  }
  const activeHit = searchSession.hits[searchSession.index];
  if (!activeHit || Number(pageEl.dataset.page) !== activeHit.page) {
    return;
  }
  const overlay = overlayOf(pageEl);
  if (!overlay) {
    return;
  }
  const found = pageHitRects(pageEl, needle, searchSession.wholeWord).find(
    (hit) => hit.ordinal === activeHit.ordinal,
  );
  if (!found) {
    return;
  }
  const layer = document.createElement('div');
  layer.className = SEARCH_LAYER_CLASS;
  for (const rect of tileByLine(found.rects).merged) {
    const band = document.createElement('div');
    band.className = `${SEARCH_HIT_CLASS} ${SEARCH_ACTIVE_CLASS}`;
    band.dataset.ordinal = String(found.ordinal);
    band.style.left = rect.x * 100 + '%';
    band.style.top = rect.y * 100 + '%';
    band.style.width = rect.width * 100 + '%';
    band.style.height = rect.height * 100 + '%';
    layer.append(band);
  }
  // Слой лежит под наложением заметок, но над растром и текстовым слоем.
  overlay.before(layer);
}

/** Подсветка поиска на всех отрисованных страницах. */
export function markRenderedPages(): void {
  if (!searchSession.query) {
    return;
  }
  for (const pageEl of Array.from(pagesEl.querySelectorAll('.page'))) {
    markPage(pageEl as HTMLElement);
  }
}
