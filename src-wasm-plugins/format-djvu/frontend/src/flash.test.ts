import { beforeEach, describe, expect, it, vi } from 'vitest';

import { flashNote } from './flash';

beforeEach(() => {
  document.body.replaceChildren();
  vi.useFakeTimers();
});

/** Подсветка заметки в разметке страницы. */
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
    // Первый кадр — гашение: заметка исчезает, а не перекрашивается.
    expect(mark.dataset.flashHidden).toBe('true');
    vi.advanceTimersByTime(2000);
    // К концу заметка снова видна.
    expect(mark.dataset.flashHidden).toBeUndefined();
    // Цвет подсветки не менялся: его и не было — заливка живёт в растре.
    expect(mark.style.background).toBe('');
  });

  it('идёт коротко: подсказка не задерживает взгляд', () => {
    const mark = markOf('n1');
    flashNote('n1');
    // Прежнее мигание занимало около 0,8 с; теперь весь цикл короче.
    vi.advanceTimersByTime(400);
    expect(mark.dataset.flashHidden).toBeUndefined();
  });

  it('ставит фигуре рамку области по её границам и держит её всё мигание', () => {
    // Слой фигуры занимает всю страницу, поэтому рамка — отдельный элемент по
    // области самой фигуры, а не `outline` у слоя.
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
    // Рамка стоит по области фигуры, а не по краю страницы.
    expect(frame?.style.left).toBe('20%');
    expect(frame?.style.top).toBe('10%');
    expect(frame?.style.width).toBe('50%');
    expect(frame?.style.height).toBe('30%');
    vi.advanceTimersByTime(2000);
    // Рамка снимается вместе с концом мигания.
    expect(overlay.querySelector('.note-shape-frame')).toBeNull();
  });

  it('возвращает заметку в паузе между гашениями', () => {
    const mark = markOf('n3');
    flashNote('n3');
    expect(mark.dataset.flashHidden).toBe('true');
    vi.advanceTimersByTime(100);
    // Пауза: заметка снова видна, гашение не держится постоянно.
    expect(mark.dataset.flashHidden).toBeUndefined();
    // Второе гашение — после паузы.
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
