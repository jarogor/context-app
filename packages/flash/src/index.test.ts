import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  FLASH_MS,
  PULSE_GAP_MS,
  PULSE_MS,
  flashElements,
  flashTwice,
  isFlashHidden,
  isFlashing,
  isFraming,
} from './index';

beforeEach(() => {
  vi.useFakeTimers();
});

describe('двойное мигание заметки при переходе', () => {
  it('гасит и возвращает заметку дважды', () => {
    const states: string[] = [];
    flashTwice(
      () => states.push('погасла'),
      () => states.push('видна'),
    );

    expect(states).toEqual(['погасла']);
    vi.advanceTimersByTime(PULSE_MS);
    expect(states).toEqual(['погасла', 'видна']);
    vi.advanceTimersByTime(PULSE_GAP_MS);
    expect(states).toEqual(['погасла', 'видна', 'погасла']);
    vi.advanceTimersByTime(PULSE_MS);
    expect(states).toEqual(['погасла', 'видна', 'погасла', 'видна']);
  });

  it('идёт коротко: два гашения заметны, но не задерживают взгляд', () => {
    // Прежнее мигание занимало около 0,8 с — долго для подсказки, куда смотреть.
    expect(FLASH_MS).toBeLessThan(400);
    expect(FLASH_MS).toBeGreaterThan(200);
  });

  it('показывает заметку в начале и в конце: мигание, а не постоянная плашка', () => {
    const marks = new Set<Element>();
    const element = createDocument().createElement('div');
    flashElements(
      'n1',
      () => [element],
      () => false,
      {
        on: (target) => marks.add(target),
        off: (target) => marks.delete(target),
        frame: () => undefined,
        unframe: () => undefined,
      },
    );
    // Первый же кадр — гашение: заметка гаснет, а не перекрашивается.
    expect(marks.has(element)).toBe(false);
    vi.advanceTimersByTime(PULSE_MS);
    expect(marks.has(element)).toBe(true);
    vi.advanceTimersByTime(FLASH_MS);
    // К концу заметка снова видна.
    expect(marks.has(element)).toBe(true);
  });

  it('сообщает, что заметка скрыта: по этому признаку гашение восстанавливается', () => {
    const element = createDocument().createElement('div');
    flashElements(
      'n2',
      () => [element],
      () => false,
      {
        on: () => undefined,
        off: () => undefined,
        frame: () => undefined,
        unframe: () => undefined,
      },
    );
    expect(isFlashHidden('n2')).toBe(true);
    expect(isFlashing('n2')).toBe(true);
    vi.advanceTimersByTime(PULSE_MS);
    // В паузе заметка видна: гашение не переносится на перерисованный узел.
    expect(isFlashHidden('n2')).toBe(false);
    vi.advanceTimersByTime(FLASH_MS);
    expect(isFlashing('n2')).toBe(false);
  });

  it('держит рамку области фигуры всё время мигания', () => {
    const shape = createDocument().createElement('div');
    const events: string[] = [];
    flashElements(
      'n3',
      () => [shape],
      () => true,
      {
        on: () => events.push('видна'),
        off: () => events.push('погасла'),
        frame: () => events.push('рамка'),
        unframe: () => events.push('без рамки'),
      },
    );

    expect(events).toEqual(['рамка', 'погасла']);
    vi.advanceTimersByTime(FLASH_MS);
    // Рамка снимается в самом конце, а не вместе с первым гашением.
    expect(events).toEqual(['рамка', 'погасла', 'видна', 'погасла', 'видна', 'без рамки']);
    expect(isFraming('n3')).toBe(false);
  });

  it('не рисует рамку подсветке цитаты', () => {
    const mark = createDocument().createElement('div');
    const events: string[] = [];
    flashElements(
      'n4',
      () => [mark],
      () => false,
      {
        on: () => events.push('видна'),
        off: () => events.push('погасла'),
        frame: () => events.push('рамка'),
        unframe: () => events.push('без рамки'),
      },
    );

    vi.advanceTimersByTime(FLASH_MS);
    expect(events).toEqual(['погасла', 'видна', 'погасла', 'видна']);
  });

  it('перерисовывает заметку после каждой смены фазы', () => {
    // Страничные форматы рисуют подсветку в растре: без перерисовки гашение
    // осталось бы только в разметке и было бы невидимым.
    const element = createDocument().createElement('div');
    const redraws: number[] = [];
    flashElements(
      'n5',
      () => [element],
      () => false,
      {
        on: () => undefined,
        off: () => undefined,
        frame: () => undefined,
        unframe: () => undefined,
        redraw: () => redraws.push(1),
      },
    );
    expect(redraws).toHaveLength(1);
    vi.advanceTimersByTime(FLASH_MS);
    // Четыре смены фазы: гашение, возврат, гашение, возврат.
    expect(redraws).toHaveLength(4);
  });
});

/** Пустой документ для элементов мигания. */
function createDocument(): Document {
  return document.implementation.createHTMLDocument('книга');
}
