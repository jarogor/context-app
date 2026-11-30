import { beforeEach, describe, expect, it, vi } from 'vitest';

import { flashNote } from './flash';

beforeEach(() => {
  document.body.replaceChildren();
  vi.useFakeTimers();
});

describe('вспышка заметки в EPUB', () => {
  it('мигает дважды и снимает вспышку с подсветки', () => {
    const mark = document.createElement('mark');
    mark.className = 'context-note';
    mark.dataset.noteId = 'n1';
    document.body.append(mark);

    flashNote(() => document, 'n1');
    // Первый кадр — гашение: подсветка снята, цвет не подменяется.
    expect(mark.classList.contains('context-note-flash')).toBe(true);
    vi.advanceTimersByTime(1500);
    expect(mark.classList.contains('context-note-flash')).toBe(false);
  });

  it('идёт коротко: подсказка не задерживает взгляд', () => {
    const mark = document.createElement('mark');
    mark.className = 'context-note';
    mark.dataset.noteId = 'n1';
    document.body.append(mark);

    flashNote(() => document, 'n1');
    vi.advanceTimersByTime(400);
    expect(mark.classList.contains('context-note-flash')).toBe(false);
  });

  it('ставит фигуре рамку области и держит её всё мигание', () => {
    const shape = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    shape.setAttribute('class', 'context-overlay context-note-shape');
    (shape as unknown as HTMLElement).dataset.noteId = 'n2';
    document.body.append(shape);

    flashNote(() => document, 'n2');
    expect(shape.classList.contains('context-shape-frame')).toBe(true);
    vi.advanceTimersByTime(100);
    expect(shape.classList.contains('context-shape-frame')).toBe(true);
    vi.advanceTimersByTime(1500);
    expect(shape.classList.contains('context-shape-frame')).toBe(false);
  });

  it('возвращает заметку в паузе между гашениями', () => {
    const first = document.createElement('mark');
    first.className = 'context-note';
    first.dataset.noteId = 'n3';
    document.body.append(first);

    flashNote(() => document, 'n3');
    expect(first.classList.contains('context-note-flash')).toBe(true);
    vi.advanceTimersByTime(100);
    // Пауза: заметка снова видна.
    expect(first.classList.contains('context-note-flash')).toBe(false);
    vi.advanceTimersByTime(30);
    expect(first.classList.contains('context-note-flash')).toBe(true);
  });
});
