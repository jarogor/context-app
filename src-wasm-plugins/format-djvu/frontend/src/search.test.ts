import { beforeEach, describe, expect, it } from 'vitest';

import { pagesEl, TEXT_LAYER_CLASS } from './dom';
import {
  clearSearchMarks,
  markPage,
  markRenderedPages,
  normalizeSearchText,
  pageTextOf,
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
  state.defaultSize = { width: 600, height: 800 };
  state.naturalSizes = pages.map(() => ({ width: 600, height: 800 }));
  state.doc = {
    page_count: () => pages.length,
    page: (index: number) => ({
      dpi: () => 300,
      width_at: () => 600,
      height_at: () => 800,
      text_zones_json: () =>
        JSON.stringify(pages[index].map((t, i) => ({ t, x: 0, y: i, w: 100, h: 10 }))),
    }),
  } as never;
}

beforeEach(() => {
  pagesEl.replaceChildren();
  resetSearchTexts();
  state.doc = null;
  state.pageCount = 0;
});

describe('поиск в модуле рисования DjVu', () => {
  it('находит фразу по зонам соседних слов и считает вхождения по книге', () => {
    fakeDocument([
      ['Искомое', 'слово', 'в', 'тексте'],
      ['искомое', 'слово'],
    ]);

    searchBook('искомое слово');

    expect(searchSession.hits).toEqual([
      { page: 1, ordinal: 0 },
      { page: 2, ordinal: 0 },
    ]);
    expect(searchSession.index).toBeNull();
    expect(normalizeSearchText(' Искомое \n Слово ')).toBe('искомое слово');
    expect(pageTextOf(['Искомое', ' ', 'слово'])).toBe('Искомое слово');
  });

  it('переходит по кругу, подсвечивает выбранное и снимает подсветку', async () => {
    const pageEl = page(1, ['слово', 'и', 'слово']);
    fakeDocument([['слово', 'и', 'слово']]);
    await searchBook('слово');

    expect(searchSession.hits).toHaveLength(2);
    expect(searchSession.index).toBeNull();
    markPage(pageEl);
    expect(searchBandsOf(pageEl)).toHaveLength(0);

    stepSearch(1);
    expect(searchSession.index).toBe(0);
    stepSearch(1);
    expect(searchSession.index).toBe(1);
    stepSearch(-1);
    expect(searchSession.index).toBe(0);

    searchSession.query = 'слово';
    markPage(pageEl);
    expect(searchBandsOf(pageEl)).toHaveLength(1);
    expect(searchBandsOf(pageEl)[0].active).toBe(true);
    expect(pageEl.dataset.searchActive).toBe('true');
    expect(pageEl.querySelector(`.${TEXT_LAYER_CLASS} mark`)).toBeNull();
    clearSearchMarks();
    expect(searchBandsOf(pageEl)).toHaveLength(0);
    expect(pageEl.dataset.searchActive).toBeUndefined();
    expect(pagesEl.textContent).toBe('словоислово');

    searchBook('   ');
    expect(searchSession.hits).toHaveLength(0);
    expect(searchSession.index).toBeNull();
    stepSearch(1);
    expect(searchSession.index).toBeNull();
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
