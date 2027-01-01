import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

const source = readFileSync(resolve(process.cwd(), 'src/render.ts'), 'utf8');

function at(fragment: string): number {
  const index = source.indexOf(fragment);
  expect(index, `в исходнике есть «${fragment}»`).toBeGreaterThanOrEqual(0);
  return index;
}

describe('переключение темы в DjVu', () => {
  it('перерисовывает кадр из готовой копии, а не декодирует страницу заново', () => {
    const body = source.slice(
      at('export function repaintForTheme(): void {'),
      at('export function repaintDirtyPages(): void {'),
    );
    expect(body).toContain('drawImage(source, 0, 0)');
    expect(body).not.toContain('renderFullPage');
    expect(body).not.toContain('enqueue(');
    expect(body).not.toContain('await');
  });

  it('готовит тёмную сторону по требованию, а не при каждой отрисовке', () => {
    const side = source.slice(
      at('function sideCanvas(entry: RenderedEntry)'),
      at('export function repaintForTheme(): void {'),
    );
    expect(side).toContain("state.readerTheme !== 'dark'");
    expect(source).toContain('entry.dark.width = entry.light.width');
  });
});
