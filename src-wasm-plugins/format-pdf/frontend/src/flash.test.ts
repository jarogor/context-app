import { beforeEach, describe, expect, it, vi } from 'vitest';

import { flashNote } from './flash';

beforeEach(() => {
  document.body.replaceChildren();
  vi.useFakeTimers();
});

function markOf(noteId: string): HTMLElement {
  const mark = document.createElement('div');
  mark.className = 'note';
  mark.dataset.noteId = noteId;
  document.body.append(mark);
  return mark;
}

describe('мигание заметки в PDF', () => {
  it('гасит и возвращает подсветку дважды, не меняя её цвет', () => {
    const mark = markOf('n1');

    flashNote('n1');
    expect(mark.dataset.flashHidden).toBe('true');
    vi.advanceTimersByTime(2000);
    expect(mark.dataset.flashHidden).toBeUndefined();
    expect(mark.style.background).toBe('');
  });

  it('идёт коротко: подсказка не задерживает взгляд', () => {
    const mark = markOf('n1');
    flashNote('n1');
    vi.advanceTimersByTime(400);
    expect(mark.dataset.flashHidden).toBeUndefined();
  });

  it('ставит фигуре рамку области по её границам и держит её всё мигание', () => {
    const page = document.createElement('div');
    page.className = 'page';
    const overlay = document.createElement('div');
    overlay.className = 'overlay';
    page.append(overlay);
    document.body.append(page);
    Object.defineProperty(page, 'getBoundingClientRect', {
      value: () => ({ left: 0, top: 0, width: 200, height: 200, right: 200, bottom: 200 }),
    });
    const shape = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    shape.setAttribute('class', 'note-shape');
    (shape as unknown as HTMLElement).dataset.noteId = 'n2';
    const graphic = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    Object.defineProperty(graphic, 'getBoundingClientRect', {
      value: () => ({ left: 40, top: 20, width: 100, height: 60, right: 140, bottom: 80 }),
    });
    shape.append(graphic);
    overlay.append(shape);

    flashNote('n2');
    const frame = overlay.querySelector('.note-shape-frame') as HTMLElement | null;
    expect(frame).not.toBeNull();
    expect(frame?.style.left).toBe('20%');
    expect(frame?.style.top).toBe('10%');
    expect(frame?.style.width).toBe('50%');
    expect(frame?.style.height).toBe('30%');
    vi.advanceTimersByTime(2000);
    expect(overlay.querySelector('.note-shape-frame')).toBeNull();
  });

  it('возвращает заметку в паузе между гашениями', () => {
    const mark = markOf('n3');
    flashNote('n3');
    expect(mark.dataset.flashHidden).toBe('true');
    vi.advanceTimersByTime(100);
    expect(mark.dataset.flashHidden).toBeUndefined();
    vi.advanceTimersByTime(30);
    expect(mark.dataset.flashHidden).toBe('true');
  });

  it('повторяет мигание, пока заметка не нарисована', () => {
    flashNote('late');
    const mark = markOf('late');
    vi.advanceTimersByTime(60);
    expect(mark.dataset.flashHidden).toBe('true');
  });
});
