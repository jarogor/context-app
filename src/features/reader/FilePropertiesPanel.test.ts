import { fireEvent, render, screen } from '@testing-library/svelte';
import { tick } from 'svelte';
import { describe, expect, it, vi } from 'vitest';

import FilePropertiesPanel from './FilePropertiesPanel.svelte';
import {
  emptyProperties,
  type FileAnnotation,
  type FilePropertiesSnapshot,
} from './file-properties';

/** Снимок свойств текучей книги с содержанием. */
function flowingSnapshot(): FilePropertiesSnapshot {
  return {
    ...emptyProperties('epub'),
    flowing: true,
    chapters: [
      { index: 0, title: 'Введение' },
      { index: 1, title: 'Первая глава' },
    ],
  };
}

/** Снимок свойств страничной книги с закладками, превью и пометками. */
function pagedSnapshot(): FilePropertiesSnapshot {
  return {
    ...emptyProperties('pdf'),
    bookmarksSupported: true,
    bookmarks: [
      {
        title: 'Часть',
        page: 1,
        children: [{ title: 'Глава', page: 3, children: [] }],
      },
    ],
    pageCount: 3,
    thumbnails: true,
    annotationsSupported: true,
    annotationsDone: true,
    annotationsProcessed: 3,
    annotationsTotal: 3,
    annotations: [
      {
        id: 'a1',
        kind: 'highlight',
        page: 2,
        rects: [{ x: 0.1, y: 0.1, width: 0.2, height: 0.02 }],
        quote: 'выделенный текст',
        comment: 'комментарий',
        author: 'Читатель',
        color: '#ffff00',
        modified: '',
      },
      {
        id: 'a2',
        kind: 'note',
        page: 3,
        rects: [{ x: 0.5, y: 0.5, width: 0.1, height: 0.1 }],
        quote: '',
        comment: 'стикер',
        author: '',
        color: '',
        modified: '',
      },
    ],
  };
}

/** Признак вызова с обработчиком вкладки. */
function noop() {
  return undefined;
}

