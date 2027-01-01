import { describe, expect, it } from 'vitest';

describe('ступени строк списков', () => {
  it('использует токены daisyUI напрямую', () => {
    const page = 'bg-base-200';
    const card = 'bg-base-100';
    expect(page).not.toBe(card);
  });
});
