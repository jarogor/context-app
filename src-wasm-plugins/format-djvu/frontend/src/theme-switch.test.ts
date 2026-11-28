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

describe('переключение темы в DjVu', () => {
  it('перерисовывает кадр из готовой копии, а не декодирует страницу заново', () => {
    /* Дефект: смена темы ставила страницы в очередь отрисовки. Движок DjVu
       декодировал каждую заново, переключение шло ступенями и «догоняло»
       серию нажатий. Теперь кадр копируется из готовой стороны страницы. */
    const body = source.slice(
      at('/**\n * Переключение стороны темы без повторного декодирования страниц.'),
      at('/** Перерисовка растра под текущую раскраску после смены темы. */'),
    );
    expect(body).toContain('drawImage(source, 0, 0)');
    expect(body).not.toContain('renderFullPage');
    expect(body).not.toContain('enqueue(');
    expect(body).not.toContain('await');
  });

  it('готовит тёмную сторону по требованию, а не при каждой отрисовке', () => {
    const side = source.slice(
      at('function sideCanvas(entry: RenderedEntry)'),
      at('/**\n * Переключение стороны темы без повторного декодирования страниц.'),
    );
    expect(side).toContain("state.readerTheme !== 'dark'");
    expect(source).toContain('entry.dark.width = entry.light.width');
  });
});
