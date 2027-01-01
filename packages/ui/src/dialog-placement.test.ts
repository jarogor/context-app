import { describe, expect, it } from 'vitest';

import { centerDialog } from './dialog-placement';

function dialogNode(width: number, height: number): HTMLElement {
  const node = document.createElement('div');
  Object.defineProperty(node, 'offsetWidth', { value: width });
  Object.defineProperty(node, 'offsetHeight', { value: height });
  return node;
}

describe('размещение окна', () => {
  it('ставит окно по центру целыми пикселями при нечётной разнице', () => {
    const node = dialogNode(544, 289);

    centerDialog(node, 1281, 801);

    expect(node.style.left).toBe('369px');
    expect(node.style.top).toBe('256px');
  });

  it('ставит окно по центру целыми пикселями при чётной разнице', () => {
    const node = dialogNode(544, 288);

    centerDialog(node, 1280, 800);

    expect(node.style.left).toBe('368px');
    expect(node.style.top).toBe('256px');
  });

  it('центрирует окно в области раздела, а не в окне приложения', () => {
    const node = dialogNode(544, 200);

    centerDialog(node, 1072, 744);

    expect(node.style.left).toBe('264px');
    expect(node.style.top).toBe('272px');
  });

  it('не прижимает окно к нижнему краю области', () => {
    const node = dialogNode(544, 700);

    centerDialog(node, 1281, 801);

    expect(node.style.top).toBe(`${Math.round((801 - 700) / 2)}px`);
  });

  it('растёт в обе стороны, оставаясь по центру', () => {
    const small = dialogNode(544, 200);
    centerDialog(small, 1281, 801);
    const grown = dialogNode(544, 400);
    centerDialog(grown, 1281, 801);

    expect(small.style.top).toBe(`${Math.round((801 - 200) / 2)}px`);
    expect(grown.style.top).toBe(`${Math.round((801 - 400) / 2)}px`);
    expect(Number.parseInt(grown.style.top)).toBeLessThan(Number.parseInt(small.style.top));
  });

  it('ограничивает высоту окна отступами области и отпускает обратно', () => {
    const node = dialogNode(360, 600);

    centerDialog(node, 600, 500);
    expect(node.style.maxHeight).toBe(`${500 - 32}px`);

    centerDialog(node, 900, 900);
    expect(node.style.maxHeight).toBe(`${900 - 32}px`);
  });

  it('не ослабляет собственный предел высоты окна', () => {
    const node = dialogNode(360, 600);

    centerDialog(node, 900, 900, 765);

    expect(node.style.maxHeight).toBe('765px');
  });
});
