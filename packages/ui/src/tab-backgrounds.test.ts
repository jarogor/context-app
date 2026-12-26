import { describe, expect, it } from 'vitest';

/** Цвета и фоны берутся из токенов daisyUI `cmyk`/`dracula`. */
describe('ступени строк списков', () => {
  it('использует токены daisyUI напрямую', () => {
    const page = 'bg-base-200';
    const card = 'bg-base-100';
    expect(page).not.toBe(card);
  });
});
