/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { FILE_ANNOTATION_TINT } from './annotations';

/** Оформление модуля рисования. */
const style = readFileSync(resolve(process.cwd(), 'src/style.css'), 'utf8');
/** Исходник отрисовки заметок. */
const notes = readFileSync(resolve(process.cwd(), 'src/notes.ts'), 'utf8');

/** Тело правила по его селектору. */
function rule(selector: string): string {
  const index = style.indexOf(selector);
  expect(index, `правило ${selector} найдено`).toBeGreaterThanOrEqual(0);
  const start = style.indexOf('{', index);
  const end = style.indexOf('}', start);
  return style.slice(start + 1, end);
}

describe('встроенная пометка файла', () => {
  it('заливка серая в любой теме', () => {
    // Пометка файла отличается от заметок пользователя цветом: серый не
    // зависит от стороны темы и не совпадает ни с одним тоном заметок.
    expect(FILE_ANNOTATION_TINT.r).toBe(FILE_ANNOTATION_TINT.g);
    expect(FILE_ANNOTATION_TINT.g).toBe(FILE_ANNOTATION_TINT.b);
    expect(FILE_ANNOTATION_TINT.a).toBeGreaterThan(0);
    expect(FILE_ANNOTATION_TINT.a).toBeLessThan(1);
  });

  it('заливка выделения лежит в растре ниже заметок, а не слоем над текстом', () => {
    // Дефект: заливка рисовалась полупрозрачным слоем поверх текста: на светлой
    // стороне она делала буквы мутными. Теперь тон ложится на бумагу в растре
    // до заметок, поэтому буквы сохраняют цвет, а заметка перекрывает пометку.
    const body = notes.slice(
      notes.indexOf('for (const rect of visibleHighlightRects(index))'),
      notes.indexOf('const selection = selectionBandsOf(pageEl);'),
    );
    expect(body).toContain('paintSelectionTint');
    expect(body).toContain('FILE_ANNOTATION_TINT');
    expect(body).not.toContain('fillRect');
  });

  it('полоса пометки серая, скруглённая и без цветной заливки', () => {
    const mark = rule('.overlay .file-annotation');
    expect(mark).toMatch(/background:\s*rgba\(128, 128, 128/);
    expect(mark).toMatch(/border-radius:\s*999px/);
    expect(mark).not.toContain('--file-annotation-color');
    expect(mark).not.toContain('mix-blend-mode');
    // Заглушка цвета из файла не должна перебивать серый ни в одной теме.
    expect(style).not.toContain('--file-annotation-color');
  });

  it('линии подчёркивания, зачёркивания и рамка стикера тоже серые', () => {
    for (const selector of [
      ".overlay .file-annotation[data-kind='underline']",
      ".overlay .file-annotation[data-kind='strikeout']",
      ".overlay .file-annotation[data-kind='squiggly']",
      ".overlay .file-annotation[data-kind='note']",
    ]) {
      const body = rule(selector);
      expect(body).toMatch(/rgba\(128, 128, 128/);
    }
  });
});
