export interface TintColor {
  r: number;
  g: number;
  b: number;
}

export interface TintBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TintScale {
  paper: number;
  ink: number;
}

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
