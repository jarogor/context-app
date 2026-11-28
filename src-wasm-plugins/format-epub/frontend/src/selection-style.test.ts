import { describe, expect, it } from 'vitest';

import { bookStyle } from './document';

describe('заливка выделения в EPUB', () => {
  it('лежит под текстом, а не плёнкой поверх букв', () => {
    /* Дефект: слой выделения стоял над текстом и затемнял буквы — текст под
       выделением мутнел. Режим наложения не спасал: в WebKitGTK он на таких
       слоях не применяется. Заливка уходит под текст, и буквы остаются своего
       цвета при любой её прозрачности. */
    const style = bookStyle();
    expect(style).toMatch(/\.context-selection-layer\{[^}]*z-index:-1/);
    // На самом слое выделения наложения нет: оно осталось бы плёнкой,
    // потому что в WebKitGTK на таких слоях не применяется.
    expect(style).not.toMatch(
      /\.context-selection-layer\{[^}]*mix-blend-mode/,
    );
  });

  it('держит фон бумаги на корне документа, чтобы он не перекрыл заливку', () => {
    /* Слой под текстом виден только над фоном: фон `body` перекрыл бы его
       целиком, поэтому бумага красится на `html`. */
    const style = bookStyle();
    expect(style).toMatch(/html\{[^}]*background:var\(--rt-background\)/);
    expect(style).toMatch(/body\{background:transparent;/);
  });
});
