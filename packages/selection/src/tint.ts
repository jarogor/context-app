/** Тонирование бумаги под подсветкой в растре страницы.
 *
 * Общий компонент для всех модулей рисования: им красится и живое выделение, и
 * найденное поиском. Полупрозрачная заливка **слоем над текстом** уменьшает
 * яркость и букв, и бумаги — текст под выделением мутнеет, на тёмной стороне
 * это особенно заметно. Здесь тон ложится только на бумагу: доля тона в пикселе
 * равна его близости к бумаге, поэтому чернила остаются ровно своего цвета.
 *
 * Пиксели берутся из уже нарисованного кадра страницы, поэтому тонирование
 * повторяется от чистой копии растра: наложение не копится.
 */

/** Цвет в каналах 0–255. */
export interface TintColor {
  /** Красный канал. */
  r: number;
  /** Зелёный канал. */
  g: number;
  /** Синий канал. */
  b: number;
}

/** Участок растра в пикселях канваса. */
export interface TintBox {
  /** Левый край. */
  x: number;
  /** Верхний край. */
  y: number;
  /** Ширина. */
  width: number;
  /** Высота. */
  height: number;
}

/** Шкала «чернила ↔ бумага» для тонирования.
 *
 * На светлой стороне бумага белая, а на тёмной — цвет темы; чернила на тёмной
 * стороне светлее бумаги. Перепутать бумагу и чернила значит не наложить тон
 * вовсе или закрасить буквы.
 */
export interface TintScale {
  /** Яркость бумаги, 0–255. */
  paper: number;
  /** Яркость чернил, 0–255. */
  ink: number;
}

/** Тонирование участка растра с сохранением цвета букв.
 *
 * `strength` — плотность тона на бумаге (0…1). Чтение пикселей может быть
 * запрещено браузером (канвас другого источника): тогда участок остаётся как
 * был — подсветки просто не будет, но текст не пострадает.
 */
export function tintPaper(
  context: CanvasRenderingContext2D,
  box: TintBox,
  tone: TintColor,
  strength: number,
  scale: TintScale,
): void {
  if (box.width <= 0 || box.height <= 0 || strength <= 0) {
    return;
  }
  let image: ImageData;
  try {
    image = context.getImageData(box.x, box.y, box.width, box.height);
  } catch (error) {
    return;
  }
  const data = image.data;
  const span = scale.paper - scale.ink;
  const ratio = Math.abs(span) > 1 ? 1 / span : 0;
  for (let offset = 0; offset < data.length; offset += 4) {
    const luminance = 0.299 * data[offset] + 0.587 * data[offset + 1] + 0.114 * data[offset + 2];
    // 1 — бумага, 0 — чернила.
    const paper = Math.max(0, Math.min(1, (luminance - scale.ink) * ratio));
    if (paper <= 0) {
      continue;
    }
    const weight = paper * strength;
    data[offset] = Math.round(data[offset] + (tone.r - data[offset]) * weight);
    data[offset + 1] = Math.round(data[offset + 1] + (tone.g - data[offset + 1]) * weight);
    data[offset + 2] = Math.round(data[offset + 2] + (tone.b - data[offset + 2]) * weight);
  }
  context.putImageData(image, box.x, box.y);
}

/** Снятие полос подсветки со страницы и перерисовка чистого кадра участка.
 *
 * Кадр строится от чистой копии растра: подсветка — не заливка поверх
 * предыдущей, а отдельный слой поверх исходной страницы. Без этого повторное
 * наложение копило бы тон, а снятие оставляло след.
 */
export function clearBands(
  context: CanvasRenderingContext2D,
  base: CanvasImageSource,
  boxes: TintBox[],
): void {
  for (const box of boxes) {
    context.clearRect(box.x, box.y, box.width, box.height);
    context.drawImage(
      base,
      box.x,
      box.y,
      box.width,
      box.height,
      box.x,
      box.y,
      box.width,
      box.height,
    );
  }
}
