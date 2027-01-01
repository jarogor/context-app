import { describe, expect, it } from 'vitest';

import { tintPaper } from './tint';

function fakeContext(pixels: number[][]): {
  context: CanvasRenderingContext2D;
  read: () => number[][];
} {
  const data = new Uint8ClampedArray(pixels.length * 4);
  pixels.forEach((pixel, index) => {
    data[index * 4] = pixel[0];
    data[index * 4 + 1] = pixel[1];
    data[index * 4 + 2] = pixel[2];
    data[index * 4 + 3] = 255;
  });
  const context = {
    getImageData: () => ({ data, width: pixels.length, height: 1 }) as ImageData,
    putImageData: () => undefined,
  } as unknown as CanvasRenderingContext2D;
  const read = (): number[][] => {
    const result: number[][] = [];
    for (let index = 0; index < pixels.length; index += 1) {
      result.push([data[index * 4], data[index * 4 + 1], data[index * 4 + 2]]);
    }
    return result;
  };
  return { context, read };
}

const LIGHT_SCALE = { paper: 255, ink: 0 };

describe('тонирование бумаги под подсветкой', () => {
  it('красит бумагу и оставляет чернила их цвета', () => {
    const { context, read } = fakeContext([
      [255, 255, 255],
      [0, 0, 0],
    ]);

    tintPaper(
      context,
      { x: 0, y: 0, width: 2, height: 1 },
      { r: 236, g: 196, b: 66 },
      0.55,
      LIGHT_SCALE,
    );

    const [paper, ink] = read();
    expect(paper[0]).toBeLessThan(255);
    expect(paper[2]).toBeLessThan(paper[0]);
    expect(ink).toEqual([0, 0, 0]);
  });

  it('промежуточный пиксель получает долю тона по своей светлоте', () => {
    const { context, read } = fakeContext([
      [255, 255, 255],
      [128, 128, 128],
    ]);

    tintPaper(
      context,
      { x: 0, y: 0, width: 2, height: 1 },
      { r: 236, g: 66, b: 0 },
      0.5,
      LIGHT_SCALE,
    );

    const [paper, half] = read();
    const paperDistance = Math.abs(paper[0] - 236);
    const halfDistance = Math.abs(half[0] - 236);
    expect(paperDistance).toBeLessThan(halfDistance);
  });

  it('с тёмной шкалой красит тёмную бумагу, а светлые буквы не трогает', () => {
    const { context, read } = fakeContext([
      [32, 34, 38],
      [230, 230, 230],
    ]);

    tintPaper(context, { x: 0, y: 0, width: 2, height: 1 }, { r: 96, g: 140, b: 200 }, 0.5, {
      paper: 34,
      ink: 230,
    });

    const [paper, ink] = read();
    expect(paper[2]).toBeGreaterThan(38);
    expect(ink).toEqual([230, 230, 230]);
  });

  it('не трогает участок без плотности тона', () => {
    const { context, read } = fakeContext([[255, 255, 255]]);
    tintPaper(context, { x: 0, y: 0, width: 1, height: 1 }, { r: 0, g: 0, b: 0 }, 0, LIGHT_SCALE);
    expect(read()[0]).toEqual([255, 255, 255]);
  });
});
