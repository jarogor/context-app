
export const WINDOW_MARGIN = 192;
export const MIN_WINDOW_SIDE = 128;
export const MAX_CANVAS_SIDE = 8192;
export const MAX_CANVAS_AREA = 32 * 1024 * 1024;
export const MAX_CANVAS_RATIO = 2;
export const RASTER_QUALITY = 1;

export interface AnchorRect {
  left: number;
  top: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface WindowBox {
  x0: number;
  y0: number;
  width: number;
  height: number;
}

export function displayRatio(devicePixelRatio: number): number {
  return Math.min(devicePixelRatio || 1, MAX_CANVAS_RATIO);
}

export function boundedRatio(width: number, height: number, devicePixelRatio: number): number {
  let ratio = displayRatio(devicePixelRatio) * RASTER_QUALITY;
  if (width > 0 && width * ratio > MAX_CANVAS_SIDE) {
    ratio = MAX_CANVAS_SIDE / width;
  }
  if (height > 0 && height * ratio > MAX_CANVAS_SIDE) {
    ratio = MAX_CANVAS_SIDE / height;
  }
  const area = width * height;
  if (area > 0 && area * ratio * ratio > MAX_CANVAS_AREA) {
    ratio = Math.sqrt(MAX_CANVAS_AREA / area);
  }
  return Math.max(0.25, ratio);
}

export function snapToDevice(value: number, ratio: number): number {
  return Math.round(value * ratio) / ratio;
}

export function pageRatio(width: number, height: number, devicePixelRatio: number): number {
  let ratio = displayRatio(devicePixelRatio);
  if (width > 0 && height > 0) {
    const areaLimit = Math.sqrt(MAX_CANVAS_AREA / (width * height));
    ratio = Math.min(ratio, areaLimit);
    ratio = Math.min(ratio, MAX_CANVAS_SIDE / width, MAX_CANVAS_SIDE / height);
  }
  return Math.max(0.25, ratio);
}

export function fitsWholePage(viewport: Size, ratio: number): boolean {
  return (
    viewport.width * ratio <= MAX_CANVAS_SIDE &&
    viewport.height * ratio <= MAX_CANVAS_SIDE &&
    viewport.width * viewport.height * ratio * ratio <= MAX_CANVAS_AREA
  );
}

export function desiredWindow(
  rect: AnchorRect,
  viewerRect: AnchorRect,
  viewerClient: Size,
  viewport: Size,
  devicePixelRatio: number,
): WindowBox {
  const ratio = displayRatio(devicePixelRatio);
  if (fitsWholePage(viewport, ratio)) {
    return { x0: 0, y0: 0, width: viewport.width, height: viewport.height };
  }
  const x0 = Math.max(0, viewerRect.left - rect.left - WINDOW_MARGIN);
  const y0 = Math.max(0, viewerRect.top - rect.top - WINDOW_MARGIN);
  const x1 = Math.min(
    viewport.width,
    viewerRect.left + viewerClient.width - rect.left + WINDOW_MARGIN,
  );
  const y1 = Math.min(
    viewport.height,
    viewerRect.top + viewerClient.height - rect.top + WINDOW_MARGIN,
  );
  const width = Math.max(MIN_WINDOW_SIDE, x1 - x0);
  const height = Math.max(MIN_WINDOW_SIDE, y1 - y0);
  return {
    x0: Math.min(x0, Math.max(0, viewport.width - width)),
    y0: Math.min(y0, Math.max(0, viewport.height - height)),
    width: Math.min(width, viewport.width),
    height: Math.min(height, viewport.height),
  };
}
