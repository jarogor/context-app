/** Поиск по тексту книги в модуле рисования плагина формата.
 *
 * Модуль владеет текстом книги (в PDF — текстовый слой pdf.js), поэтому поиск
 * выполняет он, а приложению сообщает только счётчик и номер текущего
 * вхождения. Тексты страниц читаются лениво и кэшируются: повторный поиск по
 * уже прочитанным страницам не трогает документ.
 *
 * Вхождение ищется в непрерывном тексте страницы: слова текстового слоя
 * склеиваются через пробел, поэтому находится и фраза, разбитая на несколько
 * `span`. Подсветка строится по тому же тексту и раскладывается обратно по
 * узлам слоя, поэтому счётчик и подсветка не расходятся.
 */
import { PAGE_CLASS, TEXT_LAYER_CLASS, pagesEl, viewer } from './dom';
import { tileByLine } from './lines';
import { gotoPage } from './navigation';
import { clearSearchBands, drawNotes, setSearchBands, type SearchBand } from './notes';
import { post } from './protocol';
import { fractionRect } from './selection';
import { state } from './state';
import type { Rect } from './types';

/** Предел числа вхождений, между которыми можно переходить. */
export const SEARCH_LIMIT = 500;

/** Сколько страниц разбирать одновременно.
 *
 * Разбор текста страницы в pdf.js — самая долгая часть поиска. Последовательный
 * перебор большой книги занимал десятки секунд, поэтому страницы читаются
 * небольшими порциями параллельно: главный поток занят короткими рывками, а
 * книга просматривается в несколько раз быстрее.
 */
const SEARCH_CONCURRENCY = 8;

/** Вхождение запроса: страница и порядковый номер вхождения на ней. */
export interface SearchHit {
  /** Номер страницы (1-based). */
  page: number;
  /** Порядковый номер вхождения на странице, с нуля. */
  ordinal: number;
}

/** Кусок фрагмента: текст книги и признак совпадения. */
export interface SearchPreviewPiece {
  /** Текст куска как в книге. */
  text: string;
  /** Кусок — само найденное совпадение. */
  match: boolean;
}

/** Фрагмент вхождения для списка панели. */
export type SearchPreview = SearchPreviewPiece[];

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
  /** Фрагменты вхождений в порядке чтения: куски текста с отмеченным совпадением. */
  previews: SearchPreview[];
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
 * Хранится текст как есть, без приведения регистра: фрагмент для списка панели
 * показывает настоящий вид книги, а не приведённый к нижнему регистру.
 */
const pageTexts = new Map<number, string>();

/** Приведение текста к виду сравнения с картой его символов в исходный текст. */
function foldText(raw: string, caseSensitive: boolean): { text: string; offsets: number[] } {
  let text = '';
  const offsets: number[] = [];
  for (let index = 0; index < raw.length; index += 1) {
    const character = raw[index];
    const mapped = caseSensitive ? character : character.toLowerCase();
    for (let shift = 0; shift < mapped.length; shift += 1) {
      text += mapped[shift];
      offsets.push(index);
    }
  }
  return { text, offsets };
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

/** Непрерывный текст страницы из её строк: слова склеиваются через пробел. */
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

/** Строки текста из текстового слоя отрисованной страницы. */
function layerLines(pageEl: HTMLElement): string[] {
  const layer = pageEl.querySelector(`.${TEXT_LAYER_CLASS}`);
  if (!layer) {
    return [];
  }
  const walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT);
  const lines: string[] = [];
  let node = walker.nextNode();
  while (node) {
    const value = node.nodeValue ?? '';
    if (value.trim()) {
      lines.push(value);
    }
    node = walker.nextNode();
  }
  return lines;
}

/** Непрерывный текст страницы как есть: без приведения регистра.
 *
 * Пробельные серии сводятся к одному пробелу, но буквы остаются своего вида:
 * фрагмент для списка панели показывает настоящий текст книги.
 */
