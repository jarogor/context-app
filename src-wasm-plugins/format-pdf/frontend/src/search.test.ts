import { beforeEach, describe, expect, it } from 'vitest';

import { pagesEl, TEXT_LAYER_CLASS } from './dom';
import {
  clearSearchMarks,
  markPage,
  markRenderedPages,
  normalizeSearchText,
  resetSearchTexts,
  searchBook,
  searchSession,
  stepSearch,
} from './search';
import { searchBandsOf } from './notes';
import { state } from './state';

function page(number: number, words: string[]): HTMLElement {
  const pageEl = document.createElement('div');
  pageEl.className = 'page';
  pageEl.dataset.page = String(number);
  const layer = document.createElement('div');
  layer.className = 'textLayer';
  for (const word of words) {
    const span = document.createElement('span');
    span.textContent = word;
    layer.append(span);
  }
  const overlay = document.createElement('div');
  overlay.className = 'overlay';
  pageEl.append(layer, overlay);
  pagesEl.append(pageEl);
  (layer.firstElementChild as HTMLElement).getBoundingClientRect = () =>
    ({ x: 0, y: 0, width: 40, height: 16, top: 0, left: 0, right: 40, bottom: 16 }) as DOMRect;
  pageEl.getBoundingClientRect = () =>
    ({ x: 0, y: 0, width: 400, height: 600, top: 0, left: 0, right: 400, bottom: 600 }) as DOMRect;
  Range.prototype.getClientRects = () =>
    [{ x: 0, y: 0, width: 40, height: 16, top: 0, left: 0, right: 40, bottom: 16 } as DOMRect] as unknown as DOMRectList;
  pageEl.scrollIntoView = () => undefined;
  return pageEl;
}

function fakeDocument(pages: string[][]): void {
  state.pageCount = pages.length;
  state.doc = {
    numPages: pages.length,
    getPage: async (number: number) => ({
      getTextContent: async () => ({
        items: pages[number - 1].map((str) => ({ str })),
      }),
    }),
  } as never;
}

let fetched: number[] = [];

function trackedDocument(pages: string[][]): void {
  state.pageCount = pages.length;
  state.doc = {
    numPages: pages.length,
    getPage: async (number: number) => {
      fetched.push(number);
      return {
        getTextContent: async () => ({
          items: pages[number - 1].map((str) => ({ str })),
        }),
      };
    },
  } as never;
}

async function runAndCollect(query: string): Promise<Array<{ total: number; index: number | null; fetched: number }>> {
  const reported: Array<{ total: number; index: number | null; fetched: number }> = [];
  const listener = (event: MessageEvent) => {
    const data = event.data as { type?: string; value?: { total?: number; index?: number | null } };
    if (data?.type === 'search') {
      reported.push({
        total: Number(data.value?.total ?? 0),
        index: data.value?.index ?? null,
        fetched: fetched.length,
      });
    }
  };
  window.addEventListener('message', listener);
  try {
    await searchBook(query);
  } finally {
    window.removeEventListener('message', listener);
  }
  return reported;
}

beforeEach(() => {
  pagesEl.replaceChildren();
  resetSearchTexts();
  state.doc = null;
  state.pageCount = 0;
  state.currentPage = 1;
  fetched = [];
});

