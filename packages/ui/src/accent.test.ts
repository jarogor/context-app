import { describe, expect, it } from 'vitest';

import {
  ACCENT_COLORS,
  ACCENT_COLOR_SWATCHES,
  ACCENT_FILL_COLORS,
  ACCENT_INK_COLORS,
  accentFill,
  accentLine,
  accentText,
} from './accent';

describe('цвета оформления', () => {
  it('предлагает один набор цветов на всё приложение', () => {
    expect(ACCENT_COLORS).toEqual(['yellow', 'green', 'blue', 'red', 'purple']);
    for (const color of ACCENT_COLORS) {
      expect(ACCENT_COLOR_SWATCHES[color]).toMatch(/^var\(--color-[a-z]+-500\)$/);
    }
  });

  it('не даёт заливки, подписи и обводки без цвета', () => {
    expect(accentFill(undefined)).toBeUndefined();
    expect(accentText(undefined)).toBeUndefined();
    expect(accentLine(undefined)).toBeUndefined();
  });

  it('берёт готовую заливку стороны из темы, а не смешивает цвет с подложкой', () => {
    const fill = accentFill('blue');
    expect(fill).toBe('var(--color-secondary-50-950)');
    expect(fill).not.toContain('color-mix');
    expect(accentFill('blue', { strength: 'active' })).toBe('var(--color-secondary-500)');
  });

  it('держит заливку и подпись заданными для каждой ступени и цвета', () => {
    for (const color of ACCENT_COLORS) {
      for (const strength of ['tint', 'soft', 'active'] as const) {
        expect(ACCENT_FILL_COLORS.light[color][strength]).toMatch(/^var\(--color-/);
        expect(ACCENT_FILL_COLORS.dark[color][strength]).toMatch(/^var\(--color-/);
        expect(ACCENT_INK_COLORS.light[color][strength]).toMatch(/^var\(--color-/);
        expect(ACCENT_INK_COLORS.dark[color][strength]).toMatch(/^var\(--color-/);
        expect(accentText(color, { strength })).toBe(ACCENT_INK_COLORS.light[color][strength]);
      }
    }
  });

  it('смешивает оттенок объекта с нейтральным фоном темы', () => {
    const line = accentLine('purple');
    expect(line).toContain(ACCENT_COLOR_SWATCHES.purple);
    expect(line).toContain('var(--color-surface-300-700)');
  });

  it('делает слабую обводку заметно тише обычной', () => {
    const strong = accentLine('blue') ?? '';
    const weak = accentLine('blue', { strong: false }) ?? '';
    const strongPercent = Number(strong.match(/(\d+)%/)?.[1]);
    const weakPercent = Number(weak.match(/(\d+)%/)?.[1]);
    expect(weakPercent).toBeLessThan(strongPercent);
    expect(strongPercent).toBeLessThanOrEqual(30);
  });
});