describe('панель свойств файла', () => {
  it('показывает содержание текучей книги и переходит к главе', async () => {
    const onGoToChapter = vi.fn();
    render(FilePropertiesPanel, {
      props: { snapshot: flowingSnapshot(), tab: 'contents', currentPage: null, onGoToChapter },
    });

    expect(screen.getByTestId('properties-tabs')).toBeTruthy();
    const rows = screen.getAllByTestId('properties-content-row');
    expect(rows).toHaveLength(2);

    await fireEvent.click(screen.getByText('Первая глава'));
    expect(onGoToChapter).toHaveBeenCalledWith({ index: 1, title: 'Первая глава' });
  });

  it('переносит длинное название раздела, а не обрезает его', () => {
    // По обрезанному «…» нельзя понять, куда ведёт пункт: название переносится
    // на несколько строк, а иконка остаётся у первой строки.
    const longTitle = 'Глава двенадцатая: о том, как долгий заголовок не помещается в одну строку';
    render(FilePropertiesPanel, {
      props: {
        snapshot: {
          ...flowingSnapshot(),
          chapters: [{ index: 0, title: longTitle }],
        },
        tab: 'contents',
        currentPage: null,
        onGoToChapter: noop,
      },
    });

    const title = screen.getByText(longTitle);
    expect(title.className).toContain('break-words');
    expect(title.className).not.toContain('truncate');
    expect(title.className).toContain('flex-1');
  });

  it('показывает вкладки по возможностям формата', () => {
    render(FilePropertiesPanel, {
      props: { snapshot: pagedSnapshot(), tab: null, currentPage: 1 },
    });

    expect(screen.getByTestId('properties-tab-bookmarks')).toBeTruthy();
    expect(screen.getByTestId('properties-tab-pages')).toBeTruthy();
    expect(screen.getByTestId('properties-tab-annotations')).toBeTruthy();
    // Содержания у страничной книги нет: вкладка не появляется.
    expect(screen.queryByTestId('properties-tab-contents')).toBeNull();
  });

  it('показывает закладки с вложенностью и переходит по странице', async () => {
    const onGoToBookmark = vi.fn();
    render(FilePropertiesPanel, {
      props: {
        snapshot: pagedSnapshot(),
        tab: 'bookmarks',
        currentPage: 1,
        onGoToBookmark,
      },
    });

    const rows = screen.getAllByTestId('properties-bookmark-row');
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('Часть');

    await fireEvent.click(rows[1]);
    expect(onGoToBookmark).toHaveBeenCalledWith({ title: 'Глава', page: 3, children: [] });
  });

  it('заказывает недостающие миниатюры и переходит по нажатию на страницу', async () => {
    const onRequestThumbs = vi.fn();
    const onGoToPage = vi.fn();
    render(FilePropertiesPanel, {
      props: {
        snapshot: pagedSnapshot(),
        tab: 'pages',
        currentPage: 1,
        onRequestThumbs,
        onGoToPage,
      },
    });

    expect(onRequestThumbs).toHaveBeenCalledWith([1, 2, 3], expect.any(Number));

    const pages = screen.getAllByTestId('properties-page');
    expect(pages).toHaveLength(3);
    await fireEvent.click(pages[1]);
    expect(onGoToPage).toHaveBeenCalledWith(2);
  });

  it('показывает пометки и переключает их показ на странице', async () => {
    const onToggleAnnotation = vi.fn();
    render(FilePropertiesPanel, {
      props: {
        snapshot: pagedSnapshot(),
        tab: 'annotations',
        currentPage: 1,
        onToggleAnnotation,
      },
    });

    const rows = screen.getAllByTestId('properties-annotation-row');
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('выделенный текст');
    expect(rows[0].textContent).toContain('комментарий');

    // По умолчанию пометки не показаны: это чужой слой файла.
    expect(onToggleAnnotation).not.toHaveBeenCalled();

    // Нажатие на строку показывает ровно эту пометку.
    await fireEvent.click(rows[0]);
    expect(onToggleAnnotation).toHaveBeenCalledWith(expect.objectContaining({ id: 'a1' }), true);

    // Галочка снимает показ.
    const toggle = screen.getAllByTestId('properties-annotation-toggle')[0];
    await fireEvent.change(toggle, { target: { checked: false } });
    expect(onToggleAnnotation).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 'a1' }),
      false,
    );
  });

  it('фильтрует пометки по комментарию', async () => {
    render(FilePropertiesPanel, {
      props: { snapshot: pagedSnapshot(), tab: 'annotations', currentPage: 1 },
    });

    await fireEvent.input(screen.getByPlaceholderText('Поиск по разделам файла'), {
      target: { value: 'стикер' },
    });

    const rows = screen.getAllByTestId('properties-annotation-row');
    expect(rows).toHaveLength(1);
    expect(rows[0].textContent).toContain('стикер');
  });

  it('показ пометок приходит в снимке и не теряется при пересоздании панели', async () => {
    // Дефект: набор показанного жил в самой панели. Панель пересоздаётся при
    // смене вкладки и при закрытии свойств, и после этого она показывала
    // «0 из N», а пометки на странице оставались — состояние расходилось.
    const snapshot: FilePropertiesSnapshot = {
      ...pagedSnapshot(),
      shownAnnotations: ['a1'],
    };
    const onToggleAnnotation = vi.fn();
    const { unmount } = render(FilePropertiesPanel, {
      props: { snapshot, tab: 'annotations', currentPage: 1, onToggleAnnotation },
    });

    const toggles = screen.getAllByTestId('properties-annotation-toggle');
    expect((toggles[0] as HTMLInputElement).checked).toBe(true);
    expect((toggles[1] as HTMLInputElement).checked).toBe(false);
    expect(screen.getByTestId('properties-annotations-status').textContent).toContain('1/2');
    expect(screen.getByTestId('properties-annotations-visibility').getAttribute('aria-label')).toBe(
      'Скрыть все',
    );

    // Повторное открытие панели читает тот же набор из снимка: выбор пользователя
    // не сбрасывается ни закрытием, ни сменой вкладки.
    unmount();
    render(FilePropertiesPanel, {
      props: { snapshot, tab: 'annotations', currentPage: 1, onToggleAnnotation },
    });
    expect(
      (screen.getAllByTestId('properties-annotation-toggle')[0] as HTMLInputElement).checked,
    ).toBe(true);
    expect(onToggleAnnotation).not.toHaveBeenCalled();
  });

  it('снимает показ всех пометок только по кнопке глаза', async () => {
    const onToggleAnnotation = vi.fn();
    render(FilePropertiesPanel, {
      props: {
        snapshot: { ...pagedSnapshot(), shownAnnotations: ['a1', 'a2'] },
        tab: 'annotations',
        currentPage: 1,
        onToggleAnnotation,
      },
    });

    await fireEvent.click(screen.getByTestId('properties-annotations-visibility'));
    expect(onToggleAnnotation).toHaveBeenCalledTimes(2);
    expect(onToggleAnnotation).toHaveBeenCalledWith(expect.objectContaining({ id: 'a1' }), false);
    expect(onToggleAnnotation).toHaveBeenCalledWith(expect.objectContaining({ id: 'a2' }), false);
  });

  it('обрезает подсказку длинной цитаты', async () => {
    // Дефект: в подсказку шёл весь текст пометки. Выделение бывает размером со
    // всю книгу, и подсказка занимала экран целиком.
    const long = Array.from({ length: 300 }, (_, index) => `слово${index}`).join(' ');
    const snapshot: FilePropertiesSnapshot = {
      ...pagedSnapshot(),
      annotations: [
        {
          id: 'long',
          kind: 'highlight',
          page: 1,
          rects: [{ x: 0.1, y: 0.1, width: 0.2, height: 0.02 }],
          quote: long,
          comment: '',
          author: '',
          color: '',
          modified: '',
        },
      ],
    };
    render(FilePropertiesPanel, {
      props: { snapshot, tab: 'annotations', currentPage: 1 },
    });

    const row = screen.getAllByTestId('properties-annotation-row')[0];
    const hints = Array.from(row.querySelectorAll('[title]')).map(
      (node) => node.getAttribute('title') ?? '',
    );
    const hint = hints.find((value) => value.startsWith('слово0')) ?? '';
    expect(hint.length).toBeGreaterThan(0);
    expect(hint.length).toBeLessThanOrEqual(181);
    expect(hint.endsWith('…')).toBe(true);
    // В списке по-прежнему полный текст: обрезается только подсказка.
    expect(row.textContent).toContain('слово299');
  });

  it('прокручивает список к пометке, к которой привёл клик по полосе', async () => {
    // Клик по полосе пометки сразу открывает вкладку пометок, но запись может
    // быть далеко в списке: её нужно подкрутить в видимую часть.
    // jsdom не умеет прокручивать: вызов перехватывается и записывается.
    const scrolled: Element[] = [];
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function mockScroll(this: Element) {
      scrolled.push(this);
    };
    try {
      const { rerender } = render(FilePropertiesPanel, {
        props: { snapshot: pagedSnapshot(), tab: 'annotations', currentPage: 1 },
      });

      await rerender({
        snapshot: pagedSnapshot(),
        tab: 'annotations',
        currentPage: 1,
        revealAnnotationId: 'a2',
      });
      await tick();
      await new Promise((resolve) => setTimeout(resolve, 20));

      const items = screen.getAllByTestId('properties-annotation-item');
      expect(scrolled).toContain(items[1]);
      // Своего выделения у строки нет: видно только включённые пометки.
      expect(items[1].dataset.selected).toBeUndefined();
      expect(items[0].dataset.selected).toBeUndefined();
    } finally {
      Element.prototype.scrollIntoView = original;
    }
  });

  it('ставит место пометки в одну строку с меткой типа', () => {
    // Место было отдельной строкой под текстом: строка добавляла высоты без
    // пользы. Теперь оно стоит справа от метки типа над текстом.
    render(FilePropertiesPanel, {
      props: { snapshot: pagedSnapshot(), tab: 'annotations', currentPage: 1 },
    });

    const row = screen.getAllByTestId('properties-annotation-row')[0];
    const place = screen.getAllByTestId('properties-annotation-place')[0];
    expect(place.textContent).toContain('Стр. 2');
    // Место и метка — в одном контейнере-строке, а не в разных блоках.
    const kind = screen.getAllByTestId('properties-annotation-kind')[0];
    expect(place.parentElement).toBe(kind.parentElement);
    expect(place.parentElement?.className).toContain('flex');
    // Место больше не идёт отдельной строкой после текста.
    expect(row.textContent).not.toMatch(/highlighted text[\s\S]*Стр\. 2/);
  });

  it('не показывает панель с пустым набором вкладок', () => {
    render(FilePropertiesPanel, {
      props: { snapshot: emptyProperties('mobi'), tab: null, currentPage: null },
    });
    expect(screen.getByTestId('properties-empty')).toBeTruthy();
  });

  it('запускает анализ пометок при открытии вкладки', () => {
    const onAnalyzeAnnotations = vi.fn();
    const snapshot: FilePropertiesSnapshot = {
      ...pagedSnapshot(),
      annotationsDone: false,
      annotationsProcessed: 0,
      annotations: [],
    };
    render(FilePropertiesPanel, {
      props: {
        snapshot,
        tab: 'annotations',
        currentPage: 1,
        onAnalyzeAnnotations,
      },
    });
    expect(onAnalyzeAnnotations).toHaveBeenCalled();
  });

  it('показывает прогресс разбора и кнопку остановки', () => {
    const snapshot: FilePropertiesSnapshot = {
      ...pagedSnapshot(),
      annotationsDone: false,
      annotationsProcessed: 4,
      annotationsTotal: 20,
      annotations: [],
    };
    render(FilePropertiesPanel, {
      props: { snapshot, tab: 'annotations', currentPage: 1 },
    });
    expect(screen.getByTestId('properties-annotations-status').textContent).toContain('4');
    expect(screen.getByTestId('properties-annotations-stop')).toBeTruthy();
  });

  it('не заказывает повторно страницы, которые не нарисовались', async () => {
    const onRequestThumbs = vi.fn();
    const { rerender } = render(FilePropertiesPanel, {
      props: {
        snapshot: pagedSnapshot(),
        tab: 'pages',
        currentPage: 1,
        onRequestThumbs,
      },
    });

    const first = onRequestThumbs.mock.calls.length;
    expect(first).toBeGreaterThan(0);
    // Ни одна картинка не пришла: без запрета повторов панель заказывала бы те
    // же страницы на каждое обновление снимка — бесконечный цикл отрисовки.
    await rerender({
      snapshot: { ...pagedSnapshot() },
      tab: 'pages',
      currentPage: 1,
      onRequestThumbs,
    });
    await rerender({
      snapshot: { ...pagedSnapshot() },
      tab: 'pages',
      currentPage: 1,
      onRequestThumbs,
    });
    expect(onRequestThumbs.mock.calls.length).toBe(first);
  });

  it('показывает пометку на странице при наличии в снимке', async () => {
    const annotation: FileAnnotation = {
      id: 'a1',
      kind: 'underline',
      page: 1,
      rects: [],
      quote: 'подчёркнутое',
      comment: '',
      author: '',
      color: '',
      modified: '',
    };
    const snapshot: FilePropertiesSnapshot = {
      ...emptyProperties('pdf'),
      annotationsSupported: true,
      annotationsDone: true,
      annotationsProcessed: 1,
      annotationsTotal: 1,
      annotations: [annotation],
    };
    render(FilePropertiesPanel, {
      props: { snapshot, tab: 'annotations', currentPage: 1 },
    });
    const rows = screen.getAllByTestId('properties-annotation-row');
    expect(rows[0].textContent).toContain('подчёркнутое');
    // Тип пометки — короткая метка «Подчёркнуто», а не «Подчёркивание».
    expect(rows[0].textContent).toContain('Подчёркнуто');
    expect(noop()).toBeUndefined();
  });
});
