import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

/** Содержимое файла токенов дизайн-системы. */
const tokens = readFileSync(resolve(process.cwd(), 'src/tokens.css'), 'utf8');

describe('токены оформления', () => {
  it('не задаёт собственных цветов интерфейса: роли ссылаются на тему', () => {
    // Цвета интерфейса принадлежат темам daisyUI `cmyk`/`dracula`, подключённым в оболочке.
    // Собственные значения допустимы только у пользовательских цветов
    // (метки заметок и заливки вкладок), которых нет в теме.
    expect(tokens).not.toMatch(/\boklch\(/);
    const ownColors = [...tokens.matchAll(/#[0-9a-f]{3,8}\b/gi)].map((match) => match[0]);
    for (const color of ownColors) {
      expect(color, `собственный цвет ${color}`).toMatch(/^#[0-9a-f]{6}$/i);
    }
    expect(tokens).toMatch(/--note-mark-yellow-fill: #f2cd52;/);
    expect(tokens).toMatch(/--accent-fill-blue-tint: #bddafc;/);
  });

  it('не объявляет собственных цветовых токенов', () => {
    expect(tokens).not.toMatch(/^\s*--color-[a-z]/m);
    expect(tokens).not.toContain('--background:');
    expect(tokens).not.toContain('--panel:');
  });

  it('ставит набросок переноса на ступени темы', () => {
    expect(tokens).toMatch(
      /@utility drag-draft\s*\{[\s\S]*background-color: var\(--color-base-300\)/,
    );
  });

  it('берёт радиусы тем daisyUI и масштабирует их', () => {
    for (const token of ['--radius-selector', '--radius-field', '--radius-box']) {
      const line = tokens.split('\n').find((item) => item.trim().startsWith(`${token}:`));
      expect(line, token).toContain('var(--ui-scale)');
    }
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
    for (const token of [
      '--spacing',
      '--role-body-size',
      '--radius-selector',
      '--radius-field',
      '--radius-box',
    ]) {
      const line = tokens.split('\n').find((item) => item.trim().startsWith(`${token}:`));
      expect(line, token).toContain('var(--ui-scale)');
    }
    expect(tokens).not.toMatch(/@media \(min-width: (?:90|120)rem\)/);
  });
});
