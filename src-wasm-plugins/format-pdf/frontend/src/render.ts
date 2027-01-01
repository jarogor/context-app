import { engine, type PdfJsModule, type PdfPage, type PdfTextContent } from './engine';
import {
  OVERLAY_CLASS,
  SELECTION_LAYER_CLASS,
  TEXT_LAYER_CLASS,
  overlayOf,
  pagesEl,
  scrollProgress,
  viewer,
} from './dom';
import { clearLinkLayer, renderLinks } from './links';
import { drawNotes } from './notes';
import { post } from './protocol';
import { renderSelection } from './selection';
import { state, type CanvasInfo, type RenderedEntry } from './state';
import { alignTextLayer, isInvisibleScan, textContentWithPageFonts, waitForPageFonts, waitForRasterInk } from './text-layer';
import { markPage } from './search';
import { drawAnnotations } from './annotations';
import { recolorCanvas, recolorPixels } from './theme';
import {
  boundedRatio,
  currentScale,
  desiredWindow,
  snapToDevice,
  type WindowBox,
} from './viewport';


function pageNumber(pageEl: HTMLElement): number {
  return Number(pageEl.dataset.page);
}

export function pageSize(index: number): { width: number; height: number } {
  const natural = state.naturalSizes[index] ||
    state.naturalSizes[0] || { width: 612, height: 792 };
  const scale = currentScale(state.zoom);
  return { width: natural.width * scale, height: natural.height * scale };
}

function resizePage(index: number): void {
  const pageEl = pagesEl.children[index] as HTMLElement | undefined;
  if (!pageEl || pageEl.dataset.rendered === '1') {
    return;
  }
  const size = pageSize(index);
  pageEl.style.width = size.width + 'px';
  pageEl.style.height = size.height + 'px';
}

function setupCanvas(pageEl: HTMLElement, viewport: { width: number; height: number }): {
  canvas: HTMLCanvasElement;
  info: CanvasInfo;
} {
  const canvas = document.createElement('canvas');
  const rect = pageEl.getBoundingClientRect();
  const viewerRect = viewer.getBoundingClientRect();
  const base: WindowBox = desiredWindow(
    rect,
    viewerRect,
    { width: viewer.clientWidth, height: viewer.clientHeight },
    viewport,
    window.devicePixelRatio || 1,
  );
  const ratio = boundedRatio(base.width, base.height, window.devicePixelRatio || 1);
  const absX0 = snapToDevice(rect.left + base.x0, ratio);
  const absY0 = snapToDevice(rect.top + base.y0, ratio);
  const absRight = snapToDevice(rect.left + base.x0 + base.width, ratio);
  const absBottom = snapToDevice(rect.top + base.y0 + base.height, ratio);
  const x = absX0 - rect.left;
  const y = absY0 - rect.top;
  const width = Math.max(1, absRight - absX0);
  const height = Math.max(1, absBottom - absY0);
  canvas.width = Math.max(1, Math.round(width * ratio));
  canvas.height = Math.max(1, Math.round(height * ratio));
  canvas.style.left = x + 'px';
  canvas.style.top = y + 'px';
  canvas.style.width = width + 'px';
  canvas.style.height = height + 'px';
  return { canvas, info: { x, y, width, height, ratio } };
}

export function reportState(): void {
  post({
    type: 'state',
    value: { page: state.currentPage, pages: state.pageCount, zoom: state.zoom },
  });
  post({ type: 'progress', value: scrollProgress() });
}

export function layoutPages(): void {
  pagesEl.replaceChildren();
  for (let index = 0; index < state.pageCount; index += 1) {
    const size = pageSize(index);
    const pageEl = document.createElement('div');
    pageEl.className = 'page';
    pageEl.dataset.page = String(index + 1);
    pageEl.style.width = size.width + 'px';
    pageEl.style.height = size.height + 'px';
    const overlay = document.createElement('div');
    overlay.className = OVERLAY_CLASS;
    pageEl.append(overlay);
    pagesEl.append(pageEl);
  }
}

export function resizePages(): void {
  for (const node of pagesEl.children) {
    const pageEl = node as HTMLElement;
    const index = pageNumber(pageEl) - 1;
    const size = pageSize(index);
    pageEl.style.width = size.width + 'px';
    pageEl.style.height = size.height + 'px';
  }
}

export function releasePage(pageEl: HTMLElement): void {
  state.pending.delete(pageEl);
  const entry = state.rendered.get(pageEl);
  delete pageEl.dataset.rendered;
  const selectionLayer = pageEl.querySelector(`.${SELECTION_LAYER_CLASS}`);
  if (selectionLayer) {
    selectionLayer.remove();
  }
  if (!entry) {
    return;
  }
  entry.canvas.remove();
  entry.textLayer.remove();
  clearLinkLayer(pageEl);
  state.rendered.delete(pageEl);
}

