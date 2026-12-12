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

  it('не прижимает выросшее окно к нижнему краю области', () => {
    // Дефект: при открытии свойств окно росло вниз и упиралось низом в край окна
    // приложения. Закреплённый верх подтягивается, но отступ внизу остаётся.
    const node = dialogNode(544, 700);

    const anchor = centerDialog(node, 1281, 801, 200);

    expect(node.style.top).toBe(`${801 - 700 - 16}px`);
    // Верх остаётся закреплённым: окно растёт вниз, отступ только удерживает низ.
    expect(anchor).toBe(200);
  });

  it('ограничивает высоту окна отступами области и отпускает обратно', () => {
    const node = dialogNode(360, 600);

    // Маленькое окно приложения: окно ниже области на два отступа.
    centerDialog(node, 600, 500);
    expect(node.style.maxHeight).toBe(`${500 - 32}px`);

    // Окно приложения выросло: ограничение области снимается.
    centerDialog(node, 900, 900);
    expect(node.style.maxHeight).toBe(`${900 - 32}px`);
  });

  it('не ослабляет собственный предел высоты окна', () => {
    const node = dialogNode(360, 600);

    // Предел из оформления (85dvh) меньше места в области — берётся он.
    centerDialog(node, 900, 900, null, 765);

    expect(node.style.maxHeight).toBe('765px');
  });
});
