import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

/** Содержимое файла токенов дизайн-системы. */
const tokens = readFileSync(resolve(process.cwd(), 'src/tokens.css'), 'utf8');

/** Объявление токена. */
function declaration(name: string): string {
  return new RegExp(`--${name}:\\s*([^;]+);`).exec(tokens)?.[1]?.trim() ?? '';
}

describe('ступени строк списков', () => {
  it('ставит неактивную строку на полосу, а выбранную — на приподнятую поверхность', () => {
    expect(declaration('tab-inactive-surface')).toBe('var(--panel)');
    expect(declaration('surface-selected-foreground')).toBe('var(--foreground)');
    expect(declaration('tab-active-surface')).toBe('var(--surface-selected)');
    expect(declaration('tab-active-foreground')).toBe('var(--foreground)');
  });

  it('берёт все ступени из установленной темы Skeleton', () => {
    expect(declaration('panel')).toBe('var(--color-surface-100-900)');
    expect(declaration('surface-hover')).toBe('var(--color-surface-300-700)');
    expect(declaration('surface-selected')).toBe('var(--color-surface-400-600)');
    expect(declaration('surface-inset')).toBe('var(--color-surface-100-900)');
    expect(declaration('control-surface')).toBe('var(--color-surface-300-700)');
  });

  it('не берёт для выбранной строки акцент', () => {
    expect(declaration('surface-selected')).not.toBe(declaration('primary'));
  });
});