describe('поиск в модуле рисования PDF', () => {
  it('ищет от текущей страницы, сообщает найденное до конца разбора и переходит', async () => {
    const pages = Array.from({ length: 60 }, (_, index) =>
      index === 19 ? ['искомое'] : ['прочее'],
    );
    trackedDocument(pages);
    state.currentPage = 20;

    const reported = await runAndCollect('искомое');

    expect(fetched[0]).toBe(20);
    expect(fetched.indexOf(1)).toBeGreaterThan(pages.length - 20);
    expect(searchSession.hits).toEqual([{ page: 20, ordinal: 0 }]);
    expect(searchSession.index).toBeNull();
    const firstFound = reported.find(
      (item) => item.total > 0 && item.index === null,
    );
    expect(firstFound).toBeDefined();
    expect(firstFound!.fetched).toBeLessThan(pages.length);
  });

  it('ищет по всем страницам, не зависит от регистра и пробелов, отдаёт порядок книги', async () => {
    fakeDocument([
      ['Слово', 'на', 'первой'],
      ['и', 'СЛОВО', 'на', 'второй'],
      ['слово', 'на', 'третьей'],
    ]);
    state.currentPage = 3;

    expect(searchSession.hits).toHaveLength(0);
    await runAndCollect('  слово ');
    expect(searchSession.hits.map((hit) => hit.page)).toEqual([1, 2, 3]);
    expect(searchSession.index).toBeNull();

    await runAndCollect('   ');
    expect(searchSession.hits).toHaveLength(0);
    expect(searchSession.index).toBeNull();
  });

  it('учитывает точный регистр и границы слова, отдаёт фрагменты совпадений', async () => {
    fakeDocument([
      ['Кот', 'в', 'котором', 'кот'],
      ['котёнок'],
    ]);
    state.currentPage = 1;

    await runAndCollect('кот');
    expect(searchSession.hits).toEqual([
      { page: 1, ordinal: 0 },
      { page: 1, ordinal: 1 },
      { page: 1, ordinal: 2 },
      { page: 2, ordinal: 0 },
    ]);
    expect(searchSession.previews).toHaveLength(searchSession.hits.length);
    expect(searchSession.previews[0].map((piece) => piece.text).join('')).toContain('Кот');
    expect(searchSession.previews[0].find((piece) => piece.match)?.text).toBe('Кот');

    await searchBook('кот', { wholeWord: true });
    expect(searchSession.hits).toEqual([
      { page: 1, ordinal: 0 },
      { page: 1, ordinal: 1 },
    ]);

    await searchBook('кот', { caseSensitive: true, wholeWord: true });
    expect(searchSession.hits).toEqual([{ page: 1, ordinal: 0 }]);
    expect(searchSession.previews[0].find((piece) => piece.match)?.text).toBe('кот');
  });

  it('подсвечивает только выбранное вхождение и переходит по кругу', () => {
    const pageEl = page(1, ['слово', 'и', 'слово']);
    searchSession.query = 'слово';
    searchSession.hits = [
      { page: 1, ordinal: 0 },
      { page: 1, ordinal: 1 },
    ];
    searchSession.index = null;
    markPage(pageEl);
    expect(searchBandsOf(pageEl)).toHaveLength(0);

    searchSession.index = 0;
    markPage(pageEl);
    expect(searchBandsOf(pageEl)).toHaveLength(1);
    expect(searchBandsOf(pageEl)[0].active).toBe(true);
    expect(pageEl.dataset.searchActive).toBe('true');
    expect(pageEl.querySelector(`.${TEXT_LAYER_CLASS} mark`)).toBeNull();

    stepSearch(1);
    expect(searchSession.index).toBe(1);
    stepSearch(1);
    expect(searchSession.index).toBe(0);
    stepSearch(-1);
    expect(searchSession.index).toBe(1);

    clearSearchMarks();
    expect(searchBandsOf(pageEl)).toHaveLength(0);
    expect(pageEl.dataset.searchActive).toBeUndefined();
    expect(pagesEl.textContent).toBe('словоислово');

    searchSession.hits = [];
    searchSession.index = null;
    stepSearch(1);
    expect(searchSession.index).toBeNull();
    expect(normalizeSearchText(' Искомое \n Слово ')).toBe('искомое слово');
  });

  it('показ обходит все страницы и не снимает подсветку соседней', () => {
    const first = page(1, ['слово']);
    const second = page(2, ['слово']);
    searchSession.query = 'слово';
    searchSession.hits = [
      { page: 1, ordinal: 0 },
      { page: 2, ordinal: 0 },
    ];
    searchSession.index = 0;

    markRenderedPages();
    expect(searchBandsOf(first)).toHaveLength(1);
    expect(searchBandsOf(second)).toHaveLength(0);
    expect(first.dataset.searchActive).toBe('true');
    expect(second.dataset.searchActive).toBeUndefined();

    searchSession.index = 1;
    markRenderedPages();
    expect(searchBandsOf(first)).toHaveLength(0);
    expect(searchBandsOf(second)).toHaveLength(1);
    expect(first.dataset.searchActive).toBeUndefined();
    expect(second.dataset.searchActive).toBe('true');
  });
});
