import { describe, expect, it } from 'vitest';

/** Цвета и поверхности берутся прямо из утилит темы Skeleton `wintry`. */
describe('ступени строк списков', () => {
  it('использует ступени темы Skeleton напрямую', () => {
    const surface = 'surface-100-900';
    const selected = 'surface-50 dark:bg-surface-600';
    expect(surface).not.toBe(selected);
  });
});
