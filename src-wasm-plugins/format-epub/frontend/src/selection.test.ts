import { describe, expect, it } from 'vitest';

import { mergeLineBands } from '@context/selection';

function band(x: number, y: number, width: number, height: number, block = 0) {
  return { x, y, width, height, block };
}

describe('слияние полос выделения', () => {
  it('доводит полосу строки до верха следующей строки абзаца', () => {
    const bands = mergeLineBands([
      band(50, 100, 200, 17, 0),
      band(50, 125.6, 200, 17, 0),
    ]);
    expect(bands).toHaveLength(2);
    expect(bands[0].y).toBe(100);
    expect(bands[0].y + bands[0].height).toBeCloseTo(125.6, 5);
    expect(bands[1].y).toBe(125.6);
    expect(bands[1].y + bands[1].height).toBeCloseTo(142.6, 5);
  });

  it('не тянет полосу через отступ между абзацами', () => {
    const bands = mergeLineBands([
      band(50, 100, 200, 17, 0),
      band(50, 148, 200, 17, 1),
    ]);
    expect(bands).toHaveLength(2);
    expect(bands[0].y + bands[0].height).toBeCloseTo(117, 5);
    expect(bands[1].y).toBe(148);
  });

  it('начинает полосу с ближайшего низа при перекрытии строк', () => {
    const bands = mergeLineBands([band(50, 100, 200, 20, 0), band(50, 112, 200, 20, 0)]);
    expect(bands).toHaveLength(2);
    expect(bands[1].y).toBe(120);
  });
});
