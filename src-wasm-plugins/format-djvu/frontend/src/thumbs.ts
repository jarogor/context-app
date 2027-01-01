import { newPixmap, renderRequest, openDocument, type DjVuModule } from './engine';
import { post } from './protocol';
import { state } from './state';

export interface Thumb {
  page: number;
  dataUrl: string;
  width: number;
  height: number;
}

const RENDER_DPI = 96;

const cache = new Map<string, Thumb>();

const failed = new Map<string, number>();

const FAILED_RETRIES = 2;

function isFailed(key: string): boolean {
  return (failed.get(key) ?? 0) >= FAILED_RETRIES;
}

function markFailed(key: string): void {
  failed.set(key, (failed.get(key) ?? 0) + 1);
}

let queue: Promise<void> = Promise.resolve();

let thumbDoc: ReturnType<typeof openDocument> | null = null;

const DOC_PAGE_BUDGET = 24;

let docPagesUsed = 0;

export function resetThumbsQueued(): Promise<void> {
  queue = queue.then(() => resetThumbs()).catch(() => undefined);
  return queue;
}

export function resetThumbs(): void {
  cache.clear();
  failed.clear();
  if (typeof thumbDoc?.free === 'function') {
    thumbDoc.free();
  }
  thumbDoc = null;
  docPagesUsed = 0;
}

function documentForThumbs(): ReturnType<typeof openDocument> | null {
  const module = state.module;
  const bookBytes = state.bytes;
  if (!module || !bookBytes) {
    return null;
  }
  if (!thumbDoc || docPagesUsed >= DOC_PAGE_BUDGET) {
    if (typeof thumbDoc?.free === 'function') {
      thumbDoc.free();
    }
    try {
      thumbDoc = openDocument(module as DjVuModule, bookBytes);
    } catch {
      thumbDoc = null;
    }
    docPagesUsed = 0;
  }
  return thumbDoc;
}

export function renderDpiFor(_nativeDpi: number): number {
  return RENDER_DPI;
}

function downscaleCanvas(
  source: HTMLCanvasElement,
  targetWidth: number,
): HTMLCanvasElement {
  const target = Math.max(1, Math.round(targetWidth));
  let current = source;
  while (current.width > target * 2) {
    const next = document.createElement('canvas');
    next.width = Math.max(target, Math.round(current.width / 2));
    next.height = Math.max(
      1,
      Math.round((current.height * next.width) / current.width),
    );
    const context = next.getContext('2d');
    if (!context) {
      return current;
    }
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(current, 0, 0, next.width, next.height);
    current = next;
  }
  if (current.width === target) {
    return current;
  }
  const final = document.createElement('canvas');
  final.width = target;
  final.height = Math.max(1, Math.round((current.height * target) / current.width));
  const context = final.getContext('2d');
  if (!context) {
    return current;
  }
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(current, 0, 0, final.width, final.height);
  return final;
}

function renderThumb(pageNumber: number, width: number): Thumb | null {
  const module = state.module;
  const doc = documentForThumbs();
  if (!doc || !module) {
    return null;
  }
  let page: ReturnType<typeof doc.page> | null = null;
  let request: ReturnType<typeof renderRequest> | null = null;
  let pixmap: ReturnType<typeof newPixmap> | null = null;
  try {
    page = doc.page(pageNumber - 1);
    docPagesUsed += 1;
    const native = Math.max(1, page.dpi() || 300);
    if (page.width_at(native) <= 0) {
      return null;
    }
    request = renderRequest(module as DjVuModule, renderDpiFor(native));
    pixmap = newPixmap(module as DjVuModule);
    page.render_request(request, pixmap);
    const renderWidth = pixmap.width();
    const renderHeight = pixmap.height();
    if (renderWidth <= 0 || renderHeight <= 0) {
      return null;
    }
    const source = document.createElement('canvas');
    source.width = renderWidth;
    source.height = renderHeight;
    const sourceContext = source.getContext('2d');
    if (!sourceContext) {
      return null;
    }
    sourceContext.putImageData(
      new ImageData(new Uint8ClampedArray(pixmap.view()), renderWidth, renderHeight),
      0,
      0,
    );
    const thumbCanvas = downscaleCanvas(source, width);
    const dataUrl = thumbCanvas.toDataURL('image/jpeg', 0.82);
    return {
      page: pageNumber,
      dataUrl,
      width: thumbCanvas.width,
      height: thumbCanvas.height,
    };
  } catch {
    return null;
  } finally {
    pixmap?.free();
    request?.free();
    page?.free();
  }
}

export async function sendThumbs(pages: number[], width: number): Promise<void> {
  queue = queue.then(() => renderBatch(pages, width)).catch(() => undefined);
  return queue;
}

async function renderBatch(pages: number[], width: number): Promise<void> {
  const unique = Array.from(new Set(pages.filter((page) => page >= 1)));
  for (const page of unique) {
    const key = `${page}:${width}`;
    if (isFailed(key)) {
      continue;
    }
    const cached = cache.get(key);
    if (cached) {
      post({ type: 'thumbs', value: [cached] });
      continue;
    }
    const thumb = renderThumb(page, width);
    if (!thumb) {
      markFailed(key);
      continue;
    }
    cache.set(key, thumb);
    post({ type: 'thumbs', value: [thumb] });
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}
