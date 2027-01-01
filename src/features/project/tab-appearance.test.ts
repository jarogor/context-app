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
    expect(tabTooltip({ title: 'Книга', name: 'Имя' })).toBe('Имя · Книга');
  });

  it('держит имя и книгу в полосе одной строкой через разделитель', () => {
    expect(tabStripLabel({ title: 'Книга', name: 'Имя' })).toBe('Имя · Книга');
    expect(tabStripLabel({ title: 'Книга' })).toBe('Книга');
    expect(tabStripLabel({ title: 'Книга', name: 'Книга' })).toBe('Книга');
  });

  it('не добавляет описание в подсказку', () => {
    const tab = { title: 'Книга', name: 'Имя', description: 'сравнение' };
    expect(tabTooltip(tab)).toBe('Имя · Книга');
  });

  it('даёт цвет метки только для заданного цвета', () => {
    expect(tabColorMark(undefined)).toBeUndefined();
    expect(tabColorMark('blue')?.fill).toContain('var(--accent-fill-blue');
    expect(tabColorMark('blue')?.ink).toContain('var(--accent-ink-blue');
  });

  it('берёт цвет метки из общего реестра, а не подбирает оттенок на месте', () => {
    expect(tabColorMark('blue', { active: true })).toEqual(
      accentMark('blue', { strength: 'soft' }),
    );
    expect(tabColorMark('blue', { active: false })).toEqual(
      accentMark('blue', { strength: 'tint' }),
    );
  });
});
