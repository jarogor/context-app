import { describe, expect, it } from 'vitest';
import { tabColorMark, tabLabel, tabStripLabel, tabTooltip } from './tab-appearance';
import { accentMark } from '@context/ui';

describe('вид вкладки', () => {
  it('показывает название книги, если имя не задано', () => {
    expect(tabLabel({ title: 'Книга' })).toBe('Книга');
    expect(tabLabel({ title: 'Книга', name: '   ' })).toBe('Книга');
  });

  it('пользовательское имя перекрывает название книги', () => {
    expect(tabLabel({ title: 'Книга', name: 'Черновик' })).toBe('Черновик');
  });

  it('даёт подсказку без описания равной названию книги', () => {
    expect(tabTooltip({ title: 'Книга' })).toBe('Книга');
  });

  it('в подсказке переименованной вкладки называет книгу после разделителя', () => {
    // Имя вкладки перекрывает название книги, поэтому подсказка обязана назвать
    // книгу: иначе по вкладке нельзя понять, что за книга открыта.
    expect(tabTooltip({ title: 'Книга', name: 'Имя' })).toBe('Имя · Книга');
  });

  it('держит имя и книгу в полосе одной строкой через разделитель', () => {
    // Вторая строка ломала высоту шапки: подпись обязана быть одной строкой.
    expect(tabStripLabel({ title: 'Книга', name: 'Имя' })).toBe('Имя · Книга');
    expect(tabStripLabel({ title: 'Книга' })).toBe('Книга');
    // Имя, совпадающее с книгой, не дублируется.
    expect(tabStripLabel({ title: 'Книга', name: 'Книга' })).toBe('Книга');
  });

  it('не добавляет описание в подсказку', () => {
    const tab = { title: 'Книга', name: 'Имя', description: 'сравнение' };
    expect(tabTooltip(tab)).toBe('Имя · Книга');
  });

  it('даёт цвет метки только для заданного цвета', () => {
    expect(tabColorMark(undefined)).toBeUndefined();
    // Метка — пара «заливка и подпись», а не один цвет: так она читается.
    expect(tabColorMark('blue')?.fill).toContain('var(--accent-fill-blue');
    expect(tabColorMark('blue')?.ink).toContain('var(--accent-ink-blue');
  });

  it('берёт цвет метки из общего реестра, а не подбирает оттенок на месте', () => {
    // Метка строится из общего реестра: активная вкладка — плотная ступень,
    // неактивная — тихая. Значения те же, что у кнопки меню библиотеки.
    expect(tabColorMark('blue', { active: true })).toEqual(
      accentMark('blue', { strength: 'soft' }),
    );
    expect(tabColorMark('blue', { active: false })).toEqual(
      accentMark('blue', { strength: 'tint' }),
    );
  });
});
