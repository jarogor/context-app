import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

const source = readFileSync(resolve(process.cwd(), 'src/render.ts'), 'utf8');

function at(fragment: string): number {
  const index = source.indexOf(fragment);
  expect(index, `в исходнике есть «${fragment}»`).toBeGreaterThanOrEqual(0);
  return index;
}

describe('копии растра страницы', () => {
  it('создают контекст в режиме частого чтения', () => {
    const light = source.slice(
      at('lightCanvas.width = canvas.width;'),
      at('lightCanvas.width = canvas.width;') + 400,
    );
    expect(light).toContain('willReadFrequently: true');
    const side = source.slice(
      at('function sideCanvas(entry: RenderedEntry)'),
      at('export function repaintForTheme(): void {'),
    );
    expect(side).toContain('willReadFrequently: true');
  });

  it('не держит третью копию растра', () => {
    expect(source).not.toContain('baseCanvas');
    expect(source).toContain('base: () => sideCanvas(entry)');
  });
});
