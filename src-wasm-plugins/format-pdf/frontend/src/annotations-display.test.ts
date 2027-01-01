import { describe, expect, it, vi } from 'vitest';

import {
  drawAnnotations,
  resetAnnotations,
  setAnnotationsForPage,
  showAnnotations,
  type ViewerAnnotation,
} from './annotations';

function page(number: number): HTMLElement {
  const el = document.createElement('div');
  el.className = 'page';
  el.dataset.page = String(number);
  Object.defineProperty(el, 'clientWidth', { value: 600 });
  Object.defineProperty(el, 'clientHeight', { value: 800 });
  const overlay = document.createElement('div');
  overlay.className = 'overlay';
  el.append(overlay);
  document.body.append(el);
  return el;
}

function annotation(overrides: Partial<ViewerAnnotation> = {}): ViewerAnnotation {
  return {
    id: 'a1',
    kind: 'highlight',
    page: 1,
    rects: [{ x: 0.1, y: 0.2, width: 0.3, height: 0.02 }],
    quote: 'текст',
    comment: '',
    author: '',
    color: '#ffff00',
    modified: '',
    ...overrides,
  };
}

describe('показ встроенных пометок на странице', () => {
  it('по умолчанию ничего не рисует', () => {
    resetAnnotations();
    const el = page(1);
    drawAnnotations(el);
    expect(el.querySelectorAll('[data-file-annotation="true"]')).toHaveLength(0);
    el.remove();
  });

  it('рисует только показанную пометку и ставит ей серую полосу', () => {
    resetAnnotations();
    setAnnotationsForPage(1, [
      annotation({ id: 'a1' }),
      annotation({ id: 'a2', color: '#00ff00' }),
    ]);
    const el = page(1);
    showAnnotations(['a2']);
    drawAnnotations(el);

    const bands = el.querySelectorAll('[data-file-annotation="true"]');
    expect(bands).toHaveLength(1);
    expect((bands[0] as HTMLElement).dataset.annotationId).toBe('a2');
    expect((bands[0] as HTMLElement).dataset.mark).toBe('bar');
    expect((bands[0] as HTMLElement).style.getPropertyValue('--file-annotation-color')).toBe(
      '',
    );
    const left = Number.parseFloat((bands[0] as HTMLElement).style.left);
    const width = Number.parseFloat((bands[0] as HTMLElement).style.width);
    expect(left).toBeGreaterThan(0);
    expect(left + width).toBeLessThan(0.1 * 600);
    el.remove();
  });

  it('не рисует заливку выделения слоем над текстом', () => {
    resetAnnotations();
    setAnnotationsForPage(1, [annotation({ id: 'a1' })]);
    const el = page(1);
    showAnnotations(['a1']);
    drawAnnotations(el);

    const elements = el.querySelectorAll('[data-file-annotation="true"]');
    expect(elements).toHaveLength(1);
    expect((elements[0] as HTMLElement).dataset.mark).toBe('bar');
    el.remove();
  });

  it('снимает показ по пустому списку идентификаторов', () => {
    resetAnnotations();
    setAnnotationsForPage(1, [annotation()]);
    const el = page(1);
    showAnnotations(['a1']);
    drawAnnotations(el);
    expect(el.querySelectorAll('[data-file-annotation="true"]')).toHaveLength(1);

    showAnnotations([]);
    drawAnnotations(el);
    expect(el.querySelectorAll('[data-file-annotation="true"]')).toHaveLength(0);
    el.remove();
  });

  it('рисует вид пометки: подчёркивание, зачёркивание, стикер', () => {
    resetAnnotations();
    setAnnotationsForPage(1, [
      annotation({ id: 'u', kind: 'underline' }),
      annotation({ id: 's', kind: 'strikeout' }),
      annotation({ id: 'n', kind: 'note', rects: [{ x: 0, y: 0, width: 0.1, height: 0.1 }] }),
    ]);
    const el = page(1);
    showAnnotations(['u', 's', 'n']);
    drawAnnotations(el);

    const elements = Array.from(el.querySelectorAll('[data-file-annotation="true"]')) as HTMLElement[];
    const lineKinds = elements
      .filter((band) => band.dataset.mark !== 'bar')
      .map((band) => band.dataset.kind);
    expect(lineKinds).toEqual(['underline', 'strikeout', 'note']);
    expect(elements.filter((band) => band.dataset.mark === 'bar')).toHaveLength(2);
    el.remove();
  });

  it('не сбрасывает выбор показа при повторном открытии книги', () => {
    resetAnnotations();
    setAnnotationsForPage(1, [annotation()]);
    const el = page(1);
    showAnnotations(['a1']);
    drawAnnotations(el);
    expect(el.querySelectorAll('[data-file-annotation="true"]')).toHaveLength(1);

    resetAnnotations();
    setAnnotationsForPage(1, [annotation()]);
    drawAnnotations(el);
    expect(el.querySelectorAll('[data-file-annotation="true"]')).toHaveLength(1);
    el.remove();
  });

  it('щелчок по полосе пометки сообщает приложению её идентификатор', () => {
    resetAnnotations();
    setAnnotationsForPage(1, [annotation({ id: 'a7' })]);
    const el = page(1);
    showAnnotations(['a7']);
    drawAnnotations(el);

    const posted: unknown[] = [];
    const original = window.parent.postMessage;
    const spy = vi
      .spyOn(window.parent, 'postMessage')
      .mockImplementation((message: unknown) => {
        posted.push(message);
      });
    try {
      const bar = el.querySelector('[data-mark="bar"]') as HTMLElement;
      expect(bar).not.toBeNull();
      bar.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    } finally {
      spy.mockRestore();
      window.parent.postMessage = original;
    }

    expect(posted).toContainEqual(
      expect.objectContaining({
        type: 'annotation-click',
        value: { annotationId: 'a7' },
      }),
    );
    el.remove();
  });

  it('не рисует пометки другой страницы', () => {
    resetAnnotations();
    setAnnotationsForPage(2, [annotation({ id: 'a1', page: 2 })]);
    const el = page(1);
    showAnnotations(['a1']);
    drawAnnotations(el);
    expect(el.querySelectorAll('[data-file-annotation="true"]')).toHaveLength(0);
    el.remove();
  });
});
