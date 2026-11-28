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

describe('показ страницы DjVu', () => {
  it('вставляет предварительный кадр до полной отрисовки', () => {
    /* Дефект: растр страницы в 14 МП в WebKit рисуется около секунды, и всё это
       время на месте страницы был белый прямоугольник. Предварительный кадр
       рисуется маленьким канвасом и вставляется сразу, полный приходит следом. */
    const previewInsert = at('pageEl.insertBefore(preview, overlay);');
    const fullQueue = at('fullQueue.push(');
    const fullRender = at('function renderFullPage(');
    expect(previewInsert).toBeLessThan(fullQueue);
    expect(previewInsert).toBeLessThan(fullRender);
  });

  it('рисует предварительный кадр в маленький канвас', () => {
    // Раньше предварительный растр выводился в полный канвас: масштабирование
    // 14 МП на процессоре стоило 440–590 мс, и страница всё равно белела.
    expect(source).toMatch(
      /previewSide = Math\.max\(64, Math\.round\(info\.width \* PREVIEW_SCALE\)\)/,
    );
    expect(source).toContain('drawRaster(page, preview, info, viewport');
  });


  it('прогревает страницы окна полным растром, а не предпросмотром', () => {
    /* Дефект: при прокрутке страница теряла полный растр и показывала размытый
       предпросмотр, пока не отработает полная отрисовка — пользователь видел
       мягкий текст. Прогрев страниц окна ставит их в очередь полной отрисовки,
       поэтому к моменту прокрутки готовый растр уже лежит в разметке. */
    const warmBody = source.slice(
      at('function warmNearbyPreviews(): void {'),
      at('function drawVisiblePreviews(): void {'),
    );
    expect(warmBody).toContain('enqueue(pageEl);');
    expect(warmBody).not.toContain('drawPreviewFor(pageEl, page);');
  });

  it('держит растр страницы, пока она остаётся в окне разметки', () => {
    /* При обратной прокрутке страница должна показываться готовой: снятие
       растра на выходе из видимой части возвращало размытый предпросмотр. */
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
    // Иначе следующая страница ждала бы целую секунду и белела.
    expect(source).toMatch(
      /fullTimer = setTimeout\(runFullQueue, renderQueue\.length > 0 \? \d+ : 0\);/,
    );
  });
});
