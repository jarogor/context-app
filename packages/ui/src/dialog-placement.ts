/**
 * Размещение окна по центру целыми пикселями.
 *
 * Авто-поля и сдвиг `translate(-50%)` делят остаток пополам, и при нечётной
 * разнице высот окно оказывается на половине пикселя. Дробная позиция
 * растеризует подписи размыто, а скругления — с грязным краем. Место считается
 * из целых размеров (`offsetWidth`, `offsetHeight`), поэтому текст в окне
 * остаётся резким.
 *
 * Верх окна закрепляется при открытии: когда содержимое вырастает (появляется
 * поле создания), окно растёт вниз, а не переезжает целиком. Иначе всё, что уже
 * показано, сдвигалось бы под курсором.
 *
 * @param node Окно, которое ставится по центру.
 * @param width Ширина области, в которой стоит окно.
 * @param height Высота области, в которой стоит окно.
 * @param anchorTop Верх, закреплённый при открытии; `null` — окно ещё не встало.
 * @returns Верх, за которым закреплено окно.
 */
export function centerDialog(
  node: HTMLElement,
  width: number,
  height: number,
  anchorTop: number | null = null,
): number {
  const top = anchorTop ?? Math.round((height - node.offsetHeight) / 2);
  // Выросшее окно не выходит за нижний край: верх подтягивается вверх, но не
  // ниже закреплённого места.
  const limit = Math.max(0, height - node.offsetHeight);
  node.style.left = `${Math.round((width - node.offsetWidth) / 2)}px`;
  node.style.top = `${Math.min(top, limit)}px`;
  return top;
}
