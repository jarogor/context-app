/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

/** Исходник отрисовки страниц. */
const source = readFileSync(resolve(process.cwd(), 'src/render.ts'), 'utf8');

/** Индекс первого вхождения строки; тест падает с внятным сообщением. */
function at(fragment: string): number {
  const index = source.indexOf(fragment);
  expect(index, `в исходнике есть «${fragment}»`).toBeGreaterThanOrEqual(0);
  return index;
}

describe('копии растра страницы', () => {
  it('создают контекст в режиме частого чтения', () => {
    // Дефект: копии растра — крупные канвасы, и без `willReadFrequently` подложка
    // теряет содержимое в WebKitGTK. Кадр подсветок рисует страницу из копии
    // стороны, поэтому на месте текста книги оставалась пустота.
    const light = source.slice(
      at('lightCanvas.width = canvas.width;'),
      at('lightCanvas.width = canvas.width;') + 400,
    );
    expect(light).toContain('willReadFrequently: true');
    // Тёмная сторона готовится лениво и тоже читается пикселями.
    const side = source.slice(
      at('function sideCanvas(entry: RenderedEntry)'),
      at('/**\n * Переключение стороны темы без повторного декодирования страниц.'),
    );
    expect(side).toContain('willReadFrequently: true');
  });

  it('не держит третью копию растра', () => {
    // Копия `base` была отдельным канвасом того же размера, что и страница:
    // на крупном скане это лишние десятки мегабайт на каждую отрисованную
    // страницу при том же содержимом, что у готовой стороны.
    expect(source).not.toContain('baseCanvas');
    expect(source).toContain('base: () => sideCanvas(entry)');
  });
});
