import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

const style = readFileSync(resolve(process.cwd(), 'src/style.css'), 'utf8');

function statusRule(): string {
  const index = style.indexOf('#status {');
  expect(index, 'правило #status найдено').toBeGreaterThanOrEqual(0);
  const start = style.indexOf('{', index);
  const end = style.indexOf('}', start);
  return style.slice(start + 1, end);
}

describe('надпись о состоянии чтения', () => {
  it('берёт цвет из темы области чтения', () => {
    const rule = statusRule();
    expect(rule).toMatch(/color:\s*var\(--(rt-muted|reader-muted-foreground)/);
    expect(rule).not.toMatch(/color:\s*#[0-9a-f]{3,8}/i);
  });
});

describe('рамка области фигуры при переходе к заметке', () => {
  it('рисует пунктирный контрастный контур отдельным элементом по области фигуры', () => {
    expect(style).toContain('.overlay .note-shape-frame');
    const index = style.indexOf('.overlay .note-shape-frame');
    const rule = style.slice(index, style.indexOf('}', index));
    expect(rule).toMatch(/border:\s*[\d.]+px dashed/);
    expect(rule).toContain('position: absolute');
  });
});
