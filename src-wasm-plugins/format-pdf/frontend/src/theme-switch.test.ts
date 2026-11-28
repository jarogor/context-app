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

describe('переключение темы в PDF', () => {
  it('перерисовывает кадр из готовой копии, а не перерисовывает страницу движком', () => {
    /* Дефект: смена темы запускала отрисовку страниц заново — движок декодировал
       файл, и переключение шло ступенями (фон, мягкий текст, чёткий текст), а
       серия нажатий «догоняла» предыдущие. Теперь кадр копируется из готовой
       стороны страницы, и отрисовки движком в этом пути нет. */
    const body = source.slice(
      at('/**\n * Переключение стороны темы без повторного декодирования страниц.'),
      at('/** Перерисовка растра под текущую раскраску после смены темы. */'),
    );
    expect(body).toContain('drawImage(source, 0, 0)');
    expect(body).not.toContain('renderPage');
    expect(body).not.toContain('await');
  });

  it('готовит тёмную сторону по требованию, а не на каждой странице', () => {
    /* Светлая копия нужна всегда, тёмная — только в тёмной теме. Если бы она
       готовилась при каждой отрисовке, каждая страница платила бы за неё
       временем, а в светлой теме эта работа не нужна вовсе. */
    const side = source.slice(
      at('function sideCanvas(entry: RenderedEntry)'),
      at('/**\n * Переключение стороны темы без повторного декодирования страниц.'),
    );
    expect(side).toContain("state.readerTheme !== 'dark'");
    expect(source).toContain('entry.dark.width = entry.light.width');
  });

  it('не перекрашивает канвас страницы повторно при отрисовке в светлой теме', () => {
    const body = source.slice(
      at('lightCanvas.width = canvas.width;'),
      at('let textContentSource'),
    );
    expect(body).toMatch(/if \(state\.readerTheme === 'dark'\) \{\s*recolorCanvas/);
  });
});
