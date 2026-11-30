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
    expect(mark.classList.contains('context-note-flash')).toBe(true);
    vi.advanceTimersByTime(1500);
    expect(mark.classList.contains('context-note-flash')).toBe(false);
  });

  it('идёт дольше прежних 300 мс', () => {
    const mark = document.createElement('mark');
    mark.className = 'context-note';
    mark.dataset.noteId = 'n1';
    document.body.append(mark);

    flashNote(() => document, 'n1');
    vi.advanceTimersByTime(250);
    expect(mark.classList.contains('context-note-flash')).toBe(true);
  });

  it('ставит фигуре рамку области и держит её всю вспышку', () => {
    const shape = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    shape.setAttribute('class', 'context-overlay context-note-shape');
    (shape as unknown as HTMLElement).dataset.noteId = 'n2';
    document.body.append(shape);

    flashNote(() => document, 'n2');
    expect(shape.classList.contains('context-shape-frame')).toBe(true);
    vi.advanceTimersByTime(320);
    expect(shape.classList.contains('context-shape-frame')).toBe(true);
    vi.advanceTimersByTime(1500);
    expect(shape.classList.contains('context-shape-frame')).toBe(false);
  });

  it('включает второй импульс на элементе, перерисованном после первого', () => {
    const first = document.createElement('mark');
    first.className = 'context-note';
    first.dataset.noteId = 'n3';
    document.body.append(first);

    flashNote(() => document, 'n3');
    const second = document.createElement('mark');
    second.className = 'context-note';
    second.dataset.noteId = 'n3';
    first.replaceWith(second);

    vi.advanceTimersByTime(400);
    expect(second.classList.contains('context-note-flash')).toBe(true);
  });
});
