import { describe, expect, it } from 'vitest';

import { bookStyle } from './document';

describe('заливка выделения в EPUB', () => {
  it('лежит под текстом, а не плёнкой поверх букв', () => {
    const style = bookStyle();
    expect(style).toMatch(/\.context-selection-layer\{[^}]*z-index:-1/);
    expect(style).not.toMatch(
      /\.context-selection-layer\{[^}]*mix-blend-mode/,
    );
  });

  it('держит фон бумаги на корне документа, чтобы он не перекрыл заливку', () => {
    const style = bookStyle();
    expect(style).toMatch(/html\{[^}]*background:var\(--rt-background\)/);
    expect(style).toMatch(/body\{background:transparent;/);
  });
});
