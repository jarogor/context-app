import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

const source = readFileSync(resolve(process.cwd(), 'src/notes.ts'), 'utf8');

function at(fragment: string): number {
  const index = source.indexOf(fragment);
  expect(index, `в исходнике есть «${fragment}»`).toBeGreaterThanOrEqual(0);
  return index;
}

describe('заливка живого выделения в растре', () => {
  it('красит бумагу тоном, а не кладёт полупрозрачную плёнку на весь пиксель', () => {
    const body = source.slice(
      at('const selection = selectionBandsOf(pageEl);'),
      at('for (const note of notes) {'),
    );
    expect(body).toContain('paintSelectionTint');
    expect(body).not.toContain('fillRect');
    expect(body).not.toContain("globalCompositeOperation = state.readerTheme");
  });

  it('считает долю тона по шкале «чернила ↔ бумага», а не по прозрачности', () => {
    const tint = source.slice(
      at('function paintSelectionTint('),
      at('function searchTone('),
    );
    expect(tint).toContain('paperLuminance');
    expect(tint).toContain('inkLuminance');
    expect(tint).toContain('if (paper <= 0)');
    const call = source.slice(
      at("const dark = state.readerTheme === 'dark';"),
      at('paintSelectionTint(context, box, tone'),
    );
    expect(call).toContain('state.pageColors.paper');
    expect(call).toContain(': 255');
  });

  it('берёт кадр от чистой копии, чтобы тон не копился', () => {
    const body = source.slice(
      at('const selection = selectionBandsOf(pageEl);'),
      at('for (const note of notes) {'),
    );
    expect(body).toContain('context.drawImage(');
    expect(body).toContain('entry.base');
  });
});