function rawTextOf(lines: string[]): string {
  return lines
    .filter((line) => line.trim().length > 0)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Текст страницы: из кэша, из отрисованной страницы или из документа. */
async function pageText(page: number): Promise<string> {
  const cached = pageTexts.get(page);
  if (cached !== undefined) {
    return cached;
  }
  const pageEl = pagesEl.querySelector(`.${PAGE_CLASS}[data-page="${page}"]`) as
    | HTMLElement
    | null;
  const fromDom = pageEl ? layerLines(pageEl) : [];
  if (fromDom.length > 0) {
    const text = rawTextOf(fromDom);
    pageTexts.set(page, text);
    return text;
  }
  const doc = state.doc;
  if (!doc) {
    return '';
  }
  try {
    const content = await doc.getPage(page).then((target) => target.getTextContent());
    const text = rawTextOf(content.items.map((item) => ('str' in item ? item.str : '')));
    pageTexts.set(page, text);
    return text;
  } catch (error) {
    return '';
  }
}

/** Вхождения запроса в тексте страницы: начало и конец в исходном тексте. */
function pageOccurrences(
  raw: string,
  needle: string,
  caseSensitive: boolean,
  wholeWord: boolean,
): Array<{ start: number; end: number }> {
  const folded = foldText(raw, caseSensitive);
  const found: Array<{ start: number; end: number }> = [];
  if (!needle) {
    return found;
  }
  let from = 0;
  for (;;) {
    const at = folded.text.indexOf(needle, from);
    if (at < 0) {
      return found;
    }
    if (!wholeWord || isWordBoundary(folded.text, at, at + needle.length)) {
      const last = Math.min(at + needle.length - 1, folded.offsets.length - 1);
      found.push({
        start: folded.offsets[at] ?? 0,
        end: (folded.offsets[last] ?? 0) + 1,
      });
    }
    from = at + Math.max(1, needle.length);
  }
}

/** Длина фрагмента вокруг вхождения с каждой стороны, в символах. */
const PREVIEW_RADIUS = 60;

/** Фрагмент вокруг вхождения: куски текста с отмеченным совпадением.
 *
 * Текст берётся из книги как есть — с его регистром и знаками. Совпадение
 * отмечено отдельным куском, чтобы панель показала его на месте и подсветила:
 * по приведённому к нижнему регистру огрызку читатель не узнаёт место в книге.
 */
function previewOf(
  raw: string,
  start: number,
  end: number,
): SearchPreview {
  const from = Math.max(0, start - PREVIEW_RADIUS);
  const to = Math.min(raw.length, end + PREVIEW_RADIUS);
  const pieces: SearchPreview = [];
  const before = raw.slice(from, start);
  if (before) {
    pieces.push({ text: `${from > 0 ? '…' : ''}${before}`, match: false });
  }
  pieces.push({ text: raw.slice(start, end), match: true });
  const after = raw.slice(end, to);
  if (after) {
    pieces.push({ text: `${after}${to < raw.length ? '…' : ''}`, match: false });
  }
  return pieces;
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

/** Поиск по книге: страницы читаются порциями, состояние сообщается по ходу.
 *
 * Поиск идёт в фоне и не блокирует чтение: приложение получает обновлённый
 * счётчик по ходу разбора и итог в конце. Ответ несёт запрос, поэтому
 * результат прежнего поиска не применяется к новому.
 *
 * Разбор начинается с текущей страницы и идёт вперёд, затем замыкается на
 * начало книги. Читатель чаще ищет рядом с местом чтения, и первый результат
 * приходит почти сразу, а не после разбора всей книги с первой страницы.
 * Собранные вхождения к концу поиска упорядочиваются по книге, чтобы переходы
 * шли в порядке чтения.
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
  const start = Math.max(1, Math.min(state.pageCount, state.currentPage || 1));
  const order: number[] = [];
  for (let page = start; page <= state.pageCount; page += 1) {
    order.push(page);
  }
  for (let page = 1; page < start; page += 1) {
    order.push(page);
  }
  for (let from = 0; from < order.length; from += SEARCH_CONCURRENCY) {
    const pages = order.slice(from, from + SEARCH_CONCURRENCY);
    const texts = await Promise.all(pages.map((page) => pageText(page)));
    if (epoch !== searchSession.epoch) {
      return;
    }
    const found: SearchHit[] = [];
    const previews: SearchPreview[] = [];
    for (let offset = 0; offset < pages.length; offset += 1) {
      const page = pages[offset];
      const occurrences = pageOccurrences(texts[offset], needle, caseSensitive, wholeWord);
      for (let ordinal = 0; ordinal < occurrences.length; ordinal += 1) {
        if (searchSession.hits.length + found.length >= SEARCH_LIMIT) {
          searchSession.truncated = true;
          break;
        }
        const occurrence = occurrences[ordinal];
        found.push({ page, ordinal });
        previews.push(previewOf(texts[offset], occurrence.start, occurrence.end));
      }
      if (searchSession.truncated) {
        break;
      }
    }
    searchSession.hits.push(...found);
    searchSession.previews.push(...previews);
    // Найдённое сообщается по ходу разбора: панель наполняет список, пока
    // книга ещё ищется. Сама книга при этом не меняется — ни прокрутки, ни
    // подсветки: место выбирает читатель строкой списка.
    if (found.length > 0) {
      reportSearch();
    }
    if (searchSession.truncated) {
      break;
    }
    // Между порциями управление отдаётся браузеру: отрисовка страниц и ввод в
    // поле поиска не ждут конца разбора всей книги.
    await nextTask();
    if (epoch !== searchSession.epoch) {
      return;
    }
  }
  if (epoch !== searchSession.epoch) {
    return;
  }
  // Вхождения — в порядке чтения, а не в порядке разбора от текущей страницы.
  // Фрагменты переставляются вместе с ними: иначе строка списка панели
  // показывала бы текст другого вхождения.
  const ordered = searchSession.hits
    .map((hit, index) => ({ hit, preview: searchSession.previews[index] ?? [] }))
    .sort((first, second) => first.hit.page - second.hit.page || first.hit.ordinal - second.hit.ordinal);
  searchSession.hits = ordered.map((item) => item.hit);
  searchSession.previews = ordered.map((item) => item.preview);
  reportSearch();
}

/** Переход к вхождению по номеру: список панели адресует вхождения напрямую. */
export function gotoSearchHit(index: number): void {
  const total = searchSession.hits.length;
  if (total === 0) {
    return;
  }
  const next = Math.max(0, Math.min(total - 1, index));
  searchSession.index = next;
  markRenderedPages();
  reportSearch();
  goToHit(searchSession.hits[next]);
}

/** Передача управления браузеру между порциями разбора. */
function nextTask(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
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

/** Переход к вхождению: показ страницы и прокрутка к найденному месту.
 *
 * Страница может быть ещё не отрисована: тогда прокрутка к ней запускает её
 * отрисовку, а подсветка встаёт после появления текстового слоя.
 */
function goToHit(hit: SearchHit, attempt = 0): void {
  const pageEl = pagesEl.querySelector(`.${PAGE_CLASS}[data-page="${hit.page}"]`) as
    | HTMLElement
    | null;
  if (!pageEl) {
    gotoPage(hit.page);
    if (attempt < 40) {
      setTimeout(() => goToHit(hit, attempt + 1), 50);
    }
    return;
  }
  const needle = normalizeSearchText(searchSession.query, searchSession.caseSensitive);
  const found = needle
    ? pageHitRects(pageEl, needle, searchSession.wholeWord).find(
        (item) => item.ordinal === hit.ordinal,
      )
    : undefined;
  if (!found) {
    if (attempt === 0) {
      // Прокрутка к странице запускает её отрисовку: без неё координат нет.
      gotoPage(hit.page);
    }
    if (attempt < 40) {
      setTimeout(() => goToHit(hit, attempt + 1), 50);
    }
    return;
  }
  const pageBounds = pageEl.getBoundingClientRect();
  const first = tileByLine(found.rects).merged[0];
  if (!first) {
    return;
  }
  const bounds = pageBounds.top + first.y * pageBounds.height;
  // Найденное ставится на строку ниже верха области: над ним остаётся
  // контекст соседних строк.
  const viewerBounds = viewer.getBoundingClientRect();
  viewer.scrollTop += bounds - viewerBounds.top - Math.round(first.height * pageBounds.height);
}

/** Снятие подсветки поиска: растр страниц возвращается к чистому кадру. */
export function clearSearchMarks(): void {
  for (const pageEl of Array.from(pagesEl.querySelectorAll<HTMLElement>('.page'))) {
    delete pageEl.dataset.searchActive;
  }
  for (const change of clearSearchBands()) {
    drawNotes(change.pageEl, state.notes, change.region);
  }
}

/** Текстовые узлы слоя страницы с их текстом. */
function layerNodes(root: Node): Array<{ node: Text; text: string }> {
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
  const nodes = layerNodes(layer);
  // Непрерывный текст слоя и карта его символов по узлам: пробел между словами
  // в узел не входит.
  let text = '';
  const map: Array<{ node: Text; offset: number } | null> = [];
  for (const item of nodes) {
    if (!item.text.trim()) {
      continue;
    }
    if (text.length > 0 && !text.endsWith(' ')) {
      text += ' ';
      map.push(null);
    }
    let pendingSpace = false;
    for (let index = 0; index < item.text.length; index += 1) {
      const character = item.text[index];
      if (/\s/.test(character)) {
        pendingSpace = text.length > 0 && !text.endsWith(' ');
        continue;
      }
      if (pendingSpace) {
        text += ' ';
        map.push(null);
        pendingSpace = false;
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
  if (starts.length === 0) {
    return [];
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

/**
 * Показ выбранного вхождения на странице.
 *
 * Подсвечивается только то вхождение, к которому читатель перешёл из списка:
 * разметка всего найденного закрывала бы книгу сплошными полосами, а поиск —
 * это список мест, а не разметка текста. Тон ложится в растр страницы (только
 * на бумагу), поэтому буквы под подсветкой остаются своего цвета и чёткими.
 */
export function markPage(pageEl: HTMLElement): void {
  const needle = normalizeSearchText(searchSession.query, searchSession.caseSensitive);
  const hit = searchSession.index === null ? null : searchSession.hits[searchSession.index];
  if (!needle || !hit || Number(pageEl.dataset.page) !== hit.page) {
    delete pageEl.dataset.searchActive;
    for (const change of setSearchBands(pageEl, null)) {
      drawNotes(change.pageEl, state.notes, change.region);
    }
    return;
  }
  const found = pageHitRects(pageEl, needle, searchSession.wholeWord).find(
    (item) => item.ordinal === hit.ordinal,
  );
  if (!found) {
    delete pageEl.dataset.searchActive;
    for (const change of setSearchBands(pageEl, null)) {
      drawNotes(change.pageEl, state.notes, change.region);
    }
    return;
  }
  const bands: SearchBand[] = tileByLine(found.rects).merged.map((rect) => ({
    rect,
    active: true,
  }));
  pageEl.dataset.searchActive = 'true';
  for (const change of setSearchBands(pageEl, bands)) {
    drawNotes(change.pageEl, state.notes, change.region);
  }
}

/** Подсветка выбранного вхождения на всех отрисованных страницах. */
export function markRenderedPages(): void {
  if (!searchSession.query) {
    return;
  }
  for (const pageEl of Array.from(pagesEl.querySelectorAll(`.${PAGE_CLASS}`))) {
    markPage(pageEl as HTMLElement);
  }
}
