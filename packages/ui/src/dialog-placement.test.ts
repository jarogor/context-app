import { describe, expect, it } from 'vitest';

import { centerDialog } from './dialog-placement';

/** Окно с заданными размерами: размеры в тестах не раскладываются браузером. */
function dialogNode(width: number, height: number): HTMLElement {
  const node = document.createElement('div');
  Object.defineProperty(node, 'offsetWidth', { value: width });
  Object.defineProperty(node, 'offsetHeight', { value: height });
  return node;
}

describe('размещение окна', () => {
  it('ставит окно по центру целыми пикселями при нечётной разнице', () => {
    // Дефект: авто-поля делили нечётный остаток пополам, окно вставало на
    // половине пикселя, и подписи в нём растеризовались размыто.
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
    // Окно без выбранной сущности стоит в области раздела: от ширины окна
    // приложения оно съезжало вправо за пределы области.
    const node = dialogNode(544, 200);

    centerDialog(node, 1072, 744);

    expect(node.style.left).toBe('264px');
    expect(node.style.top).toBe('272px');
  });
});
