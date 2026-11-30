import { beforeEach, describe, expect, it, vi } from 'vitest';

import { flashNote } from './flash';

beforeEach(() => {
  document.body.replaceChildren();
  vi.useFakeTimers();
});

describe('вспышка заметки в PDF', () => {
  it('мигает дважды и снимает вспышку с подсветки цитаты', () => {
    const mark = document.createElement('div');
    mark.className = 'note';
    mark.dataset.noteId = 'n1';
    document.body.append(mark);

    flashNote('n1');
    expect(mark.dataset.flash).toBe('true');
    vi.advanceTimersByTime(1000);
    // Два импульса закончились: вспышка снята, остаток не висит.
    expect(mark.dataset.flash).toBeUndefined();
  });

  it('идёт дольше прежних 300 мс: одного кадра не хватает, чтобы заметить', () => {
    const mark = document.createElement('div');
    mark.className = 'note';
    mark.dataset.noteId = 'n1';
    document.body.append(mark);

    flashNote('n1');
    vi.advanceTimersByTime(250);
    // В прежней вспышке к этому моменту всё уже погасло: импульс длился 300 мс
    // целиком, а здесь столько длится только первый из двух.
    expect(mark.dataset.flash).toBe('true');
  });

  it('ставит фигуре рамку области и держит её всю вспышку', () => {
    const shape = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    shape.setAttribute('class', 'note-shape');
    (shape as unknown as HTMLElement).dataset.noteId = 'n2';
    document.body.append(shape);

    flashNote('n2');
    expect((shape as unknown as HTMLElement).dataset.flashFrame).toBe('true');
    vi.advanceTimersByTime(320);
    // Рамка не гаснет вместе с первым импульсом.
    expect((shape as unknown as HTMLElement).dataset.flashFrame).toBe('true');
    vi.advanceTimersByTime(1000);
    expect((shape as unknown as HTMLElement).dataset.flashFrame).toBeUndefined();
  });

  it('включает второй импульс на элементе, перерисованном после первого', () => {
    const first = document.createElement('div');
    first.className = 'note';
    first.dataset.noteId = 'n3';
    document.body.append(first);

    flashNote('n3');
    // Наложения перерисовываются: прежний узел заменён новым.
    const second = document.createElement('div');
    second.className = 'note';
    second.dataset.noteId = 'n3';
    first.replaceWith(second);

    vi.advanceTimersByTime(400);
    // Второй импульс снова зажёг заметку — уже на новом узле.
    expect(second.dataset.flash).toBe('true');
  });

  it('повторяет вспышку, пока заметка не нарисована', () => {
    flashNote('late');
    const mark = document.createElement('div');
    mark.className = 'note';
    mark.dataset.noteId = 'late';
    document.body.append(mark);

    vi.advanceTimersByTime(60);
    expect(mark.dataset.flash).toBe('true');
  });
});
