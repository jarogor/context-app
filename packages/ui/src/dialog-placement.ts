/** Отступ окна от верхнего и нижнего края области.
 *
 * Окно, выросшее от содержимого, упиралось в самый низ окна приложения: низ
 * приходился на край, и окно читалось прижатым. Тот же отступ держится и при
 * маленькой высоте приложения, где окно почти заполняет область.
 */
export const DIALOG_EDGE_GAP = 16;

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
 * @param ownMaxHeight Предел высоты из оформления окна; `Infinity` — без предела.
 * @returns Верх, за которым закреплено окно.
 */
export function centerDialog(
  node: HTMLElement,
  width: number,
  height: number,
  anchorTop: number | null = null,
  ownMaxHeight = Number.POSITIVE_INFINITY,
): number {
  // Окно не выше области за вычетом отступов сверху и снизу: при маленьком окне
  // приложения оно не вылезает за край и не прижимается к нему. Прокрутка
  // остаётся внутри окна (`overflow-y-auto`), а не у области под ним.
  const available = Math.max(0, height - DIALOG_EDGE_GAP * 2);
  const limitHeight = Math.min(ownMaxHeight, available);
  node.style.maxHeight = `${limitHeight}px`;
  const nodeHeight = Math.min(node.offsetHeight, limitHeight);
  const top = anchorTop ?? Math.round((height - nodeHeight) / 2);
  // Выросшее окно не выходит за нижний край и не прижимается к нему: верх
  // подтягивается вверх, но не ниже закреплённого места.
  const limit = Math.max(0, height - nodeHeight - DIALOG_EDGE_GAP);
  node.style.left = `${Math.round((width - node.offsetWidth) / 2)}px`;
  node.style.top = `${Math.min(top, limit)}px`;
  return top;
}