function detachForRerender(pageEl: HTMLElement): RenderedEntry | null {
  const entry = state.rendered.get(pageEl);
  state.rendered.delete(pageEl);
  delete pageEl.dataset.rendered;
  return entry || null;
}

function restoreRendered(pageEl: HTMLElement, entry: RenderedEntry | null): void {
  if (entry && pageEl.isConnected && !state.rendered.has(pageEl)) {
    state.rendered.set(pageEl, entry);
    pageEl.dataset.rendered = '1';
  }
}

async function alignWhenRasterReady(
  pageEl: HTMLElement,
  textLayerEl: HTMLElement,
  canvas: HTMLCanvasElement,
): Promise<void> {
  const dark = state.readerTheme === 'dark';
  if (alignTextLayer(textLayerEl, canvas, pageEl.getBoundingClientRect(), dark) > 0) {
    return;
  }
  const ready = await waitForRasterInk(canvas);
  if (!ready) {
    return;
  }
  alignTextLayer(textLayerEl, canvas, pageEl.getBoundingClientRect(), dark);
}

export async function renderPage(
  pageEl: HTMLElement,
  preserve: RenderedEntry | null = null,
): Promise<void> {
  const doc = state.doc;
  if (state.rendered.has(pageEl) || state.pending.has(pageEl) || !doc) {
    restoreRendered(pageEl, preserve);
    return;
  }
  const index = pageNumber(pageEl) - 1;
  const epoch = state.renderEpoch;
  state.pending.add(pageEl);
  let page: PdfPage;
  try {
    page = await doc.getPage(index + 1);
  } catch (error) {
    state.pending.delete(pageEl);
    restoreRendered(pageEl, preserve);
    return;
  }
  if (!pageEl.isConnected || epoch !== state.renderEpoch) {
    state.pending.delete(pageEl);
    restoreRendered(pageEl, preserve);
    return;
  }
  const lib = engine() as PdfJsModule | null;
  if (!lib) {
    state.pending.delete(pageEl);
    restoreRendered(pageEl, preserve);
    return;
  }
  const base = page.getViewport({ scale: 1 });
  state.naturalSizes[index] = { width: base.width, height: base.height };
  resizePage(index);
  const scale = currentScale(state.zoom);
  const viewport = page.getViewport({ scale });
  pageEl.style.width = viewport.width + 'px';
  pageEl.style.height = viewport.height + 'px';
  pageEl.style.setProperty('--scale-factor', String(scale));

  const setup = setupCanvas(pageEl, viewport);
  const canvas = setup.canvas;
  const info = setup.info;
  const context = canvas.getContext('2d');
  const overlay = overlayOf(pageEl);
  if (!context || !overlay) {
    state.pending.delete(pageEl);
    restoreRendered(pageEl, preserve);
    return;
  }

  const textLayerEl = document.createElement('div');
  textLayerEl.className = TEXT_LAYER_CLASS;
  const lightCanvas = document.createElement('canvas');
  const darkCanvas = document.createElement('canvas');
  darkCanvas.width = 0;
  darkCanvas.height = 0;
  const entry: RenderedEntry = {
    canvas,
    light: lightCanvas,
    dark: darkCanvas,
    base: () => sideCanvas(entry),
    textLayer: textLayerEl,
    info,
    paint: state.paintKey,
  };

  const transform = [
    info.ratio,
    0,
    0,
    info.ratio,
    -info.x * info.ratio,
    -info.y * info.ratio,
  ];

  try {
    await page.render({ canvas, canvasContext: context, viewport, transform, annotationMode: 0 }).promise;
    if (epoch !== state.renderEpoch) {
      throw new Error('отрисовка устарела из-за смены масштаба');
    }
    const scan = await isInvisibleScan(page, lib.OPS as unknown as Record<string, number>);
    if (scan) {
      await waitForRasterInk(canvas);
    }
    lightCanvas.width = canvas.width;
    lightCanvas.height = canvas.height;
    lightCanvas.getContext('2d')?.drawImage(canvas, 0, 0);
    if (state.readerTheme === 'dark') {
      recolorCanvas(canvas, 'dark', state.pageColors);
    }
    let textContentSource: PdfTextContent | ReadableStream<Uint8Array> =
      page.streamTextContent() as unknown as ReadableStream<Uint8Array>;
    if (!scan) {
      const content = await textContentWithPageFonts(page);
      await waitForPageFonts(content);
      textContentSource = content;
    }
    const textLayer = new lib.TextLayer({
      textContentSource: textContentSource as never,
      container: textLayerEl,
      viewport,
    });
    await textLayer.render();
    if (epoch !== state.renderEpoch) {
      throw new Error('отрисовка устарела из-за смены масштаба');
    }
    pageEl.insertBefore(canvas, overlay);
    pageEl.insertBefore(textLayerEl, overlay);
    if (preserve) {
      preserve.canvas.remove();
      preserve.textLayer.remove();
    }
    state.rendered.set(pageEl, entry);
    pageEl.dataset.rendered = '1';
    drawNotes(pageEl, state.notes);
    await alignWhenRasterReady(pageEl, textLayerEl, canvas);
    await renderLinks(doc, page, pageEl, viewport);
    drawAnnotations(pageEl);
    markPage(pageEl);
    renderSelection();
  } catch (error) {
    if (state.rendered.get(pageEl) === entry) {
      state.rendered.delete(pageEl);
      delete pageEl.dataset.rendered;
    }
    canvas.remove();
    textLayerEl.remove();
    restoreRendered(pageEl, preserve);
  } finally {
    state.pending.delete(pageEl);
  }
}

