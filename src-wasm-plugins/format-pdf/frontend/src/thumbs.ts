import { engine, type PdfJsModule } from './engine';
import { post } from './protocol';
import { state } from './state';

export interface Thumb {
  page: number;
  dataUrl: string;
  width: number;
  height: number;
}

const cache = new Map<string, Thumb>();

const failed = new Map<string, number>();

const FAILED_RETRIES = 2;

let queue: Promise<void> = Promise.resolve();

export function resetThumbsQueued(): Promise<void> {
  queue = queue.then(() => resetThumbs()).catch(() => undefined);
  return queue;
}

export function resetThumbs(): void {
  cache.clear();
  failed.clear();
}

const MIN_RENDER_WIDTH = 288;

async function renderThumb(pageNumber: number, width: number): Promise<Thumb | null> {
  const doc = state.doc;
  const lib = engine() as PdfJsModule | null;
  if (!doc || !lib) {
    return null;
  }
  try {
    const page = await doc.getPage(pageNumber);
    try {
      const base = page.getViewport({ scale: 1 });
      const renderWidth = Math.max(width, MIN_RENDER_WIDTH);
      const viewport = page.getViewport({ scale: renderWidth / Math.max(1, base.width) });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const context = canvas.getContext('2d');
      if (!context) {
        return null;
      }
      await page.render({ canvas, canvasContext: context, viewport, annotationMode: 0 }).promise;
      const thumbCanvas = document.createElement('canvas');
      thumbCanvas.width = Math.max(1, Math.round(width));
      thumbCanvas.height = Math.max(
        1,
        Math.round((canvas.height * thumbCanvas.width) / canvas.width),
      );
      const thumbContext = thumbCanvas.getContext('2d');
      if (!thumbContext) {
        return null;
      }
      thumbContext.imageSmoothingEnabled = true;
      thumbContext.imageSmoothingQuality = 'high';
      thumbContext.drawImage(canvas, 0, 0, thumbCanvas.width, thumbCanvas.height);
      const dataUrl = thumbCanvas.toDataURL('image/jpeg', 0.85);
      return {
        page: pageNumber,
        dataUrl,
        width: thumbCanvas.width,
        height: thumbCanvas.height,
      };
    } finally {
      page.cleanup();
    }
  } catch {
    return null;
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
    if ((failed.get(key) ?? 0) >= FAILED_RETRIES) {
      continue;
    }
    const cached = cache.get(key);
    if (cached) {
      post({ type: 'thumbs', value: [cached] });
      continue;
    }
    const thumb = await renderThumb(page, width);
    if (!thumb) {
      failed.set(key, (failed.get(key) ?? 0) + 1);
      continue;
    }
    cache.set(key, thumb);
    post({ type: 'thumbs', value: [thumb] });
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}
