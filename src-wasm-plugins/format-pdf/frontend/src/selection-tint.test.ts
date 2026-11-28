/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

/** Исходник отрисовки заметок. */
const source = readFileSync(resolve(process.cwd(), 'src/notes.ts'), 'utf8');

/** Индекс первого вхождения строки; тест падает с внятным сообщением. */
function at(fragment: string): number {
  const index = source.indexOf(fragment);
  expect(index, `в исходнике есть «${fragment}»`).toBeGreaterThanOrEqual(0);
  return index;
}

describe('заливка живого выделения в растре', () => {
  it('красит бумагу тоном, а не кладёт полупрозрачную плёнку на весь пиксель', () => {
    /* Дефект: заливка рисовалась полупрозрачным прямоугольником поверх растра.
       Тон ложился и на бумагу, и на буквы — буквы тускнели, и текст под
       выделением читался как мутный. Тон должен ложиться только на бумагу:
       доля тона в пикселе равна его близости к бумаге. */
    const body = source.slice(
      at('const selection = selectionBandsOf(pageEl);'),
      at('for (const note of notes) {'),
    );
    expect(body).toContain('paintSelectionTint');
    expect(body).not.toContain('fillRect');
    expect(body).not.toContain("globalCompositeOperation = state.readerTheme");
  });

  it('считает долю тона по шкале «чернила ↔ бумага», а не по прозрачности', () => {
    /* Шкала задаётся вызывающим: на светлой стороне бумага белая, на тёмной —
       цвет темы. Готовая шкала обязана быть у обеих сторон, иначе тон не
       накладывается или ложится на буквы. */
    const tint = source.slice(
      at('function paintSelectionTint('),
      at('/** Цвет живой полосы выделения'),
    );
    expect(tint).toContain('paperLuminance');
    expect(tint).toContain('inkLuminance');
    // Чернила не получают тона: для них доля равна нулю.
    expect(tint).toContain('if (paper <= 0)');
    // Обе стороны дают шкалу: светлая — от белого, тёмная — от цвета темы.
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