export function startObserver(): void {
  if (state.observer) {
    state.observer.disconnect();
  }
  state.observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const pageEl = entry.target as HTMLElement;
        if (entry.isIntersecting) {
          void renderPage(pageEl);
        } else if (entry.intersectionRatio === 0) {
          releasePage(pageEl);
        }
      }
    },
    { root: viewer, rootMargin: '1200px 0px' },
  );
  for (const pageEl of pagesEl.children) {
    state.observer.observe(pageEl);
  }
}

export function refreshWindows(): void {
  state.windowScheduled = false;
  const viewerRect = viewer.getBoundingClientRect();
  for (const node of pagesEl.children) {
    const pageEl = node as HTMLElement;
    const index = pageNumber(pageEl) - 1;
    if (!state.naturalSizes[index]) {
      continue;
    }
    const rect = pageEl.getBoundingClientRect();
    const interTop = Math.max(rect.top, viewerRect.top);
    const interBottom = Math.min(rect.bottom, viewerRect.bottom);
    const interLeft = Math.max(rect.left, viewerRect.left);
    const interRight = Math.min(rect.right, viewerRect.right);
    if (interBottom <= interTop || interRight <= interLeft) {
      continue;
    }
    const entry = state.rendered.get(pageEl);
    if (!entry) {
      void renderPage(pageEl);
      continue;
    }
    if (entry.paint !== state.paintKey) {
      paintEntry(pageEl, entry);
    }
    const visTop = interTop - rect.top;
    const visBottom = interBottom - rect.top;
    const visLeft = interLeft - rect.left;
    const visRight = interRight - rect.left;
    const info = entry.info;
    const covered =
      visTop >= info.y &&
      visBottom <= info.y + info.height &&
      visLeft >= info.x &&
      visRight <= info.x + info.width;
    if (!covered) {
      const stale = detachForRerender(pageEl);
      void renderPage(pageEl, stale);
    }
  }
}

export function scheduleWindowRefresh(): void {
  if (state.windowScheduled || state.resizePending) {
    return;
  }
  state.windowScheduled = true;
  requestAnimationFrame(refreshWindows);
}

function sideCanvas(entry: RenderedEntry): HTMLCanvasElement {
  if (state.readerTheme !== 'dark') {
    return entry.light;
  }
  if (!entry.dark.width || entry.dark.height === 0) {
    entry.dark.width = entry.light.width;
    entry.dark.height = entry.light.height;
    const context = entry.dark.getContext('2d', { willReadFrequently: true });
    if (context) {
      context.drawImage(entry.light, 0, 0);
      recolorPixels(context, entry.dark.width, entry.dark.height, state.pageColors);
    }
  }
  return entry.dark;
}

export function repaintForTheme(): void {
  if (!state.doc) {
    return;
  }
  const viewerRect = viewer.getBoundingClientRect();
  if (viewerRect.width <= 0 || viewerRect.height <= 0) {
    return;
  }
  for (const [pageEl, entry] of state.rendered) {
    const rect = pageEl.getBoundingClientRect();
    if (rect.bottom <= viewerRect.top || rect.top >= viewerRect.bottom) {
      continue;
    }
    const source = sideCanvas(entry);
    const context = entry.canvas.getContext('2d');
    if (!source.width || !source.height || !context) {
      entry.paint = '';
      continue;
    }
    context.globalCompositeOperation = 'source-over';
    context.clearRect(0, 0, entry.canvas.width, entry.canvas.height);
    context.drawImage(source, 0, 0);
    entry.paint = state.paintKey;
  }
}

export function repaintDirtyPages(): void {
  if (!state.doc) {
    return;
  }
  repaintForTheme();
  scheduleWindowRefresh();
}

function paintEntry(pageEl: HTMLElement, entry: RenderedEntry): void {
  const source = sideCanvas(entry);
  const context = entry.canvas.getContext('2d');
  if (!source.width || !source.height || !context) {
    entry.paint = '';
    return;
  }
  context.globalCompositeOperation = 'source-over';
  context.clearRect(0, 0, entry.canvas.width, entry.canvas.height);
  context.drawImage(source, 0, 0);
  entry.paint = state.paintKey;
  drawNotes(pageEl, state.notes);
}

export function wakeViewerScroll(): void {
  const overflow = viewer.style.overflow;
  viewer.style.overflow = 'hidden';
  void viewer.offsetHeight;
  viewer.style.overflow = overflow;
}
