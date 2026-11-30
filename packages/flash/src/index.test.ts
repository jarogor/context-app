import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  FLASH_MS,
  PULSE_GAP_MS,
  PULSE_MS,
  flashElements,
  flashTwice,
  isFlashing,
  isFraming,
} from './index';

beforeEach(() => {
  vi.useFakeTimers();
});

describe('двойная вспышка заметки при переходе', () => {
  it('включает, гасит и снова включает вспышку', () => {
    const states: string[] = [];
    flashTwice(
      () => states.push('вкл'),
      () => states.push('выкл'),
    );

    expect(states).toEqual(['вкл']);
    vi.advanceTimersByTime(PULSE_MS);
    expect(states).toEqual(['вкл', 'выкл']);
    vi.advanceTimersByTime(PULSE_GAP_MS);
    expect(states).toEqual(['вкл', 'выкл', 'вкл']);
    vi.advanceTimersByTime(PULSE_MS);
    expect(states).toEqual(['вкл', 'выкл', 'вкл', 'выкл']);
  });

  it('делает импульс вдвое длиннее прежней вспышки', () => {
    // Прежняя вспышка длилась 300 мс одним импульсом и гасла слишком быстро.
    expect(PULSE_MS).toBeGreaterThanOrEqual(240);
    expect(FLASH_MS).toBeGreaterThan(500);
  });

  it('ищет элементы заново перед каждым импульсом', () => {
    // Страничные форматы перерисовывают наложения: прежний узел к второму
    // импульсу уже не в документе, и мигание в нём невидимо.
    const document = createDocument();
    const marks = new Set<Element>();
    const found: Element[][] = [];
    const element = document.createElement('div');
    flashElements(
      'n1',
      () => {
        found.push([element]);
        return [element];
      },
      () => false,
      {
        on: (target) => marks.add(target),
        off: (target) => marks.delete(target),
        frame: () => undefined,
        unframe: () => undefined,
      },
    );
    // Поиск идёт и для вспышки, и для рамки: первый проход зовёт его дважды.
    expect(found.length).toBeGreaterThanOrEqual(1);
    const before = found.length;
    vi.advanceTimersByTime(PULSE_MS);
    // Второй импульс ищет заново, а не машет прежним списком.
    expect(found.length).toBeGreaterThan(before);
    expect(marks.size).toBe(0);
    vi.advanceTimersByTime(PULSE_GAP_MS);
    expect(marks.has(element)).toBe(true);
  });

  it('сообщает, что заметка мигает: по этому признаку вспышка восстанавливается', () => {
    const document = createDocument();
    const mark = document.createElement('div');
    flashElements(
      'n2',
      () => [mark],
      () => false,
      {
        on: () => undefined,
        off: () => undefined,
        frame: () => undefined,
        unframe: () => undefined,
      },
    );
    expect(isFlashing('n2')).toBe(true);
    vi.advanceTimersByTime(FLASH_MS);
    // Признак снят вместе со вспышкой: на новой отрисовке мигать уже нечему.
    expect(isFlashing('n2')).toBe(false);
  });

  it('снимает признак вспышки в паузе между импульсами', () => {
    // Иначе перерисованное наложение получало бы вспышку и в паузе, и заметка
    // не гасла бы вовсе.
    const document = createDocument();
    const mark = document.createElement('div');
    flashElements(
      'n3',
      () => [mark],
      () => false,
      {
        on: () => undefined,
        off: () => undefined,
        frame: () => undefined,
        unframe: () => undefined,
      },
    );
    vi.advanceTimersByTime(PULSE_MS);
    expect(isFlashing('n3')).toBe(false);
    vi.advanceTimersByTime(PULSE_GAP_MS);
    expect(isFlashing('n3')).toBe(true);
    vi.advanceTimersByTime(PULSE_MS);
    expect(isFlashing('n3')).toBe(false);
  });

  it('держит рамку области фигуры всё время вспышки', () => {
    const document = createDocument();
    const shape = document.createElement('div');
    const events: string[] = [];
    flashElements(
      'n1',
      () => [shape],
      () => true,
      {
        on: () => events.push('вкл'),
        off: () => events.push('выкл'),
        frame: () => events.push('рамка'),
        unframe: () => events.push('без рамки'),
      },
    );

    // Первый проход ставит рамку и вспышку.
    expect(events).toEqual(['рамка', 'вкл']);
    vi.advanceTimersByTime(FLASH_MS);
    // Рамка снимается в самом конце, а не вместе с первым импульсом.
    expect(events).toEqual(['рамка', 'вкл', 'выкл', 'вкл', 'выкл', 'без рамки']);
    expect(isFraming('n1')).toBe(false);
  });

  it('не рисует рамку подсветке цитаты', () => {
    const document = createDocument();
    const mark = document.createElement('div');
    const events: string[] = [];
    flashElements(
      'n1',
      () => [mark],
      () => false,
      {
        on: () => events.push('вкл'),
        off: () => events.push('выкл'),
        frame: () => events.push('рамка'),
        unframe: () => events.push('без рамки'),
      },
    );

    vi.advanceTimersByTime(FLASH_MS);
    expect(events).toEqual(['вкл', 'выкл', 'вкл', 'выкл']);
  });
});

/** Пустой документ для элементов вспышки. */
function createDocument(): Document {
  return document.implementation.createHTMLDocument('книга');
}
