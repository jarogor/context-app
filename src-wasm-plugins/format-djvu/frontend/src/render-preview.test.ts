import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

const source = readFileSync(resolve(process.cwd(), 'src/render.ts'), 'utf8');

function at(fragment: string): number {
  const index = source.indexOf(fragment);
  expect(index, `в исходнике есть «${fragment}»`).toBeGreaterThanOrEqual(0);
  return index;
}

describe('показ страницы DjVu', () => {
  it('вставляет предварительный кадр до полной отрисовки', () => {
    const previewInsert = at('pageEl.insertBefore(preview, overlay);');
    const fullQueue = at('fullQueue.push(');
    const fullRender = at('function renderFullPage(');
    expect(previewInsert).toBeLessThan(fullQueue);
    expect(previewInsert).toBeLessThan(fullRender);
  });

  it('рисует предварительный кадр в маленький канвас', () => {
    expect(source).toMatch(
      /previewSide = Math\.max\(64, Math\.round\(info\.width \* PREVIEW_SCALE\)\)/,
    );
    expect(source).toContain('drawRaster(page, preview, info, viewport');
  });


  it('прогревает страницы окна полным растром, а не предпросмотром', () => {
    const warmBody = source.slice(
      at('function warmNearbyPreviews(): void {'),
      at('function drawVisiblePreviews(): void {'),
    );
    expect(warmBody).toContain('enqueue(pageEl);');
    expect(warmBody).not.toContain('drawPreviewFor(pageEl, page);');
  });

  it('держит растр страницы, пока она остаётся в окне разметки', () => {
    const windowBody = source.slice(
      at('function renderWindow(): void {'),
      at('function coversVisible('),
    );
    expect(windowBody).not.toContain('releasePage(pageEl);');
  });

  it('прогревает соседние страницы сразу после открытия книги', () => {
    expect(source).toContain('export function warmWindowPages(): void {');
  });

  it('держит полный кадр до готовности предварительных у остальных страниц', () => {
    expect(source).toMatch(
      /fullTimer = setTimeout\(runFullQueue, renderQueue\.length > 0 \? \d+ : 0\);/,
    );
  });
});
