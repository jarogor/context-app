import { describe, expect, it } from 'vitest';

import { ACCENT_COLORS, ACCENT_FILL_COLORS, ACCENT_INK_COLORS } from './accent';

describe('значения пользовательских цветов', () => {
  it('ссылаются на ступени установленной темы, а не на собственные оттенки', () => {
    for (const color of ACCENT_COLORS) {
      for (const side of ['light', 'dark'] as const) {
        for (const strength of ['tint', 'soft', 'active'] as const) {
          expect(ACCENT_FILL_COLORS[side][color][strength]).toMatch(/^var\(--color-/);
          expect(ACCENT_INK_COLORS[side][color][strength]).toMatch(/^var\(--color-/);
        }
      }
    }
  });
});
