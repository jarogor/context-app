import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

/** Содержимое файла токенов дизайн-системы. */
const tokens = readFileSync(resolve(process.cwd(), 'src/tokens.css'), 'utf8');

/** Значение токена (первое объявление). */
function declaration(name: string): string {
  return new RegExp(`--${name}:\\s*([^;]+);`).exec(tokens)?.[1]?.trim() ?? '';
}

describe('токены оформления', () => {
  it('не задаёт собственных цветов: все роли ссылаются на установленную тему', () => {
    // Цвета принадлежат теме Skeleton `hamlindigo`, подключённой в оболочке.
    expect(tokens).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(tokens).not.toMatch(/\boklch\(/);
  });

  it('берёт поверхности и текст из ступеней установленной темы', () => {
    expect(declaration('background')).toBe(
      'light-dark(var(--color-surface-50), var(--color-surface-950))',
    );
    expect(declaration('foreground')).toBe('var(--color-surface-950-50)');
    expect(declaration('panel')).toBe('var(--color-surface-100-900)');
    expect(declaration('card')).toBe('var(--color-surface-200-800)');
    expect(declaration('field-surface')).toBe('var(--color-surface-50-950)');
    expect(declaration('muted-foreground')).toBe('var(--color-surface-700-300)');
    expect(declaration('primary')).toBe('var(--color-primary-600-400)');
    expect(declaration('destructive')).toBe('var(--color-error-500)');
  });

  it('держит лестницу строк на переменных темы', () => {
    expect(declaration('tab-inactive-surface')).toBe('var(--panel)');
    expect(declaration('tab-active-surface')).toBe('var(--surface-selected)');
    expect(declaration('surface-hover')).toBe('var(--color-surface-300-700)');
    expect(declaration('surface-selected')).toBe('var(--color-surface-400-600)');
  });

  it('ставит набросок переноса на ступень наведения', () => {
    expect(declaration('drag-draft-surface')).toBe('var(--surface-hover)');
    expect(tokens).toMatch(
      /@utility drag-draft\s*\{[\s\S]*background-color: var\(--drag-draft-surface\)/,
    );
  });

  it('объявляет единый набор теней и выводит его в утилиты', () => {
    expect(tokens).toContain('--color-background: var(--background);');
    expect(tokens).toContain('--shadow-raised:');
    expect(tokens).toContain('--shadow-overlay:');
  });

  it('объявляет роли размера текста с размером, интервалом и насыщенностью', () => {
    for (const role of [
      'role-display',
      'role-title',
      'role-subtitle',
      'role-body',
      'role-label',
      'role-caption',
      'role-mono',
    ]) {
      expect(tokens, role).toContain(`@utility ${role}`);
    }
    expect(tokens).toMatch(/@utility role-body\s*\{[^}]*font-size:[^}]*line-height:/s);
  });

  it('не опускает размер ролей ниже 0.75rem', () => {
    const sizes = [
      ...tokens.matchAll(
        /--role-(?:display|heading|title|subtitle|body|small)-size:\s*calc\(([\d.]+)rem/g,
      ),
    ];
    expect(sizes.length).toBeGreaterThan(0);
    for (const [, size] of sizes) {
      expect(Number(size)).toBeGreaterThanOrEqual(0.75);
    }
  });

  it('масштаб задаётся множителем, а не шириной окна', () => {
    expect(tokens).toContain('--ui-scale: 1;');
    for (const token of ['--spacing', '--role-body-size', '--radius']) {
      const line = tokens.split('\n').find((item) => item.trim().startsWith(`${token}:`));
      expect(line, token).toContain('var(--ui-scale)');
    }
    expect(tokens).not.toMatch(/@media \(min-width: (?:90|120)rem\)/);
  });
});
