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
 * Окно центрируется при каждом изменении размера: когда содержимое вырастает,
 * оно растёт в обе стороны и остаётся по центру области, а не сползает вниз.
 *
 * @param node Окно, которое ставится по центру.
 * @param width Ширина области, в которой стоит окно.
 * @param height Высота области, в которой стоит окно.
 * @param ownMaxHeight Предел высоты из оформления окна; `Infinity` — без предела.
 */
export function centerDialog(
  node: HTMLElement,
  width: number,
  height: number,
  ownMaxHeight = Number.POSITIVE_INFINITY,
): void {
  // Окно не выше области за вычетом отступов сверху и снизу: при маленьком окне
  // приложения оно не вылезает за край и не прижимается к нему. Прокрутка
  // остаётся внутри окна (`overflow-y-auto`), а не у области под ним.
  const available = Math.max(0, height - DIALOG_EDGE_GAP * 2);
  const limitHeight = Math.min(ownMaxHeight, available);
  node.style.maxHeight = `${limitHeight}px`;
  const nodeHeight = Math.min(node.offsetHeight, limitHeight);
  const top = Math.round((height - nodeHeight) / 2);
  node.style.left = `${Math.round((width - node.offsetWidth) / 2)}px`;
  node.style.top = `${Math.max(0, Math.min(top, height - nodeHeight - DIALOG_EDGE_GAP))}px`;
}
